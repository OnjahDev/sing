import { Prisma, type PrismaClient } from '@prisma/client';

/**
 * Cart and brief cleanup after the products withdrawn from sale in Klipso (invisible
 * front AND back, tickets #46 and #50) are hidden.
 *
 * Business rule validated on 2026-10-16: at the morning import, a product withdrawn in
 * Klipso leaves the carts holding it, and the sales person is told why. For this case
 * it replaces the #46 rule "a product already in a cart stays there". Products hidden
 * by an admin are not concerned.
 */

/** One automatically removed product, as the sales person sees it in the notice. */
export type WithdrawnProductNoticeEntry = {
  productId: string;
  code: string;
  nameFr: string;
  nameEn: string;
  /** Quantity that was in the cart; 0 when the product was only in a brief. */
  quantity: number;
  removedFromCart: boolean;
  /** Number of briefs not yet sent to Klipso the product was removed from. */
  removedFromBriefCount: number;
  /** ISO date of the latest removal. */
  removedAt: string;
};

export type RetiredProductsCartCleanupResult = {
  /** Deleted cart lines. */
  cartLineCount: number;
  /** Carts that lost at least one line. */
  cartCount: number;
  /** Deleted brief lines. */
  briefLineCount: number;
};

/** Size of the `IN (...)` lists, well below the Postgres bind limit. */
const ID_CHUNK = 1000;

/**
 * A brief whose Klipso quote already exists is never sent again
 * (`KlipsoBasketExportService.exportPlan`): it is kept as is, as the record of what was
 * sent. Only briefs without a real quote are cleaned.
 */
const REAL_KLIPSO_EXPORT_WHERE: Prisma.KlipsoBasketExportWhereInput = {
  status: 'SUCCESS',
  simulated: false,
  AND: [{ gaiaPanierId: { not: null } }, { gaiaPanierId: { not: '' } }],
};

type RetiredProduct = {
  id: string;
  code: string;
  nameFr: string;
  nameEn: string;
};

type PairRemovals = {
  salespersonId: string;
  exhibitorId: string;
  productIds: Set<string>;
  briefLineIds: string[];
  /** Distinct briefs touched, per product. */
  briefIdsByProduct: Map<string, Set<string>>;
};

/**
 * Removes from the carts, and from the briefs not yet sent to Klipso, the session
 * products Klipso withdrew from sale (`retiredCodes`, read from
 * `catalogue_produits_retires.csv`), then records on the sales person's cart what was
 * removed.
 *
 * Only session products carrying one of these codes AND hidden (`isActive = false`)
 * are targeted: a product hidden by an admin, or listed by no retired file, is left
 * alone. One transaction per sales person × exhibitor pair, so the import never holds
 * a long transaction.
 */
export async function removeRetiredProductsFromCarts(
  prisma: PrismaClient,
  sessionId: string,
  retiredCodes: string[],
  now: Date = new Date(),
): Promise<RetiredProductsCartCleanupResult> {
  const result: RetiredProductsCartCleanupResult = {
    cartLineCount: 0,
    cartCount: 0,
    briefLineCount: 0,
  };
  const sid = sessionId.trim();
  const codes = [...new Set(retiredCodes.map((c) => c.trim()).filter(Boolean))];
  if (!sid || codes.length === 0) {
    return result;
  }

  const products: RetiredProduct[] = [];
  for (const chunk of chunks(codes)) {
    products.push(
      ...(await prisma.product.findMany({
        where: { sessionId: sid, code: { in: chunk }, isActive: false },
        select: { id: true, code: true, nameFr: true, nameEn: true },
      })),
    );
  }
  if (products.length === 0) {
    return result;
  }
  const productById = new Map(products.map((p) => [p.id, p]));
  const productIds = [...productById.keys()];

  const pairs = new Map<string, PairRemovals>();
  const pairFor = (salespersonId: string, exhibitorId: string) => {
    const key = `${salespersonId}\u0000${exhibitorId}`;
    let pair = pairs.get(key);
    if (!pair) {
      pair = {
        salespersonId,
        exhibitorId,
        productIds: new Set(),
        briefLineIds: [],
        briefIdsByProduct: new Map(),
      };
      pairs.set(key, pair);
    }
    return pair;
  };

  for (const chunk of chunks(productIds)) {
    const cartItems = await prisma.recommendationCartItem.findMany({
      where: {
        productId: { in: chunk },
        cart: { exhibitor: { sessionId: sid } },
      },
      select: {
        productId: true,
        cart: { select: { salespersonId: true, exhibitorId: true } },
      },
    });
    for (const item of cartItems) {
      pairFor(item.cart.salespersonId, item.cart.exhibitorId).productIds.add(
        item.productId,
      );
    }

    const briefLines = await prisma.commercialActionPlanProduct.findMany({
      where: {
        productId: { in: chunk },
        plan: {
          exhibitor: { sessionId: sid },
          klipsoExports: { none: REAL_KLIPSO_EXPORT_WHERE },
        },
      },
      select: {
        id: true,
        planId: true,
        productId: true,
        plan: { select: { salespersonId: true, exhibitorId: true } },
      },
    });
    for (const line of briefLines) {
      const pair = pairFor(line.plan.salespersonId, line.plan.exhibitorId);
      pair.productIds.add(line.productId);
      pair.briefLineIds.push(line.id);
      const briefIds = pair.briefIdsByProduct.get(line.productId) ?? new Set();
      briefIds.add(line.planId);
      pair.briefIdsByProduct.set(line.productId, briefIds);
    }
  }

  for (const pair of pairs.values()) {
    const removed = await prisma.$transaction((tx) =>
      removeForPair(tx, pair, productById, now),
    );
    result.cartLineCount += removed.cartLineCount;
    result.briefLineCount += removed.briefLineCount;
    if (removed.cartLineCount > 0) {
      result.cartCount += 1;
    }
  }

  if (pairs.size > 0) {
    console.log(
      `Produits retirés Klipso : ${result.cartLineCount} ligne(s) retirée(s) de ` +
        `${result.cartCount} panier(s), ${result.briefLineCount} ligne(s) de brief non envoyé.`,
    );
  }
  return result;
}

async function removeForPair(
  tx: Prisma.TransactionClient,
  pair: PairRemovals,
  productById: Map<string, RetiredProduct>,
  now: Date,
): Promise<{ cartLineCount: number; briefLineCount: number }> {
  const productIds = [...pair.productIds];
  const cart = await tx.recommendationCart.findUnique({
    where: {
      salespersonId_exhibitorId: {
        salespersonId: pair.salespersonId,
        exhibitorId: pair.exhibitorId,
      },
    },
    select: { id: true, withdrawnProductsNotice: true },
  });

  // Relu dans la transaction : le commercial a pu réenregistrer son panier depuis la
  // recherche (`setItems` recrée toutes les lignes).
  const cartLines = cart
    ? await tx.recommendationCartItem.findMany({
        where: { cartId: cart.id, productId: { in: productIds } },
        select: { productId: true, quantity: true },
      })
    : [];
  if (cart && cartLines.length > 0) {
    await tx.recommendationCartItem.deleteMany({
      where: { cartId: cart.id, productId: { in: productIds } },
    });
  }

  let briefLineCount = 0;
  if (pair.briefLineIds.length > 0) {
    const { count } = await tx.commercialActionPlanProduct.deleteMany({
      where: {
        id: { in: pair.briefLineIds },
        plan: { klipsoExports: { none: REAL_KLIPSO_EXPORT_WHERE } },
      },
    });
    briefLineCount = count;
  }

  const quantityByProduct = new Map(
    cartLines.map((line) => [line.productId, line.quantity]),
  );
  const entries: WithdrawnProductNoticeEntry[] = [];
  for (const productId of productIds) {
    const product = productById.get(productId);
    const quantity = quantityByProduct.get(productId);
    const briefCount = pair.briefIdsByProduct.get(productId)?.size ?? 0;
    if (!product || (quantity === undefined && briefCount === 0)) {
      continue;
    }
    entries.push({
      productId,
      code: product.code,
      nameFr: product.nameFr,
      nameEn: product.nameEn,
      quantity: quantity ?? 0,
      removedFromCart: quantity !== undefined,
      removedFromBriefCount: briefCount,
      removedAt: now.toISOString(),
    });
  }

  // Sans panier (brief seul, cas théorique : un brief naît d'un panier), rien ne
  // porte le message ; le retrait a quand même lieu.
  if (cart && entries.length > 0) {
    await tx.recommendationCart.update({
      where: { id: cart.id },
      data: {
        withdrawnProductsNotice: mergeWithdrawnProductsNotice(
          parseWithdrawnProductsNotice(cart.withdrawnProductsNotice),
          entries,
        ),
      },
    });
  }

  return { cartLineCount: cartLines.length, briefLineCount };
}

/**
 * Adds today's removals to the notice already shown: one entry per product, the latest
 * removal wins, brief counts add up.
 */
export function mergeWithdrawnProductsNotice(
  previous: WithdrawnProductNoticeEntry[],
  added: WithdrawnProductNoticeEntry[],
): WithdrawnProductNoticeEntry[] {
  const byProduct = new Map(previous.map((entry) => [entry.productId, entry]));
  for (const entry of added) {
    const old = byProduct.get(entry.productId);
    byProduct.set(
      entry.productId,
      old
        ? {
            ...entry,
            quantity: entry.removedFromCart ? entry.quantity : old.quantity,
            removedFromCart: entry.removedFromCart || old.removedFromCart,
            removedFromBriefCount:
              entry.removedFromBriefCount + old.removedFromBriefCount,
          }
        : entry,
    );
  }
  return [...byProduct.values()];
}

/** Reads the JSON column; a malformed entry is skipped rather than breaking the cart. */
export function parseWithdrawnProductsNotice(
  raw: Prisma.JsonValue | null | undefined,
): WithdrawnProductNoticeEntry[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  const entries: WithdrawnProductNoticeEntry[] = [];
  for (const value of raw) {
    if (typeof value !== 'object' || value == null || Array.isArray(value)) {
      continue;
    }
    const v = value as Record<string, unknown>;
    // Les entiers vont dans un `Int!` GraphQL : une valeur hors bornes ferait échouer
    // toute la requête panier, on saute donc l'entrée.
    if (
      typeof v.productId !== 'string' ||
      typeof v.code !== 'string' ||
      typeof v.removedAt !== 'string' ||
      Number.isNaN(Date.parse(v.removedAt)) ||
      !isGraphqlInt(v.quantity) ||
      !isGraphqlInt(v.removedFromBriefCount)
    ) {
      continue;
    }
    entries.push({
      productId: v.productId,
      code: v.code,
      nameFr: typeof v.nameFr === 'string' ? v.nameFr : v.code,
      nameEn: typeof v.nameEn === 'string' ? v.nameEn : '',
      quantity: v.quantity,
      removedFromCart: v.removedFromCart === true,
      removedFromBriefCount: v.removedFromBriefCount,
      removedAt: v.removedAt,
    });
  }
  return entries;
}

/** Non-negative integer that fits a GraphQL `Int` (32-bit signed). */
function isGraphqlInt(value: unknown): value is number {
  return (
    typeof value === 'number' &&
    Number.isInteger(value) &&
    value >= 0 &&
    value <= 2_147_483_647
  );
}

function chunks<T>(values: T[]): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < values.length; i += ID_CHUNK) {
    out.push(values.slice(i, i + ID_CHUNK));
  }
  return out;
}
