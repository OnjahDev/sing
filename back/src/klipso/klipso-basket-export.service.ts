import { randomUUID } from 'node:crypto';
import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { Prisma, type KlipsoBasketExport } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { GaiaClientService } from './gaia-client.service';
import {
  buildBasketValorizeBody,
  buildEntitySaveDevisBody,
  buildPanierLigneSaveBody,
  readCreatedPanierLigneIds,
  sumLineAmounts,
  toLineSnapshots,
  type BasketMapperLineInput,
} from './klipso-basket-mapper';
import { parseKlipsoConfig, resolveTraceDryRun } from './klipso.config';
import {
  buildGaiaPostTraceCall,
  logKlipsoGaiaTrace,
} from './klipso-gaia-trace';
import { calypsoPanierUrlFromSessionBase } from '../lib/calypso-panier-url';
import { computeKlipsoContentHash } from './klipso-content-hash';
import { KlipsoExportLockService } from './klipso-export-lock.service';
import { KlipsoExportStateService } from './klipso-export-state.service';
import { KlipsoQuantityGuardService } from './klipso-quantity-guard.service';
import { KlipsoSessionService } from './klipso-session.service';
import type {
  GaiaPanier,
  GaiaPlannedCall,
  KlipsoUpdateStrategy,
} from './klipso.types';

/**
 * Mutation de ligne envoyée à `Entity/Save`.
 *
 * `productId` ne part pas chez Gaia : il sert à recoller l'identifiant que Gaia
 * assigne à une ligne créée avec la ligne de panier correspondante.
 */
type PanierLigneMutation = {
  action: 'create' | 'update' | 'delete';
  id?: string;
  productId?: string;
  idPanier?: string;
  idProduit?: string;
  idDossierExp?: string;
  qte1?: number;
};

const cartInclude = {
  items: {
    orderBy: { createdAt: 'asc' as const },
    include: {
      product: {
        select: {
          id: true,
          klipsoProduitId: true,
          code: true,
          nameFr: true,
          nameEn: true,
          basePrice: true,
          currency: true,
        },
      },
    },
  },
};

export type KlipsoExportResult = {
  export: Awaited<ReturnType<KlipsoBasketExportService['toGraphqlExport']>>;
  skipped: boolean;
  message: string | null;
};

@Injectable()
export class KlipsoBasketExportService {
  private readonly logger = new Logger(KlipsoBasketExportService.name);
  private readonly config = parseKlipsoConfig();

  constructor(
    private readonly prisma: PrismaService,
    private readonly sessionService: KlipsoSessionService,
    private readonly gaiaClient: GaiaClientService,
    private readonly exportState: KlipsoExportStateService,
    private readonly quantityGuard: KlipsoQuantityGuardService,
    private readonly exportLock: KlipsoExportLockService,
  ) {}

  /**
   * Le verrou englobe la lecture du dédoublonnage : le laisser à l'intérieur de
   * `runExport` laisserait deux clics simultanés conclure tous les deux « aucun devis
   * pour ce panier » avant de se sérialiser, et créer deux devis chez Klipso.
   */
  async exportCart(params: {
    sessionId: string;
    exhibitorId: string;
    salespersonId: string;
    simulate?: boolean;
    exportStrategy?: KlipsoUpdateStrategy;
  }): Promise<KlipsoExportResult> {
    return this.exportLock.runExclusively(
      {
        sessionId: params.sessionId.trim(),
        holder: `panier exposant ${params.exhibitorId.trim()}`,
      },
      () => this.exportCartLocked(params),
    );
  }

  private async exportCartLocked(params: {
    sessionId: string;
    exhibitorId: string;
    salespersonId: string;
    simulate?: boolean;
    exportStrategy?: KlipsoUpdateStrategy;
  }): Promise<KlipsoExportResult> {
    const sessionId = params.sessionId.trim();
    const exhibitorId = params.exhibitorId.trim();
    const salespersonId = params.salespersonId.trim();
    const exportStrategy = params.exportStrategy ?? this.config.updateStrategy;

    const [ctx, exhibitor, cart] = await Promise.all([
      this.sessionService.resolveContext(sessionId),
      this.prisma.exhibitor.findFirst({
        where: { id: exhibitorId, sessionId },
      }),
      this.prisma.recommendationCart.findUnique({
        where: {
          salespersonId_exhibitorId: { salespersonId, exhibitorId },
        },
        include: cartInclude,
      }),
    ]);

    if (!exhibitor) {
      throw new BadRequestException('Exposant introuvable');
    }
    if (!cart || cart.items.length === 0) {
      throw new BadRequestException('Le panier est vide');
    }

    this.assertExhibitorReady(exhibitor);

    const mapperLines: BasketMapperLineInput[] = cart.items.map((item) =>
      this.toMapperLine(item.product, item.quantity),
    );

    const contentHash = this.exportState.computeContentHashForCart(
      cart,
      exhibitor,
    );
    // Seuls les devis réellement persistés comptent ici : une simulation n'a rien créé
    // côté Klipso. La prendre pour un devis poussé bloquerait l'export réel du même
    // panier (hash identique) — typiquement après une campagne de tests en
    // `savePanier:false`, au moment précis où l'on passe en écriture réelle.
    const lastExport = await this.exportState.getLastRealExport({
      sessionId,
      exhibitorId,
      salespersonId,
    });
    const matchingExport = await this.exportState.findRealExportByContentHash({
      sessionId,
      exhibitorId,
      salespersonId,
      contentHash,
    });

    // En mode trace dry-run, on ne court-circuite pas : on veut re-journaliser
    // l'appel Klipso à chaque clic, même si le panier n'a pas changé.
    if (!this.isTraceDryRun() && matchingExport) {
      return {
        export: await this.toGraphqlExport(matchingExport),
        skipped: true,
        message: 'Panier déjà exporté sans modification.',
      };
    }

    return this.runExport({
      ctx,
      sessionId,
      exhibitorId,
      salespersonId,
      exhibitor,
      mapperLines,
      contentHash,
      cartId: cart.id,
      commercialActionPlanId: null,
      simulate: params.simulate,
      exportStrategy,
      lastExport,
    });
  }

  /** Même verrou que `exportCart` : les deux chemins écrivent chez Klipso. */
  async exportPlan(params: {
    sessionId: string;
    planId: string;
    simulate?: boolean;
    exportStrategy?: KlipsoUpdateStrategy;
  }): Promise<KlipsoExportResult> {
    return this.exportLock.runExclusively(
      {
        sessionId: params.sessionId.trim(),
        holder: `brief ${params.planId.trim()}`,
      },
      () => this.exportPlanLocked(params),
    );
  }

  private async exportPlanLocked(params: {
    sessionId: string;
    planId: string;
    simulate?: boolean;
    exportStrategy?: KlipsoUpdateStrategy;
  }): Promise<KlipsoExportResult> {
    const sessionId = params.sessionId.trim();
    const planId = params.planId.trim();

    const plan = await this.prisma.commercialActionPlan.findUnique({
      where: { id: planId },
      include: {
        products: { orderBy: { nameFr: 'asc' } },
      },
    });
    if (!plan) {
      throw new BadRequestException('Brief introuvable');
    }
    if (plan.products.length === 0) {
      throw new BadRequestException('Le brief ne contient aucun produit');
    }

    const existing = await this.findExportForPlan(planId);
    if (existing?.gaiaPanierId?.trim() && !existing.simulated) {
      return {
        export: await this.toGraphqlExport(existing),
        skipped: true,
        message: 'Panier Klipso déjà créé pour ce brief.',
      };
    }

    const [ctx, exhibitor] = await Promise.all([
      this.sessionService.resolveContext(sessionId),
      this.prisma.exhibitor.findFirst({
        where: { id: plan.exhibitorId, sessionId },
      }),
    ]);

    if (!exhibitor) {
      throw new BadRequestException('Exposant introuvable');
    }

    this.assertExhibitorReady(exhibitor);

    const productIds = plan.products.map((p) => p.productId);
    const products = await this.prisma.product.findMany({
      where: { id: { in: productIds } },
      select: {
        id: true,
        klipsoProduitId: true,
        code: true,
        nameFr: true,
        nameEn: true,
        basePrice: true,
        currency: true,
      },
    });
    const productById = new Map(products.map((p) => [p.id, p]));

    const mapperLines: BasketMapperLineInput[] = [];
    for (const planProduct of plan.products) {
      const product = productById.get(planProduct.productId);
      if (!product) {
        throw new BadRequestException(
          `Produit introuvable pour le brief : ${planProduct.productId}`,
        );
      }
      mapperLines.push(
        this.toMapperLine(product, planProduct.quantity, {
          nameFr: planProduct.nameFr,
          nameEn: planProduct.nameEn,
        }),
      );
    }

    const contentHash = computeKlipsoContentHash({
      products: plan.products.map((p) => ({
        productId: p.productId,
        quantity: p.quantity,
      })),
      idDossierExp: exhibitor.calypsoDossierId ?? '',
      idSocieteFact: exhibitor.klipsoSocieteId ?? '',
      idIndividu: exhibitor.klipsoIndividuId ?? '',
    });

    return this.runExport({
      ctx,
      sessionId,
      exhibitorId: plan.exhibitorId,
      salespersonId: plan.salespersonId,
      exhibitor,
      mapperLines,
      contentHash,
      cartId: null,
      commercialActionPlanId: planId,
      simulate: params.simulate,
      exportStrategy: params.exportStrategy ?? 'recreate',
      lastExport: null,
    });
  }

  async findExportForPlan(planId: string): Promise<KlipsoBasketExport | null> {
    return this.prisma.klipsoBasketExport.findFirst({
      where: {
        commercialActionPlanId: planId.trim(),
        status: 'SUCCESS',
      },
      orderBy: { exportedAt: 'desc' },
    });
  }

  private async runExport(params: {
    ctx: Awaited<ReturnType<KlipsoSessionService['resolveContext']>>;
    sessionId: string;
    exhibitorId: string;
    salespersonId: string;
    exhibitor: {
      calypsoDossierId: string | null;
      klipsoSocieteId: string | null;
      klipsoIndividuId: string | null;
    };
    mapperLines: BasketMapperLineInput[];
    contentHash: string;
    cartId: string | null;
    commercialActionPlanId: string | null;
    simulate?: boolean;
    exportStrategy: KlipsoUpdateStrategy;
    lastExport: KlipsoBasketExport | null;
  }): Promise<KlipsoExportResult> {
    const {
      ctx,
      sessionId,
      exhibitorId,
      salespersonId,
      exhibitor,
      mapperLines,
      contentHash,
      cartId,
      commercialActionPlanId,
      exportStrategy,
      lastExport,
    } = params;
    const savePanier = params.simulate ? false : this.config.savePanier;

    const useUpdateFlow =
      exportStrategy === 'update' && Boolean(lastExport?.gaiaPanierId?.trim());
    if (exportStrategy === 'update' && !useUpdateFlow) {
      throw new BadRequestException(
        'Mise à jour impossible : aucun panier Klipso persisté. Choisissez « Créer un nouveau panier ».',
      );
    }

    this.assertKlipsoConfigured(ctx);

    // Dernier filet avant l'écriture réelle chez Klipso : le stock a pu changer depuis la
    // mise au panier, et LENI (ticket #50738) a confirmé qu'aucune méthode Gaia ne
    // contrôle la disponibilité. Placé avant la branche dry-run pour que la trace
    // journalisée reflète exactement ce qui partirait en production.
    await this.quantityGuard.assertQuantitiesAllowed(
      mapperLines.map((line) => ({
        productId: line.productId,
        klipsoProduitId: line.klipsoProduitId,
        code: line.code,
        nameFr: line.nameFr,
        quantity: line.quantity,
      })),
      'export',
      { sessionId, exhibitorId, salespersonId },
    );

    const devFact = ctx.devFact;
    const { body, lineIds } = buildBasketValorizeBody({
      idIndividu: exhibitor.klipsoIndividuId!,
      idSocieteFact: exhibitor.klipsoSocieteId!,
      idDossierExp: exhibitor.calypsoDossierId!,
      devFact,
      savePanier,
      lines: mapperLines,
    });

    if (this.isTraceDryRun()) {
      const plannedCalls = this.buildTraceCalls({
        ctx,
        valorizeBody: body,
        savePanier,
        lastExport,
        mapperLines,
        exhibitor,
        exportStrategy,
        useUpdateFlow,
      });
      const reason = this.traceDryRunReason();
      logKlipsoGaiaTrace(this.logger, reason, plannedCalls);

      const snapshots = toLineSnapshots(mapperLines, undefined, lineIds);
      const exportRecord = await this.persistExport({
        sessionId,
        exhibitorId,
        salespersonId,
        cartId,
        commercialActionPlanId,
        status: 'SUCCESS',
        lines: snapshots,
        idSocieteFact: exhibitor.klipsoSocieteId,
        idIndividu: exhibitor.klipsoIndividuId,
        idDossierExp: exhibitor.calypsoDossierId,
        contentHash,
        simulated: true,
        requestPayload: useUpdateFlow
          ? { exportStrategy: 'update', lines: mapperLines }
          : body,
        responsePayload: { traceDryRun: true, reason, plannedCalls },
        errorMessage: null,
        gaiaPanierId: useUpdateFlow ? lastExport!.gaiaPanierId : null,
        noPanier: useUpdateFlow ? lastExport!.noPanier : null,
        etat: useUpdateFlow
          ? (lastExport!.etat ?? 'Devis')
          : savePanier
            ? 'Devis'
            : 'EnCours',
        totalAmount: sumLineAmounts(mapperLines),
        currency: devFact,
      });

      if (lastExport?.id) {
        await this.prisma.klipsoBasketExport.updateMany({
          where: { id: lastExport.id, supersededByExportId: null },
          data: { supersededByExportId: exportRecord.id },
        });
      }

      return {
        export: await this.toGraphqlExport(exportRecord),
        skipped: false,
        message: useUpdateFlow
          ? `Trace dry-run Klipso (${reason}) — mise à jour PanierLigne journalisée.`
          : `Trace dry-run Klipso (${reason}) — ${plannedCalls.length} appel(s) journalisé(s) côté backend.`,
      };
    }

    let responsePayload: unknown;
    let gaiaPanier: GaiaPanier | undefined;
    try {
      if (useUpdateFlow) {
        const syncedLines = await this.syncPanierLignes(
          ctx,
          lastExport!,
          mapperLines,
          exhibitor,
        );
        gaiaPanier = {
          Id: lastExport!.gaiaPanierId!,
          NoPanier: lastExport!.noPanier ?? undefined,
          Etat: lastExport!.etat ?? 'Devis',
          SetPanierLignePanier: syncedLines,
        };
        responsePayload = { exportStrategy: 'update', gaiaPanier };
      } else {
        const valorizeResponse = await this.gaiaClient.postJson<GaiaPanier[]>(
          ctx,
          'Basket',
          'Valorize',
          body,
        );
        gaiaPanier = Array.isArray(valorizeResponse)
          ? valorizeResponse[0]
          : valorizeResponse;

        if (savePanier && gaiaPanier?.Id) {
          await this.gaiaClient.postJson(ctx, 'Entity', 'Save', {
            ...buildEntitySaveDevisBody(gaiaPanier.Id),
          });
          gaiaPanier.Etat = 'Devis';
        }

        responsePayload = { valorizeResponse, gaiaPanier };
      }
    } catch (error) {
      // `Basket/Valorize` a pu réussir avant que `Entity/Save` échoue : le panier existe
      // alors côté Klipso. On conserve son identifiant et la réponse Gaia, sans quoi il
      // devient introuvable depuis le VAS et un nouvel export en créerait un second.
      const orphanPanierId = gaiaPanier?.Id?.trim() || null;
      const failed = await this.persistExport({
        sessionId,
        exhibitorId,
        salespersonId,
        cartId,
        commercialActionPlanId,
        status: 'FAILED',
        lines: mapperLines.map((line) => ({
          productId: line.productId,
          code: line.code,
          nameFr: line.nameFr,
          nameEn: line.nameEn,
          basePrice: line.basePrice,
          currency: line.currency,
        })),
        idSocieteFact: exhibitor.klipsoSocieteId,
        idIndividu: exhibitor.klipsoIndividuId,
        idDossierExp: exhibitor.calypsoDossierId,
        contentHash,
        simulated: !savePanier,
        requestPayload: body,
        responsePayload: orphanPanierId ? { gaiaPanier } : null,
        errorMessage: error instanceof Error ? error.message : String(error),
        gaiaPanierId: orphanPanierId,
        noPanier: gaiaPanier?.NoPanier ?? null,
        etat: orphanPanierId ? (gaiaPanier?.Etat ?? 'EnCours') : null,
        totalAmount: sumLineAmounts(mapperLines),
        currency: devFact,
      });
      if (orphanPanierId) {
        this.logger.error(
          `Export Klipso interrompu après création du panier ${failed.noPanier ?? orphanPanierId} — à vérifier dans Klipso avant de réexporter.`,
        );
      }
      if (error instanceof BadRequestException) {
        throw error;
      }
      const reason = failed.errorMessage ?? 'erreur inconnue';
      throw new BadRequestException(
        orphanPanierId
          ? `Export Klipso incomplet : le panier ${failed.noPanier ?? orphanPanierId} a été créé côté Klipso mais n'a pas pu être basculé en devis (${reason}). Vérifiez-le dans Klipso avant de relancer l'export.`
          : `Export Klipso échoué : ${reason}`,
      );
    }

    const snapshots = toLineSnapshots(
      mapperLines,
      gaiaPanier?.SetPanierLignePanier,
      lineIds,
    );
    const exportRecord = await this.persistExport({
      sessionId,
      exhibitorId,
      salespersonId,
      cartId,
      commercialActionPlanId,
      status: 'SUCCESS',
      lines: snapshots,
      idSocieteFact: exhibitor.klipsoSocieteId,
      idIndividu: exhibitor.klipsoIndividuId,
      idDossierExp: exhibitor.calypsoDossierId,
      contentHash,
      simulated: !savePanier,
      requestPayload: body,
      responsePayload,
      errorMessage: null,
      gaiaPanierId: gaiaPanier?.Id ?? null,
      noPanier: gaiaPanier?.NoPanier ?? null,
      etat: gaiaPanier?.Etat ?? (savePanier ? 'Devis' : 'EnCours'),
      totalAmount: Number(gaiaPanier?.TotHT ?? sumLineAmounts(mapperLines)),
      currency: gaiaPanier?.DevFact ?? devFact,
    });

    if (lastExport?.id) {
      await this.prisma.klipsoBasketExport.updateMany({
        where: { id: lastExport.id, supersededByExportId: null },
        data: { supersededByExportId: exportRecord.id },
      });
    }

    return {
      export: await this.toGraphqlExport(exportRecord),
      skipped: false,
      message: useUpdateFlow
        ? 'Panier Klipso mis à jour.'
        : savePanier
          ? 'Panier exporté vers Klipso.'
          : 'Simulation Klipso réussie (savePanier:false).',
    };
  }

  async listExports(sessionId: string, exhibitorId: string) {
    const exports = await this.prisma.klipsoBasketExport.findMany({
      where: {
        sessionId: sessionId.trim(),
        exhibitorId: exhibitorId.trim(),
        status: 'SUCCESS',
      },
      orderBy: { exportedAt: 'desc' },
      include: {
        salesperson: { select: { name: true } },
        commercialActionPlan: {
          select: { id: true, name: true, createdAt: true },
        },
      },
    });
    return Promise.all(exports.map((row) => this.toGraphqlExport(row)));
  }

  async toGraphqlExport(
    row:
      | Prisma.KlipsoBasketExportGetPayload<{
          include: {
            salesperson: { select: { name: true } };
            commercialActionPlan: {
              select: { id: true; name: true; createdAt: true };
            };
          };
        }>
      | KlipsoBasketExport,
  ) {
    const salespersonName =
      'salesperson' in row && row.salesperson
        ? row.salesperson.name
        : row.salespersonId
          ? ((
              await this.prisma.salesperson.findUnique({
                where: { id: row.salespersonId },
                select: { name: true },
              })
            )?.name ?? null)
          : null;

    const lines = this.exportState.parseLines(row.lines);
    const calypsoDossierBaseUrl = row.sessionId
      ? ((
          await this.prisma.expoSession.findUnique({
            where: { id: row.sessionId },
            select: { calypsoDossierBaseUrl: true },
          })
        )?.calypsoDossierBaseUrl ?? null)
      : null;
    const klipsoUrl = calypsoPanierUrlFromSessionBase(
      calypsoDossierBaseUrl,
      row.idDossierExp,
      row.simulated,
    );

    let linkedBrief: {
      id: string;
      name: string | null;
      createdAt: Date;
    } | null = null;
    if ('commercialActionPlan' in row && row.commercialActionPlan != null) {
      linkedBrief = row.commercialActionPlan;
    } else if (row.commercialActionPlanId) {
      linkedBrief = await this.prisma.commercialActionPlan.findUnique({
        where: { id: row.commercialActionPlanId },
        select: { id: true, name: true, createdAt: true },
      });
    }

    return {
      id: row.id,
      gaiaPanierId: row.gaiaPanierId,
      noPanier: row.noPanier,
      etat: row.etat,
      simulated: row.simulated,
      exportedAt: row.exportedAt,
      salespersonName,
      totalAmount: row.totalAmount?.toString() ?? null,
      currency: row.currency,
      klipsoUrl,
      linkedBrief,
      lines: lines.map((line) => ({
        productId: line.productId,
        gaiaLigneId: line.gaiaLigneId ?? null,
        code: line.code,
        name: line.nameFr,
        basePrice: line.basePrice,
        currency: line.currency,
      })),
    };
  }

  private toMapperLine(
    product: {
      id: string;
      klipsoProduitId: string | null;
      code: string;
      nameFr: string;
      nameEn: string;
      basePrice: { toString(): string };
      currency: string;
    },
    quantity: number,
    names?: { nameFr: string; nameEn: string },
  ): BasketMapperLineInput {
    const klipsoProduitId = product.klipsoProduitId?.trim();
    if (!klipsoProduitId) {
      throw new BadRequestException(
        `GUID produit Klipso manquant — relancer l’import catalogue (${product.id}).`,
      );
    }
    return {
      productId: product.id,
      klipsoProduitId,
      code: product.code,
      nameFr: names?.nameFr ?? product.nameFr,
      nameEn: names?.nameEn ?? product.nameEn,
      basePrice: product.basePrice.toString(),
      currency: product.currency,
      quantity,
    };
  }

  private isTraceDryRun(): boolean {
    return resolveTraceDryRun(process.env);
  }

  /**
   * Refuse l'export d'un salon dont le compte Gaia n'a pas été saisi.
   *
   * Avant, ce cas basculait silencieusement en dry-run : le commercial obtenait un
   * toast vert et une bannière de devis alors que rien n'était parti. Une erreur de
   * configuration ne doit pas ressembler à un succès.
   *
   * Le coupe-circuit `KLIPSO_TRACE_DRY_RUN` reste prioritaire : c'est un geste
   * délibéré d'administrateur, qui veut précisément journaliser sans credential.
   */
  private assertKlipsoConfigured(ctx: {
    instance: string;
    basicToken?: string | null;
  }): void {
    if (this.isTraceDryRun() || ctx.basicToken?.trim()) {
      return;
    }
    throw new BadRequestException(
      `Klipso n'est pas configuré pour ce salon : le compte Gaia de l'instance « ${ctx.instance} » n'a pas été saisi. Un administrateur doit le renseigner dans la configuration du salon, puis relancer l'export.`,
    );
  }

  private assertExhibitorReady(exhibitor: {
    calypsoDossierId: string | null;
    klipsoSocieteId: string | null;
    klipsoIndividuId: string | null;
  }): void {
    if (!exhibitor.calypsoDossierId?.trim()) {
      throw new BadRequestException(
        'Dossier Calypso manquant sur cet exposant.',
      );
    }
    if (!exhibitor.klipsoSocieteId?.trim()) {
      throw new BadRequestException(
        'Société Klipso manquante — relancer l’import datalake.',
      );
    }
    if (!exhibitor.klipsoIndividuId?.trim()) {
      throw new BadRequestException(
        'Contact participation Klipso manquant sur ce dossier — à compléter dans Klipso.',
      );
    }
  }

  private traceDryRunReason(): string {
    return 'KLIPSO_TRACE_DRY_RUN=true';
  }

  private buildTraceCalls(params: {
    ctx: Awaited<ReturnType<KlipsoSessionService['resolveContext']>>;
    valorizeBody: unknown;
    savePanier: boolean;
    lastExport: Awaited<
      ReturnType<KlipsoExportStateService['getLastRealExport']>
    >;
    mapperLines: BasketMapperLineInput[];
    exhibitor: { calypsoDossierId: string | null };
    exportStrategy: KlipsoUpdateStrategy;
    useUpdateFlow: boolean;
  }): GaiaPlannedCall[] {
    // L'authentification Gaia est Basic et ne demande aucun appel préalable : la
    // trace ne contient donc que les appels métier.
    const calls: GaiaPlannedCall[] = [];
    let step = 1;

    if (params.useUpdateFlow) {
      const mutations = this.buildPanierLigneMutations(
        params.lastExport!,
        params.mapperLines,
        params.exhibitor,
      );
      if (mutations.length > 0) {
        calls.push(
          buildGaiaPostTraceCall({
            ctx: params.ctx,
            step: step++,
            name: 'Entity/Save (PanierLigne)',
            service: 'Entity',
            verb: 'Save',
            clientApp: this.config.clientApp,
            body: buildPanierLigneSaveBody(mutations),
            note: 'Mise à jour du panier existant — synchronisation des lignes.',
          }),
        );
      }
      return calls;
    }

    calls.push(
      buildGaiaPostTraceCall({
        ctx: params.ctx,
        step: step++,
        name: 'Basket/Valorize',
        service: 'Basket',
        verb: 'Valorize',
        clientApp: this.config.clientApp,
        body: params.valorizeBody,
      }),
    );

    if (params.savePanier) {
      calls.push(
        buildGaiaPostTraceCall({
          ctx: params.ctx,
          step: step++,
          name: 'Entity/Save (Panier → Devis)',
          service: 'Entity',
          verb: 'Save',
          clientApp: this.config.clientApp,
          body: buildEntitySaveDevisBody(
            '<Id panier retourné par Basket/Valorize>',
          ),
          note: 'Exécuté après Basket/Valorize lorsque savePanier=true.',
        }),
      );
    }

    return calls;
  }

  private buildPanierLigneMutations(
    lastExport: { gaiaPanierId: string | null; lines: Prisma.JsonValue },
    mapperLines: BasketMapperLineInput[],
    exhibitor: { calypsoDossierId: string | null },
  ): PanierLigneMutation[] {
    const panierId = lastExport.gaiaPanierId;
    if (!panierId) {
      return [];
    }
    const previous = this.exportState.parseLines(lastExport.lines);
    const previousByProduct = new Map(
      previous.map((line) => [line.productId, line]),
    );
    const nextProductIds = new Set(mapperLines.map((line) => line.productId));
    const mutations: PanierLigneMutation[] = [];

    for (const line of mapperLines) {
      const quantity = Math.max(1, Math.floor(line.quantity));
      const existing = previousByProduct.get(line.productId);
      if (!existing?.gaiaLigneId) {
        // `Id` est ici une clé de corrélation : Gaia la renvoie en `_FakeId` et
        // assigne le véritable identifiant, qu'on relit dans la réponse.
        mutations.push({
          action: 'create',
          id: randomUUID(),
          productId: line.productId,
          idPanier: panierId,
          idProduit: line.klipsoProduitId,
          idDossierExp: exhibitor.calypsoDossierId ?? undefined,
          qte1: quantity,
        });
        continue;
      }
      const previousQuantity = Math.max(1, Math.floor(existing.quantity ?? 1));
      if (previousQuantity !== quantity) {
        mutations.push({
          action: 'update',
          id: existing.gaiaLigneId,
          productId: line.productId,
          qte1: quantity,
        });
      }
    }

    for (const line of previous) {
      if (!nextProductIds.has(line.productId) && line.gaiaLigneId) {
        mutations.push({ action: 'delete', id: line.gaiaLigneId });
      }
    }

    return mutations;
  }

  /**
   * Synchronise les lignes du panier existant et rend l'état des lignes **tel que
   * Gaia le connaît**, dans la forme d'une réponse `Basket/Valorize`.
   *
   * Sans cette valeur de retour, l'instantané écrit après une mise à jour repartait
   * d'identifiants fraîchement générés : une mise à jour réussie rendait la suivante
   * impossible.
   */
  private async syncPanierLignes(
    ctx: Awaited<ReturnType<KlipsoSessionService['resolveContext']>>,
    lastExport: { gaiaPanierId: string | null; lines: Prisma.JsonValue },
    mapperLines: BasketMapperLineInput[],
    exhibitor: { calypsoDossierId: string | null },
  ): Promise<Array<{ Id: string; IdProduit: string }>> {
    const previousByProduct = new Map(
      this.exportState
        .parseLines(lastExport.lines)
        .map((line) => [line.productId, line]),
    );
    const mutations = this.buildPanierLigneMutations(
      lastExport,
      mapperLines,
      exhibitor,
    );

    const createdByProduct = new Map<string, string>();
    if (mutations.length > 0) {
      const response = await this.gaiaClient.postJson(
        ctx,
        'Entity',
        'Save',
        buildPanierLigneSaveBody(mutations),
      );
      const assignedByFakeId = readCreatedPanierLigneIds(response);
      for (const mutation of mutations) {
        if (
          mutation.action !== 'create' ||
          !mutation.id ||
          !mutation.productId
        ) {
          continue;
        }
        const assigned = assignedByFakeId.get(mutation.id);
        if (assigned) {
          createdByProduct.set(mutation.productId, assigned);
        }
      }
    }

    const lines: Array<{ Id: string; IdProduit: string }> = [];
    for (const line of mapperLines) {
      const id =
        createdByProduct.get(line.productId) ??
        previousByProduct.get(line.productId)?.gaiaLigneId;
      if (id) {
        lines.push({ Id: id, IdProduit: line.klipsoProduitId });
      }
    }
    return lines;
  }

  private async persistExport(params: {
    sessionId: string;
    exhibitorId: string;
    salespersonId: string;
    cartId: string | null;
    commercialActionPlanId?: string | null;
    status: 'SUCCESS' | 'FAILED' | 'SKIPPED';
    lines: unknown[];
    idSocieteFact: string | null;
    idIndividu: string | null;
    idDossierExp: string | null;
    contentHash: string;
    simulated: boolean;
    requestPayload: unknown;
    responsePayload: unknown;
    errorMessage: string | null;
    gaiaPanierId: string | null;
    noPanier: string | null;
    etat: string | null;
    totalAmount: number;
    currency: string;
  }) {
    return this.prisma.klipsoBasketExport.create({
      data: {
        sessionId: params.sessionId,
        exhibitorId: params.exhibitorId,
        salespersonId: params.salespersonId,
        cartId: params.cartId,
        commercialActionPlanId: params.commercialActionPlanId ?? null,
        status: params.status,
        lines: params.lines as Prisma.InputJsonValue,
        idSocieteFact: params.idSocieteFact,
        idIndividu: params.idIndividu,
        idDossierExp: params.idDossierExp,
        contentHash: params.contentHash,
        simulated: params.simulated,
        requestPayload: params.requestPayload as Prisma.InputJsonValue,
        responsePayload: params.responsePayload as Prisma.InputJsonValue,
        errorMessage: params.errorMessage,
        gaiaPanierId: params.gaiaPanierId,
        noPanier: params.noPanier,
        etat: params.etat,
        totalAmount: params.totalAmount,
        currency: params.currency,
        // Jamais posé ici : `supersededByExportId` désigne l'export qui a remplacé
        // celui-ci, donc un export naissant ne peut pas l'avoir. Y écrire l'identifiant
        // du *précédent* inversait le sens, et neutralisait au passage l'`updateMany`
        // ci-dessous, gardé par `supersededByExportId: null`. Mesuré le 18/09 sur
        // staging : toute la chaîne d'historique pointait à l'envers.
        supersededByExportId: null,
      },
    });
  }
}
