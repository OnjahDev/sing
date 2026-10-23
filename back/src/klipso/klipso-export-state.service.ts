import { Injectable } from '@nestjs/common';
import type { KlipsoBasketExport, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { computeKlipsoContentHash } from './klipso-content-hash';
import type {
  KlipsoBasketExportLineSnapshot,
  KlipsoExportState,
} from './klipso.types';

type CartWithItems = {
  id: string;
  items: Array<{
    quantity: number;
    product: {
      id: string;
      code: string;
      nameFr: string;
      nameEn: string;
      basePrice: Prisma.Decimal;
      currency: string;
    };
  }>;
};

@Injectable()
export class KlipsoExportStateService {
  constructor(private readonly prisma: PrismaService) {}

  computeContentHashForCart(
    cart: CartWithItems,
    exhibitor: {
      calypsoDossierId: string | null;
      klipsoSocieteId: string | null;
      klipsoIndividuId: string | null;
    },
  ): string {
    return computeKlipsoContentHash({
      products: cart.items.map((item) => ({
        productId: item.product.id,
        quantity: item.quantity,
      })),
      idDossierExp: exhibitor.calypsoDossierId ?? '',
      idSocieteFact: exhibitor.klipsoSocieteId ?? '',
      idIndividu: exhibitor.klipsoIndividuId ?? '',
    });
  }

  /**
   * Dernier devis **réellement persisté** côté Klipso.
   *
   * Une simulation (`savePanier:false` ou trace dry-run) est enregistrée en SUCCESS pour
   * l'historique, mais rien n'existe côté Klipso : elle ne peut donc ni servir de cible à
   * une mise à jour de lignes, ni tenir lieu de devis déjà poussé.
   */
  async getLastRealExport(params: {
    sessionId: string;
    exhibitorId: string;
    salespersonId: string;
  }): Promise<KlipsoBasketExport | null> {
    return this.prisma.klipsoBasketExport.findFirst({
      where: {
        sessionId: params.sessionId,
        exhibitorId: params.exhibitorId,
        salespersonId: params.salespersonId,
        status: 'SUCCESS',
        simulated: false,
      },
      orderBy: { exportedAt: 'desc' },
    });
  }

  /** Devis SUCCESS dont le hash correspond au panier actuel (réel d’abord, plus récent ensuite). */
  async findSuccessfulExportByContentHash(params: {
    sessionId: string;
    exhibitorId: string;
    salespersonId: string;
    contentHash: string;
  }): Promise<KlipsoBasketExport | null> {
    return this.prisma.klipsoBasketExport.findFirst({
      where: {
        sessionId: params.sessionId,
        exhibitorId: params.exhibitorId,
        salespersonId: params.salespersonId,
        status: 'SUCCESS',
        contentHash: params.contentHash,
      },
      orderBy: [{ simulated: 'asc' }, { exportedAt: 'desc' }],
    });
  }

  /** Devis réellement persisté côté Klipso pour ce contenu de panier (hors simulations). */
  async findRealExportByContentHash(params: {
    sessionId: string;
    exhibitorId: string;
    salespersonId: string;
    contentHash: string;
  }): Promise<KlipsoBasketExport | null> {
    return this.prisma.klipsoBasketExport.findFirst({
      where: {
        sessionId: params.sessionId,
        exhibitorId: params.exhibitorId,
        salespersonId: params.salespersonId,
        status: 'SUCCESS',
        simulated: false,
        contentHash: params.contentHash,
      },
      orderBy: { exportedAt: 'desc' },
    });
  }

  async resolveExportState(params: {
    sessionId: string;
    exhibitorId: string;
    salespersonId: string;
    currentHash: string;
  }): Promise<KlipsoExportState> {
    // Seul un devis réel fait basculer l'état : une simulation n'a rien créé côté Klipso,
    // et masquer le bouton d'export après une simulation empêcherait de pousser le devis
    // pour de bon (le contenu du panier étant inchangé, le hash reste le même).
    const matching = await this.findRealExportByContentHash({
      ...params,
      contentHash: params.currentHash,
    });
    if (matching) {
      return 'PUSHED';
    }
    const last = await this.getLastRealExport(params);
    return last ? 'MODIFIED_SINCE_PUSH' : 'NEVER_PUSHED';
  }

  parseLines(raw: Prisma.JsonValue): KlipsoBasketExportLineSnapshot[] {
    if (!Array.isArray(raw)) {
      return [];
    }
    return raw.filter(
      (line): line is KlipsoBasketExportLineSnapshot =>
        typeof line === 'object' &&
        line != null &&
        'productId' in line &&
        'code' in line,
    );
  }
}
