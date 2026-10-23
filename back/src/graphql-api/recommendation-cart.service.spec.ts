import { Prisma } from '@prisma/client';
import { RecommendationCartService } from './recommendation-cart.service';
import type { KlipsoQuantityGuardService } from '../klipso/klipso-quantity-guard.service';
import type { PrismaService } from '../prisma/prisma.service';

describe('RecommendationCartService', () => {
  const cartRow = {
    id: 'cart-1',
    salespersonId: 'sp-1',
    exhibitorId: 'ex-1',
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  /** Garde-fou Klipso neutre : les tests de panier ne portent pas sur les quantités. */
  function createQuantityGuard(
    assertQuantitiesAllowed = jest.fn().mockResolvedValue(undefined),
  ) {
    return {
      guard: {
        assertQuantitiesAllowed,
      } as unknown as KlipsoQuantityGuardService,
      assertQuantitiesAllowed,
    };
  }

  function createService(mocks: {
    findUnique: jest.Mock;
    create: jest.Mock;
    findUniqueOrThrow?: jest.Mock;
  }) {
    const prisma = {
      recommendationCart: {
        findUnique: mocks.findUnique,
        create: mocks.create,
        findUniqueOrThrow:
          mocks.findUniqueOrThrow ??
          jest.fn().mockResolvedValue({ ...cartRow, items: [] }),
      },
    } as unknown as PrismaService;

    return new RecommendationCartService(prisma, createQuantityGuard().guard);
  }

  it('getOrCreate retourne le panier existant sans create', async () => {
    const findUnique = jest.fn().mockResolvedValue(cartRow);
    const create = jest.fn();
    const svc = createService({ findUnique, create });

    await svc.getOrCreate('session-1', 'sp-1', 'ex-1');

    expect(findUnique).toHaveBeenCalledTimes(1);
    expect(create).not.toHaveBeenCalled();
  });

  it('getOrCreate récupère le panier après P2002 concurrent', async () => {
    const findUnique = jest
      .fn()
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(cartRow);
    const create = jest.fn().mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError('Unique', {
        code: 'P2002',
        clientVersion: 'test',
      }),
    );
    const svc = createService({ findUnique, create });

    await svc.getOrCreate('session-1', 'sp-1', 'ex-1');

    expect(create).toHaveBeenCalledTimes(1);
    expect(findUnique).toHaveBeenCalledTimes(2);
  });

  it('setItems assure le panier hors transaction avant deleteMany', async () => {
    const findUnique = jest.fn().mockResolvedValue(cartRow);
    const create = jest.fn();
    const deleteMany = jest.fn().mockResolvedValue({ count: 0 });
    const findUniqueOrThrow = jest
      .fn()
      .mockResolvedValue({ ...cartRow, items: [] });

    const transaction = jest.fn(
      async (fn: (tx: unknown) => Promise<unknown>) => {
        const tx = {
          recommendationCartItem: { deleteMany },
          recommendationCart: { findUniqueOrThrow },
        };
        return fn(tx);
      },
    );

    const prisma = {
      product: { findMany: jest.fn().mockResolvedValue([]) },
      recommendationCart: {
        findUnique,
        create,
        findUniqueOrThrow,
      },
      $transaction: transaction,
    } as unknown as PrismaService;

    const svc = new RecommendationCartService(
      prisma,
      createQuantityGuard().guard,
    );
    await svc.setItems('session-1', 'sp-1', 'ex-1', []);

    expect(findUnique).toHaveBeenCalled();
    expect(create).not.toHaveBeenCalled();
    expect(transaction).toHaveBeenCalledTimes(1);
    expect(deleteMany).toHaveBeenCalledWith({ where: { cartId: 'cart-1' } });
  });
});

describe('RecommendationCartService — contrôle des quantités Klipso', () => {
  const cartRow = {
    id: 'cart-1',
    salespersonId: 'sp-1',
    exhibitorId: 'ex-1',
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  /**
   * Panier dont l'état enregistré est `existingItems`, prêt à recevoir `setItems`.
   * Renvoie le mock du garde-fou pour inspecter les lignes réellement contrôlées.
   */
  function createServiceWithCart(
    existingItems: Array<{ productId: string; quantity: number }>,
    products: Array<{ id: string; code: string; nameFr: string }>,
  ) {
    const assertQuantitiesAllowed = jest.fn().mockResolvedValue(undefined);
    const findUniqueOrThrow = jest
      .fn()
      .mockResolvedValue({ ...cartRow, items: [] });
    const prisma = {
      product: {
        findMany: jest
          .fn()
          .mockResolvedValue(
            products.map((p) => ({ ...p, klipsoProduitId: `guid-${p.id}` })),
          ),
      },
      recommendationCart: {
        findUnique: jest
          .fn()
          .mockResolvedValue({ ...cartRow, items: existingItems }),
        create: jest.fn(),
        findUniqueOrThrow,
      },
      $transaction: jest.fn(async (fn: (tx: unknown) => Promise<unknown>) =>
        fn({
          recommendationCartItem: {
            deleteMany: jest.fn().mockResolvedValue({ count: 0 }),
            createMany: jest.fn().mockResolvedValue({ count: 0 }),
          },
          recommendationCart: { findUniqueOrThrow },
        }),
      ),
    } as unknown as PrismaService;

    const svc = new RecommendationCartService(prisma, {
      assertQuantitiesAllowed,
    } as unknown as KlipsoQuantityGuardService);
    return { svc, assertQuantitiesAllowed };
  }

  const productA = { id: 'p1', code: 'A', nameFr: 'Produit A' };
  const productB = { id: 'p2', code: 'B', nameFr: 'Produit B' };

  it('contrôle un produit ajouté au panier', async () => {
    const { svc, assertQuantitiesAllowed } = createServiceWithCart(
      [],
      [productA],
    );

    await svc.setItems('session-1', 'sp-1', 'ex-1', [
      { productId: 'p1', quantity: 2 },
    ]);

    expect(assertQuantitiesAllowed).toHaveBeenCalledWith(
      [expect.objectContaining({ code: 'A', quantity: 2 })],
      'cart',
      {
        sessionId: 'session-1',
        exhibitorId: 'ex-1',
        salespersonId: 'sp-1',
      },
    );
  });

  it('contrôle une quantité augmentée', async () => {
    const { svc, assertQuantitiesAllowed } = createServiceWithCart(
      [{ productId: 'p1', quantity: 2 }],
      [productA],
    );

    await svc.setItems('session-1', 'sp-1', 'ex-1', [
      { productId: 'p1', quantity: 5 },
    ]);

    expect(assertQuantitiesAllowed).toHaveBeenCalledWith(
      [expect.objectContaining({ code: 'A', quantity: 5 })],
      'cart',
      {
        sessionId: 'session-1',
        exhibitorId: 'ex-1',
        salespersonId: 'sp-1',
      },
    );
  });

  it('ne recontrôle pas une ligne inchangée', async () => {
    // Sans quoi un produit passé en rupture gèlerait le panier entier : impossible
    // d'y toucher, y compris pour en retirer le produit fautif.
    const { svc, assertQuantitiesAllowed } = createServiceWithCart(
      [
        { productId: 'p1', quantity: 3 },
        { productId: 'p2', quantity: 1 },
      ],
      [productA, productB],
    );

    await svc.setItems('session-1', 'sp-1', 'ex-1', [
      { productId: 'p1', quantity: 3 },
      { productId: 'p2', quantity: 1 },
    ]);

    expect(assertQuantitiesAllowed).toHaveBeenCalledWith([], 'cart', {
      sessionId: 'session-1',
      exhibitorId: 'ex-1',
      salespersonId: 'sp-1',
    });
  });

  it('laisse baisser une quantité sans contrôle', async () => {
    const { svc, assertQuantitiesAllowed } = createServiceWithCart(
      [{ productId: 'p1', quantity: 8 }],
      [productA],
    );

    await svc.setItems('session-1', 'sp-1', 'ex-1', [
      { productId: 'p1', quantity: 2 },
    ]);

    expect(assertQuantitiesAllowed).toHaveBeenCalledWith([], 'cart', {
      sessionId: 'session-1',
      exhibitorId: 'ex-1',
      salespersonId: 'sp-1',
    });
  });

  it('laisse retirer un produit même si un autre est en rupture', async () => {
    const { svc, assertQuantitiesAllowed } = createServiceWithCart(
      [
        { productId: 'p1', quantity: 1 },
        { productId: 'p2', quantity: 1 },
      ],
      [productA],
    );

    await svc.setItems('session-1', 'sp-1', 'ex-1', [
      { productId: 'p1', quantity: 1 },
    ]);

    expect(assertQuantitiesAllowed).toHaveBeenCalledWith([], 'cart', {
      sessionId: 'session-1',
      exhibitorId: 'ex-1',
      salespersonId: 'sp-1',
    });
  });
});

describe('RecommendationCartService — produit retiré déjà au panier (#46)', () => {
  const cartRow = {
    id: 'cart-1',
    salespersonId: 'sp-1',
    exhibitorId: 'ex-1',
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  /**
   * `offered` = products still offered (active, visible); `inSession` = every product
   * of the session, offered or not (a withdrawn product stays in the database).
   */
  function createService(
    existingItems: Array<{ productId: string; quantity: number }>,
    offered: string[],
    inSession: string[],
  ) {
    const findMany = jest.fn((arg: { where: { isActive?: boolean } }) =>
      Promise.resolve(
        (arg.where.isActive === true ? offered : inSession).map((id) => ({
          id,
          code: id.toUpperCase(),
          nameFr: id,
          klipsoProduitId: `guid-${id}`,
        })),
      ),
    );
    const createMany = jest.fn().mockResolvedValue({ count: 0 });
    const findUniqueOrThrow = jest
      .fn()
      .mockResolvedValue({ ...cartRow, items: [] });
    const prisma = {
      product: { findMany },
      recommendationCart: {
        findUnique: jest
          .fn()
          .mockResolvedValue({ ...cartRow, items: existingItems }),
        create: jest.fn(),
        findUniqueOrThrow,
      },
      $transaction: jest.fn(async (fn: (tx: unknown) => Promise<unknown>) =>
        fn({
          recommendationCartItem: {
            deleteMany: jest.fn().mockResolvedValue({ count: 0 }),
            createMany,
          },
          recommendationCart: { findUniqueOrThrow },
        }),
      ),
    } as unknown as PrismaService;
    const svc = new RecommendationCartService(prisma, {
      assertQuantitiesAllowed: jest.fn().mockResolvedValue(undefined),
    } as unknown as KlipsoQuantityGuardService);
    return { svc, createMany };
  }

  it('garde un produit retiré déjà au panier', async () => {
    const { svc, createMany } = createService(
      [
        { productId: 'p1', quantity: 1 },
        { productId: 'retired', quantity: 2 },
      ],
      ['p1'],
      ['retired'],
    );

    await svc.setItems('session-1', 'sp-1', 'ex-1', [
      { productId: 'p1', quantity: 3 },
      { productId: 'retired', quantity: 2 },
    ]);

    expect(createMany).toHaveBeenCalledWith({
      data: [
        { cartId: 'cart-1', productId: 'p1', quantity: 3 },
        { cartId: 'cart-1', productId: 'retired', quantity: 2 },
      ],
    });
  });

  it('refuse d’ajouter un produit retiré absent du panier', async () => {
    const { svc } = createService([], [], ['retired']);

    await expect(
      svc.setItems('session-1', 'sp-1', 'ex-1', [
        { productId: 'retired', quantity: 1 },
      ]),
    ).rejects.toThrow('Produit(s) introuvable(s) : retired');
  });

  it('refuse d’augmenter la quantité d’un produit retiré', async () => {
    const { svc } = createService(
      [{ productId: 'retired', quantity: 1 }],
      [],
      ['retired'],
    );

    await expect(
      svc.setItems('session-1', 'sp-1', 'ex-1', [
        { productId: 'retired', quantity: 2 },
      ]),
    ).rejects.toThrow('Produit(s) introuvable(s) : retired');
  });

  it('refuse un produit d’une autre session même s’il est au panier', async () => {
    const { svc } = createService(
      [{ productId: 'other-session', quantity: 1 }],
      [],
      [],
    );

    await expect(
      svc.setItems('session-1', 'sp-1', 'ex-1', [
        { productId: 'other-session', quantity: 1 },
      ]),
    ).rejects.toThrow('Produit(s) introuvable(s) : other-session');
  });
});

describe('RecommendationCartService — message des produits retirés Klipso (#50)', () => {
  it('efface le message du panier du commercial sans toucher aux lignes', async () => {
    const updateMany = jest.fn().mockResolvedValue({ count: 1 });
    const cart = {
      id: 'cart-1',
      salespersonId: 'sp-1',
      exhibitorId: 'ex-1',
      withdrawnProductsNotice: null,
      items: [],
    };
    const prisma = {
      recommendationCart: {
        updateMany,
        findUnique: jest.fn().mockResolvedValue({ id: 'cart-1' }),
        findUniqueOrThrow: jest.fn().mockResolvedValue(cart),
      },
      recommendationCartItem: { deleteMany: jest.fn() },
    };
    const svc = new RecommendationCartService(
      prisma as unknown as PrismaService,
      {
        assertQuantitiesAllowed: jest.fn(),
      } as unknown as KlipsoQuantityGuardService,
    );

    await expect(
      svc.dismissWithdrawnProducts('session-1', 'sp-1', 'ex-1'),
    ).resolves.toBe(cart);

    expect(updateMany).toHaveBeenCalledWith({
      where: { salespersonId: 'sp-1', exhibitorId: 'ex-1' },
      data: { withdrawnProductsNotice: Prisma.DbNull },
    });
    expect(prisma.recommendationCartItem.deleteMany).not.toHaveBeenCalled();
  });
});
