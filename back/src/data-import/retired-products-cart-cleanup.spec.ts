import type { PrismaClient } from '@prisma/client';
import {
  mergeWithdrawnProductsNotice,
  parseWithdrawnProductsNotice,
  removeRetiredProductsFromCarts,
  type WithdrawnProductNoticeEntry,
} from './retired-products-cart-cleanup';

type FakeProduct = {
  id: string;
  sessionId: string;
  code: string;
  isActive: boolean;
  hiddenInBackOffice?: boolean;
  nameFr: string;
  nameEn: string;
};
type FakeCart = {
  id: string;
  salespersonId: string;
  exhibitorId: string;
  withdrawnProductsNotice: unknown;
};
type FakeItem = { cartId: string; productId: string; quantity: number };
type FakePlan = {
  id: string;
  salespersonId: string;
  exhibitorId: string;
  /** Devis Klipso réel déjà créé pour ce brief. */
  exported: boolean;
};
type FakePlanProduct = { id: string; planId: string; productId: string };

type InFilter = { in: string[] };

/**
 * Prisma en mémoire limité aux requêtes du nettoyage. Le cloisonnement par session
 * passe par l'exposant du panier / du brief, comme en base.
 */
function createFakePrisma(data: {
  exhibitorSession: Record<string, string>;
  products: FakeProduct[];
  carts: FakeCart[];
  items: FakeItem[];
  plans?: FakePlan[];
  planProducts?: FakePlanProduct[];
}) {
  const plans = data.plans ?? [];
  const planProducts = data.planProducts ?? [];
  const cartById = (id: string) => data.carts.find((c) => c.id === id)!;
  const planById = (id: string) => plans.find((p) => p.id === id)!;

  const prisma = {
    product: {
      findMany: ({
        where,
      }: {
        where: { sessionId: string; code: InFilter; isActive: boolean };
      }) =>
        Promise.resolve(
          data.products.filter(
            (p) =>
              p.sessionId === where.sessionId &&
              where.code.in.includes(p.code) &&
              p.isActive === where.isActive,
          ),
        ),
    },
    recommendationCartItem: {
      findMany: ({
        where,
      }: {
        where: {
          productId: InFilter;
          cartId?: string;
          cart?: { exhibitor: { sessionId: string } };
        };
      }) =>
        Promise.resolve(
          data.items
            .filter(
              (i) =>
                where.productId.in.includes(i.productId) &&
                (where.cartId === undefined || i.cartId === where.cartId) &&
                (where.cart === undefined ||
                  data.exhibitorSession[cartById(i.cartId).exhibitorId] ===
                    where.cart.exhibitor.sessionId),
            )
            .map((i) => ({
              ...i,
              cart: {
                salespersonId: cartById(i.cartId).salespersonId,
                exhibitorId: cartById(i.cartId).exhibitorId,
              },
            })),
        ),
      deleteMany: ({
        where,
      }: {
        where: { cartId: string; productId: InFilter };
      }) => {
        const before = data.items.length;
        data.items = data.items.filter(
          (i) =>
            !(
              i.cartId === where.cartId &&
              where.productId.in.includes(i.productId)
            ),
        );
        return Promise.resolve({ count: before - data.items.length });
      },
    },
    commercialActionPlanProduct: {
      findMany: ({
        where,
      }: {
        where: {
          productId: InFilter;
          plan: { exhibitor: { sessionId: string } };
        };
      }) =>
        Promise.resolve(
          planProducts
            .filter((line) => {
              const plan = planById(line.planId);
              return (
                where.productId.in.includes(line.productId) &&
                data.exhibitorSession[plan.exhibitorId] ===
                  where.plan.exhibitor.sessionId &&
                !plan.exported
              );
            })
            .map((line) => ({
              ...line,
              plan: {
                salespersonId: planById(line.planId).salespersonId,
                exhibitorId: planById(line.planId).exhibitorId,
              },
            })),
        ),
      deleteMany: ({ where }: { where: { id: InFilter } }) => {
        const kept = planProducts.filter(
          (line) =>
            !(where.id.in.includes(line.id) && !planById(line.planId).exported),
        );
        const count = planProducts.length - kept.length;
        planProducts.splice(0, planProducts.length, ...kept);
        return Promise.resolve({ count });
      },
    },
    recommendationCart: {
      findUnique: ({
        where,
      }: {
        where: {
          salespersonId_exhibitorId: {
            salespersonId: string;
            exhibitorId: string;
          };
        };
      }) =>
        Promise.resolve(
          data.carts.find(
            (c) =>
              c.salespersonId ===
                where.salespersonId_exhibitorId.salespersonId &&
              c.exhibitorId === where.salespersonId_exhibitorId.exhibitorId,
          ) ?? null,
        ),
      update: ({
        where,
        data: patch,
      }: {
        where: { id: string };
        data: { withdrawnProductsNotice: unknown };
      }) => {
        const cart = cartById(where.id);
        cart.withdrawnProductsNotice = patch.withdrawnProductsNotice;
        return Promise.resolve(cart);
      },
    },
    $transaction: <T>(fn: (tx: unknown) => Promise<T>) => fn(prisma),
  };
  return {
    prisma: prisma as unknown as PrismaClient,
    items: () => data.items,
    planProducts,
    carts: data.carts,
  };
}

const NOW = new Date('2026-10-17T05:00:00.000Z');

function product(overrides: Partial<FakeProduct> & { id: string }) {
  return {
    sessionId: 'gourmet-2026',
    code: overrides.id.toUpperCase(),
    isActive: true,
    nameFr: `Nom ${overrides.id}`,
    nameEn: `Name ${overrides.id}`,
    ...overrides,
  };
}

describe('removeRetiredProductsFromCarts (#50)', () => {
  it('retire du panier un produit retiré Klipso et enregistre le message', async () => {
    const fake = createFakePrisma({
      exhibitorSession: { 'expo-1': 'gourmet-2026' },
      products: [
        product({
          id: 'kakemono',
          code: 'KAKE_01',
          isActive: false,
          nameFr: 'Kakemono',
        }),
        product({ id: 'banner', code: 'WEB_01' }),
      ],
      carts: [
        {
          id: 'cart-1',
          salespersonId: 'sp-1',
          exhibitorId: 'expo-1',
          withdrawnProductsNotice: null,
        },
      ],
      items: [
        { cartId: 'cart-1', productId: 'kakemono', quantity: 3 },
        { cartId: 'cart-1', productId: 'banner', quantity: 1 },
      ],
    });

    const result = await removeRetiredProductsFromCarts(
      fake.prisma,
      'gourmet-2026',
      ['KAKE_01'],
      NOW,
    );

    expect(result).toEqual({
      cartLineCount: 1,
      cartCount: 1,
      briefLineCount: 0,
    });
    expect(fake.items()).toEqual([
      { cartId: 'cart-1', productId: 'banner', quantity: 1 },
    ]);
    expect(fake.carts[0].withdrawnProductsNotice).toEqual([
      {
        productId: 'kakemono',
        code: 'KAKE_01',
        nameFr: 'Kakemono',
        nameEn: 'Name kakemono',
        quantity: 3,
        removedFromCart: true,
        removedFromBriefCount: 0,
        removedAt: NOW.toISOString(),
      },
    ]);
  });

  it('ne touche pas un produit inactif absent de la liste Klipso, ni un produit masqué par un admin', async () => {
    const fake = createFakePrisma({
      exhibitorSession: { 'expo-1': 'gourmet-2026' },
      products: [
        // Inactif, mais pas listé comme retiré par Klipso ce matin.
        product({ id: 'inactive', code: 'OLD_01', isActive: false }),
        // Masqué par un admin : règle de #46 inchangée, il reste au panier.
        product({ id: 'hidden', code: 'HID_01', hiddenInBackOffice: true }),
        // Listé retiré mais réactivé (isActive = true) : on ne devine pas.
        product({ id: 'relisted', code: 'REL_01', isActive: true }),
      ],
      carts: [
        {
          id: 'cart-1',
          salespersonId: 'sp-1',
          exhibitorId: 'expo-1',
          withdrawnProductsNotice: null,
        },
      ],
      items: [
        { cartId: 'cart-1', productId: 'inactive', quantity: 1 },
        { cartId: 'cart-1', productId: 'hidden', quantity: 1 },
        { cartId: 'cart-1', productId: 'relisted', quantity: 1 },
      ],
    });

    const result = await removeRetiredProductsFromCarts(
      fake.prisma,
      'gourmet-2026',
      ['REL_01'],
      NOW,
    );

    expect(result.cartLineCount).toBe(0);
    expect(fake.items()).toHaveLength(3);
    expect(fake.carts[0].withdrawnProductsNotice).toBeNull();
  });

  it('ne touche pas les paniers d’un autre salon portant le même code', async () => {
    const fake = createFakePrisma({
      exhibitorSession: { 'expo-1': 'gourmet-2026', 'expo-2': 'intermat-2027' },
      products: [
        product({ id: 'g-kake', code: 'KAKE_01', isActive: false }),
        product({
          id: 'i-kake',
          code: 'KAKE_01',
          sessionId: 'intermat-2027',
          isActive: false,
        }),
      ],
      carts: [
        {
          id: 'cart-g',
          salespersonId: 'sp-1',
          exhibitorId: 'expo-1',
          withdrawnProductsNotice: null,
        },
        {
          id: 'cart-i',
          salespersonId: 'sp-1',
          exhibitorId: 'expo-2',
          withdrawnProductsNotice: null,
        },
      ],
      items: [
        { cartId: 'cart-g', productId: 'g-kake', quantity: 1 },
        { cartId: 'cart-i', productId: 'i-kake', quantity: 1 },
      ],
    });

    await removeRetiredProductsFromCarts(
      fake.prisma,
      'gourmet-2026',
      ['KAKE_01'],
      NOW,
    );

    expect(fake.items()).toEqual([
      { cartId: 'cart-i', productId: 'i-kake', quantity: 1 },
    ]);
    expect(fake.carts[1].withdrawnProductsNotice).toBeNull();
  });

  it('laisse un panier vide avec son message quand toutes les lignes sont retirées', async () => {
    const fake = createFakePrisma({
      exhibitorSession: { 'expo-1': 'gourmet-2026' },
      products: [product({ id: 'kakemono', code: 'KAKE_01', isActive: false })],
      carts: [
        {
          id: 'cart-1',
          salespersonId: 'sp-1',
          exhibitorId: 'expo-1',
          withdrawnProductsNotice: null,
        },
      ],
      items: [{ cartId: 'cart-1', productId: 'kakemono', quantity: 1 }],
    });

    await removeRetiredProductsFromCarts(
      fake.prisma,
      'gourmet-2026',
      ['KAKE_01'],
      NOW,
    );

    expect(fake.items()).toEqual([]);
    expect(
      parseWithdrawnProductsNotice(
        fake.carts[0].withdrawnProductsNotice as never,
      ),
    ).toHaveLength(1);
  });

  it('retire le produit d’un brief non envoyé, jamais d’un brief déjà devisé', async () => {
    const fake = createFakePrisma({
      exhibitorSession: { 'expo-1': 'gourmet-2026' },
      products: [product({ id: 'kakemono', code: 'KAKE_01', isActive: false })],
      carts: [
        {
          id: 'cart-1',
          salespersonId: 'sp-1',
          exhibitorId: 'expo-1',
          withdrawnProductsNotice: null,
        },
      ],
      items: [],
      plans: [
        {
          id: 'plan-draft',
          salespersonId: 'sp-1',
          exhibitorId: 'expo-1',
          exported: false,
        },
        {
          id: 'plan-sent',
          salespersonId: 'sp-1',
          exhibitorId: 'expo-1',
          exported: true,
        },
      ],
      planProducts: [
        { id: 'line-draft', planId: 'plan-draft', productId: 'kakemono' },
        { id: 'line-sent', planId: 'plan-sent', productId: 'kakemono' },
      ],
    });

    const result = await removeRetiredProductsFromCarts(
      fake.prisma,
      'gourmet-2026',
      ['KAKE_01'],
      NOW,
    );

    expect(result).toEqual({
      cartLineCount: 0,
      cartCount: 0,
      briefLineCount: 1,
    });
    expect(fake.planProducts.map((l) => l.id)).toEqual(['line-sent']);
    expect(fake.carts[0].withdrawnProductsNotice).toEqual([
      expect.objectContaining({
        productId: 'kakemono',
        quantity: 0,
        removedFromCart: false,
        removedFromBriefCount: 1,
      }),
    ]);
  });

  it('ne fait rien sans code retiré', async () => {
    const fake = createFakePrisma({
      exhibitorSession: {},
      products: [],
      carts: [],
      items: [],
    });
    await expect(
      removeRetiredProductsFromCarts(fake.prisma, 'gourmet-2026', [], NOW),
    ).resolves.toEqual({ cartLineCount: 0, cartCount: 0, briefLineCount: 0 });
  });
});

describe('mergeWithdrawnProductsNotice', () => {
  const entry = (
    overrides: Partial<WithdrawnProductNoticeEntry>,
  ): WithdrawnProductNoticeEntry => ({
    productId: 'p1',
    code: 'C1',
    nameFr: 'Kakemono',
    nameEn: 'Roll-up',
    quantity: 2,
    removedFromCart: true,
    removedFromBriefCount: 0,
    removedAt: '2026-10-16T05:00:00.000Z',
    ...overrides,
  });

  it('garde les retraits précédents non lus et ajoute ceux du jour', () => {
    const merged = mergeWithdrawnProductsNotice(
      [entry({})],
      [entry({ productId: 'p2', code: 'C2' })],
    );
    expect(merged.map((e) => e.productId)).toEqual(['p1', 'p2']);
  });

  it('fusionne un même produit retiré du panier puis d’un brief', () => {
    const [merged] = mergeWithdrawnProductsNotice(
      [entry({ removedFromBriefCount: 1 })],
      [
        entry({
          quantity: 0,
          removedFromCart: false,
          removedFromBriefCount: 1,
          removedAt: '2026-10-17T05:00:00.000Z',
        }),
      ],
    );
    expect(merged).toEqual(
      entry({
        quantity: 2,
        removedFromCart: true,
        removedFromBriefCount: 2,
        removedAt: '2026-10-17T05:00:00.000Z',
      }),
    );
  });
});

describe('parseWithdrawnProductsNotice', () => {
  const valid = {
    productId: 'p1',
    code: 'C1',
    nameFr: 'Kakemono',
    nameEn: 'Roll-up',
    quantity: 1,
    removedFromCart: true,
    removedFromBriefCount: 0,
    removedAt: '2026-10-17T05:00:00.000Z',
  };

  it.each([
    ['quantité décimale', { quantity: 1.5 }],
    ['quantité négative', { quantity: -1 }],
    ['quantité hors Int GraphQL', { quantity: 2 ** 31 }],
    ['quantité absente', { quantity: undefined }],
    ['briefs décimal', { removedFromBriefCount: 0.5 }],
    ['briefs hors Int GraphQL', { removedFromBriefCount: 2 ** 31 }],
    ['date illisible', { removedAt: 'pas une date' }],
  ])('saute une entrée invalide : %s', (_label, patch) => {
    expect(parseWithdrawnProductsNotice([{ ...valid, ...patch }])).toEqual([]);
  });

  it('garde une entrée aux bornes valides', () => {
    expect(
      parseWithdrawnProductsNotice([
        { ...valid, quantity: 2 ** 31 - 1, removedFromBriefCount: 0 },
      ]),
    ).toHaveLength(1);
  });

  it('ignore une colonne vide ou des entrées mal formées', () => {
    expect(parseWithdrawnProductsNotice(null)).toEqual([]);
    expect(parseWithdrawnProductsNotice({ not: 'a list' })).toEqual([]);
    expect(
      parseWithdrawnProductsNotice([
        { productId: 'p1' },
        'texte',
        {
          productId: 'p2',
          code: 'C2',
          nameFr: 'Kakemono',
          nameEn: 'Roll-up',
          quantity: 1,
          removedFromCart: true,
          removedFromBriefCount: 0,
          removedAt: '2026-10-17T05:00:00.000Z',
        },
      ]),
    ).toEqual([expect.objectContaining({ productId: 'p2' })]);
  });
});
