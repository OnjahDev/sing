import { BadRequestException, Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { KlipsoQuantityGuardService } from '../klipso/klipso-quantity-guard.service';
import type { KlipsoQuantityLine } from '../klipso/klipso-quantity-rules';
import { PrismaService } from '../prisma/prisma.service';
import {
  productAvailableForAnalysisWhere,
  type ProductWithImage,
} from './product-catalog.service';

const cartInclude = {
  items: {
    orderBy: { createdAt: 'asc' as const },
    include: {
      product: {
        include: {
          image: true,
        },
      },
    },
  },
};

export type RecommendationCartWithItems = {
  id: string;
  salespersonId: string;
  exhibitorId: string;
  updatedAt: Date;
  /** Products removed by the morning import (ticket #50), see `withdrawnProducts`. */
  withdrawnProductsNotice?: Prisma.JsonValue | null;
  items: Array<{
    id: string;
    quantity: number;
    product: ProductWithImage;
  }>;
};

/** Ligne de panier à enregistrer : produit + quantité souhaitée. */
export type CartItemToSet = {
  productId: string;
  quantity: number;
};

type CartDb = Pick<PrismaService, 'recommendationCart'>;

@Injectable()
export class RecommendationCartService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly quantityGuard: KlipsoQuantityGuardService,
  ) {}

  async findByIdWithItems(
    cartId: string,
  ): Promise<RecommendationCartWithItems | null> {
    return this.prisma.recommendationCart.findUnique({
      where: { id: cartId },
      include: cartInclude,
    });
  }

  async getOrCreate(
    sessionId: string,
    salespersonId: string,
    exhibitorId: string,
  ): Promise<RecommendationCartWithItems> {
    const cart = await this.ensureCart(this.prisma, salespersonId, exhibitorId);
    return this.prisma.recommendationCart.findUniqueOrThrow({
      where: { id: cart.id },
      include: cartInclude,
    });
  }

  /**
   * The sales person has read the "withdrawn from sale in Klipso" notice (ticket #50):
   * it is cleared. The cart lines themselves are untouched.
   */
  async dismissWithdrawnProducts(
    sessionId: string,
    salespersonId: string,
    exhibitorId: string,
  ): Promise<RecommendationCartWithItems> {
    await this.prisma.recommendationCart.updateMany({
      where: { salespersonId, exhibitorId },
      data: { withdrawnProductsNotice: Prisma.DbNull },
    });
    return this.getOrCreate(sessionId, salespersonId, exhibitorId);
  }

  async setItems(
    sessionId: string,
    salespersonId: string,
    exhibitorId: string,
    items: CartItemToSet[],
  ): Promise<RecommendationCartWithItems> {
    const sessionKey = sessionId.trim();
    // Dédoublonnage par produit en conservant la dernière quantité fournie ;
    // la quantité est bornée à un entier >= 1.
    const quantityByProductId = new Map<string, number>();
    for (const item of items) {
      const productId = item.productId.trim();
      if (!productId) {
        continue;
      }
      quantityByProductId.set(productId, normalizeQuantity(item.quantity));
    }
    const uniqueIds = [...quantityByProductId.keys()];

    if (uniqueIds.length > 0) {
      const found = await this.prisma.product.findMany({
        where: {
          id: { in: uniqueIds },
          sessionId: sessionKey,
          isActive: true,
          hiddenInBackOffice: false,
          ...productAvailableForAnalysisWhere(sessionKey),
        },
        select: { id: true, klipsoProduitId: true, code: true, nameFr: true },
      });
      const foundSet = new Set(found.map((p) => p.id));
      const unavailable = uniqueIds.filter((id) => !foundSet.has(id));
      const kept = await this.findKeptUnavailableProducts(
        sessionKey,
        salespersonId,
        exhibitorId,
        unavailable,
        quantityByProductId,
      );
      const missing = unavailable.filter((id) => !kept.has(id));
      if (missing.length > 0) {
        throw new BadRequestException(
          `Produit(s) introuvable(s) : ${missing.join(', ')}`,
        );
      }

      // Premier des deux points de contrôle demandés par Comexposium : on refuse
      // d'enregistrer une quantité que Klipso ne pourra pas servir. Le second a lieu
      // juste avant l'envoi du devis, le stock pouvant bouger entre les deux.
      //
      // Seules les lignes ajoutées ou augmentées sont contrôlées. `setItems` réécrit le
      // panier entier à chaque sauvegarde : contrôler toutes les lignes gèlerait le
      // panier dès qu'un produit déjà dedans passe en rupture, au point d'empêcher de
      // l'en retirer. Baisser une quantité, retirer une ligne ou toucher à un autre
      // produit reste donc toujours possible ; le produit fautif, lui, sera arrêté à
      // l'export s'il est toujours là.
      const increased = await this.findAddedOrIncreasedProducts(
        salespersonId,
        exhibitorId,
        found,
        quantityByProductId,
      );
      await this.quantityGuard.assertQuantitiesAllowed(increased, 'cart', {
        sessionId: sessionKey,
        exhibitorId,
        salespersonId,
      });
    }

    // ensureCart hors transaction : un P2002 (course avec getOrCreate) invalide la
    // transaction Postgres ; un findUnique ensuite renvoie 25P02.
    const cart = await this.ensureCart(this.prisma, salespersonId, exhibitorId);

    return this.prisma.$transaction(async (tx) => {
      await tx.recommendationCartItem.deleteMany({
        where: { cartId: cart.id },
      });

      if (uniqueIds.length > 0) {
        await tx.recommendationCartItem.createMany({
          data: uniqueIds.map((productId) => ({
            cartId: cart.id,
            productId,
            quantity: quantityByProductId.get(productId) ?? 1,
          })),
        });
      }

      return tx.recommendationCart.findUniqueOrThrow({
        where: { id: cart.id },
        include: cartInclude,
      });
    });
  }

  /**
   * Products no longer offered that a cart line already holds. Business rule (#46): a
   * product hidden by an admin and already in a cart stays there, so the sales person
   * can still save the rest of the cart. It is kept only at its saved quantity or
   * lower: adding it, or raising its quantity, is refused like any unknown product.
   *
   * A product withdrawn in Klipso no longer stays: the morning import removes it from
   * the carts (ticket #50, `removeRetiredProductsFromCarts`). Until that import has run
   * once, this tolerance still lets a cart holding one be saved.
   */
  private async findKeptUnavailableProducts(
    sessionKey: string,
    salespersonId: string,
    exhibitorId: string,
    unavailableIds: string[],
    quantityByProductId: Map<string, number>,
  ): Promise<Set<string>> {
    if (unavailableIds.length === 0) {
      return new Set();
    }
    const existing = await this.prisma.recommendationCart.findUnique({
      where: { salespersonId_exhibitorId: { salespersonId, exhibitorId } },
      select: { items: { select: { productId: true, quantity: true } } },
    });
    const savedQuantity = new Map(
      (existing?.items ?? []).map((item) => [item.productId, item.quantity]),
    );
    const candidates = unavailableIds.filter((id) => {
      const saved = savedQuantity.get(id);
      return saved !== undefined && (quantityByProductId.get(id) ?? 1) <= saved;
    });
    if (candidates.length === 0) {
      return new Set();
    }
    const inSession = await this.prisma.product.findMany({
      where: { id: { in: candidates }, sessionId: sessionKey },
      select: { id: true },
    });
    return new Set(inSession.map((p) => p.id));
  }

  /**
   * Lignes dont la quantité augmente par rapport au panier enregistré, y compris les
   * produits qui n'y étaient pas. Ce sont les seules qui engagent un contrôle de
   * disponibilité : le reste du panier n'est pas aggravé par la requête en cours.
   */
  private async findAddedOrIncreasedProducts(
    salespersonId: string,
    exhibitorId: string,
    products: Array<{
      id: string;
      klipsoProduitId: string | null;
      code: string;
      nameFr: string;
    }>,
    quantityByProductId: Map<string, number>,
  ): Promise<KlipsoQuantityLine[]> {
    const existing = await this.prisma.recommendationCart.findUnique({
      where: { salespersonId_exhibitorId: { salespersonId, exhibitorId } },
      select: { items: { select: { productId: true, quantity: true } } },
    });
    const previousQuantityByProductId = new Map(
      (existing?.items ?? []).map((item) => [item.productId, item.quantity]),
    );

    const lines: KlipsoQuantityLine[] = [];
    for (const product of products) {
      const quantity = quantityByProductId.get(product.id) ?? 1;
      const previous = previousQuantityByProductId.get(product.id) ?? 0;
      if (quantity <= previous) {
        continue;
      }
      lines.push({
        productId: product.id,
        klipsoProduitId: product.klipsoProduitId,
        code: product.code,
        nameFr: product.nameFr,
        quantity,
      });
    }
    return lines;
  }

  /**
   * Crée le panier s'il n'existe pas. Gère la course concurrente sur
   * (salespersonId, exhibitorId) — ne pas appeler dans une transaction Prisma
   * après un create raté (P2002), la transaction Postgres reste abortée.
   */
  private async ensureCart(
    db: CartDb,
    salespersonId: string,
    exhibitorId: string,
  ): Promise<{ id: string }> {
    const where = {
      salespersonId_exhibitorId: { salespersonId, exhibitorId },
    };

    const existing = await db.recommendationCart.findUnique({ where });
    if (existing) {
      return existing;
    }

    try {
      return await db.recommendationCart.create({
        data: { salespersonId, exhibitorId },
      });
    } catch (error) {
      if (isUniqueConstraintViolation(error)) {
        const raced = await db.recommendationCart.findUnique({ where });
        if (raced) {
          return raced;
        }
      }
      throw error;
    }
  }
}

function isUniqueConstraintViolation(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === 'P2002'
  );
}

/** Borne la quantité d'une ligne de panier à un entier >= 1. */
function normalizeQuantity(quantity: number): number {
  if (!Number.isFinite(quantity)) {
    return 1;
  }
  return Math.max(1, Math.floor(quantity));
}
