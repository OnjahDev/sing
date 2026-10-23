import { Injectable } from '@nestjs/common';
import type { Exhibitor, Salesperson } from '@prisma/client';
import type { RecommendationCartWithItems } from '../graphql-api/recommendation-cart.service';
import { ExhibitorScoredProductService } from '../graphql-api/exhibitor-scored-product.service';
import { ExhibitorAzureService } from '../graphql-api/exhibitor-azure.service';
import { loadExhibitorPrioRow } from '../graphql-api/exhibitor-prio-row.loader';
import { decimalToGraphqlString } from '../graphql-api/exhibitor-prio.helpers';
import {
  countryDisplayName,
  exhibitorActivityDomainLabel,
  exhibitorFidelityLabel,
  productDisplayName,
} from '../lib/exhibitor-taxonomy-labels';
import { sessionCurrentLabel } from '../graphql-api/edition-context.util';
import {
  exhibitorContactDisplayName,
  exhibitorContactEmail,
  exhibitorContactPrincipalForPrompt,
} from '../lib/exhibitor-contact';
import { PrismaService } from '../prisma/prisma.service';
import { SessionService } from '../session/session.service';
import { ExhibitorBriefSetService } from './exhibitor-brief-set.service';
import {
  formatOutputLanguageForPrompt,
  resolveCallBriefLocale,
  resolveOutputLocale,
} from './output-locale';

const MISSING_VALUE = 'n.c.';

@Injectable()
export class PromptVariablesBuilder {
  constructor(
    private readonly prisma: PrismaService,
    private readonly sessions: SessionService,
    private readonly scoredProducts: ExhibitorScoredProductService,
    private readonly exhibitorAzure: ExhibitorAzureService,
    private readonly briefSets: ExhibitorBriefSetService,
  ) {}

  async buildForExhibitorContext(
    exhibitor: Exhibitor,
    options?: { locale?: string },
  ): Promise<Record<string, string>> {
    const locale = options?.locale;
    const sessionId = exhibitor.sessionId.trim();
    const briefLocale = resolveCallBriefLocale(exhibitor);
    const [base, catalogStock, briefSet] = await Promise.all([
      this.loadExhibitorBaseVars(exhibitor, sessionId, locale),
      this.loadCatalogVars(sessionId, locale),
      this.briefSets.findByExhibitorAndLocale(exhibitor.id, briefLocale),
    ]);
    return {
      ...base,
      ...catalogStock,
      'briefs.brief1': briefSet?.brief1?.trim() || MISSING_VALUE,
      'briefs.brief2': briefSet?.brief2?.trim() || MISSING_VALUE,
      'sortie.langue': formatOutputLanguageForPrompt(locale),
    };
  }

  async buildForPitch(
    cart: RecommendationCartWithItems,
    exhibitor: Exhibitor,
    salesperson: Salesperson | null,
    briefs: { brief1: string; brief2: string },
    options?: { locale?: string },
  ): Promise<Record<string, string>> {
    const locale = options?.locale;
    const callBriefLocale = resolveCallBriefLocale(exhibitor);
    const sessionId = exhibitor.sessionId.trim();
    const cartLines = cart.items.map((item, index) => {
      const name = productDisplayName(item.product, locale);
      const quantitySuffix = item.quantity > 1 ? ` ×${item.quantity}` : '';
      return `${index + 1}. ${name}${quantitySuffix} (id: ${item.product.id})`;
    });
    // Le Brief 3 dépend du contexte exposant complet (ancienneté, surface,
    // fidélité, objectifs DP, dimensions algo) au même titre que le mail —
    // sans ce merge, ces placeholders restaient tous non résolus ("n.c.")
    // dans le prompt réellement envoyé au LLM.
    const [base, catalogStock] = await Promise.all([
      this.loadExhibitorBaseVars(exhibitor, sessionId, callBriefLocale),
      this.loadCatalogVars(sessionId, locale),
    ]);

    return {
      ...base,
      'sales.produits_selectionnes':
        cartLines.length > 0
          ? cartLines.join('\n')
          : '(aucun produit sélectionné)',
      'briefs.brief1': briefs.brief1,
      'briefs.brief2': briefs.brief2,
      'salesperson.name': salesperson?.name ?? exhibitor.salesRepName ?? '',
      'salesperson.id': salesperson?.id ?? cart.salespersonId,
      'sortie.langue': formatOutputLanguageForPrompt(callBriefLocale),
      ...catalogStock,
    };
  }

  /**
   * Variables du mail de relance (Brief 4). Réutilise le contexte exposant
   * complet (profil, historique, dimensions algo) comme le Brief 3, et ajoute
   * les variables destinataire/signataire propres au mail. Les produits
   * proviennent du brief déjà généré (plan), pas du panier en cours.
   * Le Brief 2 (actualités) n'est volontairement pas utilisé par ce prompt :
   * `briefs.brief1`/`briefs.brief2` sont injectés s'ils existent déjà (jamais
   * régénérés) pour rester disponibles si le prompt venait à les référencer.
   */
  async buildForMail(
    products: Array<{ productId: string; nameFr: string; nameEn: string }>,
    exhibitor: Exhibitor,
    salesperson: Salesperson | null,
    briefs: { brief1: string; brief2: string },
  ): Promise<Record<string, string>> {
    const callBriefLocale = resolveCallBriefLocale(exhibitor);
    const sessionId = exhibitor.sessionId.trim();
    const base = await this.loadExhibitorBaseVars(
      exhibitor,
      sessionId,
      callBriefLocale,
    );
    const productLines = products.map((product, index) => {
      const name = productDisplayName(product, callBriefLocale);
      return `${index + 1}. ${name} (id: ${product.productId})`;
    });
    const contactDisplayName = exhibitorContactDisplayName(exhibitor);

    return {
      ...base,
      'exposant.contact_principal_email': exhibitorContactEmail(exhibitor),
      'exposant.contact_principal_civilite_nom': contactDisplayName,
      'exposant.contact_nom_affichage': contactDisplayName,
      'sales.produits_selectionnes':
        productLines.length > 0
          ? productLines.join('\n')
          : '(aucun produit sélectionné)',
      'sales.prenom_nom': salesperson?.name ?? exhibitor.salesRepName ?? '',
      'briefs.brief1': briefs.brief1,
      'briefs.brief2': briefs.brief2,
      'sortie.langue': formatOutputLanguageForPrompt(callBriefLocale),
    };
  }

  /** @deprecated Utiliser buildForExhibitorContext + buildForPitch */
  async buildForCart(
    cart: RecommendationCartWithItems,
    exhibitor: Exhibitor,
    salesperson: Salesperson | null,
    options?: { locale?: string },
  ): Promise<Record<string, string>> {
    const locale = options?.locale;
    const sessionId = exhibitor.sessionId.trim();
    const base = await this.loadExhibitorBaseVars(exhibitor, sessionId, locale);
    const cartLines = cart.items.map((item, index) => {
      const name = productDisplayName(item.product, locale);
      const quantitySuffix = item.quantity > 1 ? ` ×${item.quantity}` : '';
      return `${index + 1}. ${name}${quantitySuffix} (id: ${item.product.id})`;
    });

    return {
      ...base,
      'sales.produits_selectionnes':
        cartLines.length > 0
          ? cartLines.join('\n')
          : '(aucun produit sélectionné)',
      'salesperson.name': salesperson?.name ?? exhibitor.salesRepName ?? '',
      'salesperson.id': salesperson?.id ?? cart.salespersonId,
      'sortie.langue': formatOutputLanguageForPrompt(locale),
    };
  }

  private async loadExhibitorBaseVars(
    exhibitor: Exhibitor,
    sessionId: string,
    locale?: string,
  ): Promise<Record<string, string>> {
    const resolved = await this.sessions.resolve(sessionId);
    const sessionLabel = sessionCurrentLabel(resolved);
    const prioRow = await loadExhibitorPrioRow(this.prisma, exhibitor);
    const financial = await this.exhibitorAzure
      .getFinancialProfile(
        exhibitor.companyName,
        resolved.codeAnalytique,
        sessionLabel,
        exhibitor.id,
      )
      .catch(() => null);

    const recoByOrigin = await this.loadRecoLists(
      exhibitor.id,
      sessionId,
      locale,
    );

    const surfaceN = decimalOrEmpty(prioRow?.surfaceStandNu);
    const surfacePrec = decimalOrEmpty(prioRow?.surfaceStandNuPrec);
    const deltaSurface = computeDeltaPercent(surfaceN, surfacePrec);
    // Année réelle de la dernière participation connue — PAS toujours N-1 :
    // un exposant qui a sauté une ou plusieurs éditions compare vs N-2, N-4…
    // (même champ lake que `anneeParticipationPrec` côté front, cf. section
    // « Pilotage commercial » de la fiche exposant).
    const anneePrec =
      prioRow?.anneeParticipationPrec != null
        ? String(prioRow.anneeParticipationPrec)
        : '';

    const countryCode =
      exhibitor.affiliatedCountry?.trim() || exhibitor.country?.trim() || '';
    const countryLabel = countryDisplayName(countryCode, locale);

    const salonVars = await this.loadSalonVars(sessionId);
    // Rang de l'édition en cours pour cet exposant (éditions passées + celle en
    // préparation), pas seulement le nombre d'éditions déjà faites : un exposant
    // qui a fait 1 édition passée et devient prospect pour la suivante en est à
    // sa 2e édition, pas sa 1re — cf. `editionsBeforeCurrent` (session en cours
    // explicitement exclue du COMPTE d'éditions passées côté requête lake).
    const ancienneteSalon =
      financial != null ? String(financial.editionsBeforeCurrent + 1) : 'n.c.';

    return {
      ...salonVars,
      'exposant.nom': exhibitor.companyName,
      'exposant.pays': countryLabel || countryCode || 'n.c.',
      'exposant.domaine': await exhibitorActivityDomainLabel(
        this.prisma,
        sessionId,
        exhibitor.activityDomain,
        locale,
      ),
      'exposant.surface_stand_n': surfaceN,
      'exposant.delta_surface_y1': deltaSurface,
      'exposant.annee_prec': anneePrec || MISSING_VALUE,
      'exposant.signal_surface_instruction': buildSignalSurfaceInstruction(
        deltaSurface,
        anneePrec,
      ),
      'exposant.ca_stand_n': decimalOrEmpty(prioRow?.caHorsVas),
      'exposant.ca_vas_n_1': decimalOrEmpty(prioRow?.caVasPrec),
      'exposant.ca_vas_n': decimalOrEmpty(prioRow?.caVas),
      'exposant.potentiel_vas': decimalOrEmpty(prioRow?.potentielVas),
      'exposant.anciennete_salon': ancienneteSalon,
      // Deprecated alias kept for prompts already stored in DB (default seeds
      // and personalized versions) still referencing the old `_silmo` key
      // name. Remove once every session's prompt content has been migrated.
      'exposant.anciennete_silmo': ancienneteSalon,
      'exposant.fidelite_salon': exhibitorFidelityLabel(
        exhibitor.fidelity,
        locale,
      ),
      'exposant.objectifs_declares':
        financial?.participationObjective?.trim() ?? '',
      'exposant.contact_principal':
        exhibitorContactPrincipalForPrompt(exhibitor),
      'exposant.contact_principal_email': exhibitorContactEmail(exhibitor),
      'exposant.contact_principal_civilite_nom':
        exhibitorContactDisplayName(exhibitor),
      'exposant.contact_nom_affichage': exhibitorContactDisplayName(exhibitor),
      'sales.prenom_nom': exhibitor.salesRepName ?? '',
      'algo.reco_historique': recoByOrigin.historique,
      'algo.reco_best_sellers': recoByOrigin.bestSellers,
      'algo.reco_coup_de_coeur': recoByOrigin.coupDeCoeur,
      'algo.reco_complementaires': recoByOrigin.complementaires,
    };
  }

  /**
   * Variables d'identité du salon (`{salon.*}`), résolues depuis `ExpoSession`.
   * Permettent de sortir le « Silmo » en dur des prompts (nom, secteur).
   */
  private async loadSalonVars(
    sessionId: string,
  ): Promise<Record<string, string>> {
    const session = await this.sessions.getById(sessionId).catch(() => null);
    if (!session) {
      return {};
    }
    return {
      'salon.nom': session.salonName,
      'salon.nom_complet': session.displayName,
      'salon.annee': String(session.year),
      'salon.secteur': session.sector?.trim() ?? '',
    };
  }

  private async loadCatalogVars(
    sessionId: string,
    locale?: string,
  ): Promise<Record<string, string>> {
    const products = await this.prisma.product.findMany({
      where: { sessionId: sessionId.trim(), isActive: true },
      orderBy: [{ nameFr: 'asc' }, { code: 'asc' }],
      select: {
        code: true,
        nameFr: true,
        nameEn: true,
        stock: true,
        stockDisponible: true,
        categoryPath: true,
        familyShort: true,
        descriptionFr: true,
        descriptionEn: true,
        kpiDigitaux: true,
      },
    });

    const stockLines = products.map((product) => {
      const name = productDisplayName(product, locale);
      return `${name} (${product.code}) : ${formatStockValue(product.stock)}`;
    });
    const stockDisponibleLines = products.map((product) => {
      const name = productDisplayName(product, locale);
      return `${name} (${product.code}) : ${formatStockValue(product.stockDisponible)}`;
    });
    const descriptifLines = products.map((product) => {
      const name = productDisplayName(product, locale);
      const description =
        (resolveOutputLocale(locale) === 'en-GB'
          ? product.descriptionEn
          : product.descriptionFr
        )?.trim() || 'n.c.';
      const category =
        product.categoryPath?.trim() || product.familyShort?.trim() || 'n.c.';
      const kpi = product.kpiDigitaux?.trim() || 'n.c.';
      return `${name} (${product.code}) — catégorie : ${category} | descriptif : ${description} | KPI : ${kpi}`;
    });

    return {
      'catalogue.stock':
        stockLines.length > 0 ? stockLines.join('\n') : '(vide)',
      'catalogue.stock_disponible':
        stockDisponibleLines.length > 0
          ? stockDisponibleLines.join('\n')
          : '(vide)',
      'catalogue.descriptif':
        descriptifLines.length > 0 ? descriptifLines.join('\n') : '(vide)',
    };
  }

  private async loadRecoLists(
    exhibitorId: string,
    sessionId: string,
    locale?: string,
  ): Promise<{
    historique: string;
    bestSellers: string;
    coupDeCoeur: string;
    complementaires: string;
  }> {
    try {
      const conn = await this.scoredProducts.listAllForExhibitor({
        sessionId,
        exhibitorId,
      });
      const byLogic = (logic: string) =>
        conn.edges
          .filter((e) => e.logic === logic)
          .slice(0, 8)
          .map((e) => productDisplayName(e.product, locale))
          .join(', ') || '(vide)';

      return {
        historique: byLogic('achat_historique'),
        bestSellers: byLogic('top_5_best_seller'),
        coupDeCoeur: 'n.c.',
        complementaires: byLogic('hors_salon'),
      };
    } catch {
      return {
        historique: 'n.c.',
        bestSellers: 'n.c.',
        coupDeCoeur: 'n.c.',
        complementaires: 'n.c.',
      };
    }
  }
}

function formatStockValue(value: number | null): string {
  return value == null ? 'illimité' : String(value);
}

function decimalOrEmpty(
  value: { toString(): string } | null | undefined,
): string {
  return decimalToGraphqlString(value) ?? '';
}

function computeDeltaPercent(current: string, previous: string): string {
  const cur = parseFloat(current);
  const prev = parseFloat(previous);
  if (!Number.isFinite(cur) || !Number.isFinite(prev) || prev === 0) {
    return '';
  }
  const pct = ((cur - prev) / prev) * 100;
  return pct.toFixed(1);
}

/**
 * Décide et rédige à l'avance l'instruction "signal surface" du Brief 3 (étape
 * diagnostic), au lieu de laisser le LLM comparer lui-même |delta| à 10 % — un
 * seuil numérique est peu fiable à faire respecter par un LLM dans un prompt.
 *
 * `previousYear` est l'année réelle de la dernière participation (peut être
 * antérieure à N-1) : on ne rédige jamais "vs N-1"/"cette année" en dur, ce
 * qui serait faux pour un exposant revenant après une ou plusieurs éditions
 * manquées.
 */
function buildSignalSurfaceInstruction(
  deltaSurfacePercent: string,
  previousYear: string,
): string {
  const delta = parseFloat(deltaSurfacePercent);
  if (!Number.isFinite(delta)) {
    return 'Donnée de surface non disponible : ne mentionne pas la surface du stand dans l’étape diagnostic.';
  }
  const comparison = previousYear || 'sa dernière participation';
  if (delta <= -10) {
    return (
      `Le stand recule de ${delta.toFixed(1)} % vs ${comparison} (signal significatif) — verbalise-le dans l’étape ` +
      `diagnostic avec cette formulation (+10 mots autorisés sur la limite de 40 pour cette étape) : ` +
      `« Nous avons noté que vous avez choisi un stand plus compact (${delta.toFixed(1)} %) par rapport à ${comparison} ; ` +
      `faisons en sorte que votre visibilité ne baisse pas pour autant, en compensant par des leviers hors-stand. »`
    );
  }
  if (delta >= 10) {
    return (
      `Le stand progresse de +${delta.toFixed(1)} % vs ${comparison} (signal significatif) — verbalise-le dans l’étape ` +
      `diagnostic avec cette formulation (+10 mots autorisés sur la limite de 40 pour cette étape) : ` +
      `« Vous augmentez votre stand de ${delta.toFixed(1)} % par rapport à ${comparison} ; capitalisons sur cette dynamique ` +
      `pour pousser la visibilité du stand avec les outils de communication adaptés. »`
    );
  }
  return `Variation de surface non significative (${delta.toFixed(1)} % vs ${comparison}) : ne mentionne PAS la surface du stand dans l’étape diagnostic.`;
}
