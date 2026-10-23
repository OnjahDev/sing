import { BadRequestException } from '@nestjs/common';
import { KlipsoBasketExportService } from './klipso-basket-export.service';

type CreatedExport = Record<string, unknown>;

const cartItem = {
  quantity: 2,
  product: {
    id: 'product-1',
    klipsoProduitId: 'guid-1',
    code: 'PUBWEB_030',
    nameFr: 'Bannière web',
    nameEn: 'Web banner',
    basePrice: { toString: () => '1200' },
    currency: 'EUR',
  },
};

function createHarness(options: {
  postJson: jest.Mock;
  matchingRealExport?: unknown;
  /** Dernier devis réel (cible d'une mise à jour). */
  lastRealExport?: { lines: unknown[] } & Record<string, unknown>;
  cartItems?: unknown[];
  /** Jeton Gaia de la session. `null` = salon dont le compte n'a pas été saisi. */
  basicToken?: string | null;
}) {
  const created: CreatedExport[] = [];

  const prisma = {
    exhibitor: {
      findFirst: () =>
        Promise.resolve({
          id: 'expo-1',
          calypsoDossierId: 'dossier-1',
          klipsoSocieteId: 'societe-1',
          klipsoIndividuId: 'individu-1',
        }),
    },
    recommendationCart: {
      findUnique: () =>
        Promise.resolve({
          id: 'cart-1',
          items: options.cartItems ?? [cartItem],
        }),
    },
    klipsoBasketExport: {
      create: ({ data }: { data: CreatedExport }) => {
        created.push(data);
        return Promise.resolve({ id: 'export-1', ...data });
      },
      updateMany: () => Promise.resolve({ count: 0 }),
    },
    salesperson: {
      findUnique: () => Promise.resolve({ name: 'Commercial' }),
    },
    expoSession: {
      findUnique: () => Promise.resolve({ calypsoDossierBaseUrl: null }),
    },
  };

  const sessionService = {
    resolveContext: () =>
      Promise.resolve({
        instance: 'cmxptest',
        eventId: 'event-1',
        baseDomain: 'svc.calypso-event.net',
        basicToken:
          options.basicToken === undefined ? 'dG9rZW4=' : options.basicToken,
        devFact: 'EUR',
      }),
  };

  const exportState = {
    computeContentHashForCart: () => 'hash-1',
    getLastRealExport: () => Promise.resolve(options.lastRealExport ?? null),
    findRealExportByContentHash: jest.fn(() =>
      Promise.resolve(options.matchingRealExport ?? null),
    ),
    parseLines: (raw: unknown): unknown[] => (Array.isArray(raw) ? raw : []),
  };

  const quantityGuard = { assertQuantitiesAllowed: jest.fn() };

  // Verrou passant : ce qui est vérifié ici, c'est que l'export s'exécute bien à
  // l'intérieur. Sa mécanique propre est testée dans `klipso-export-lock.service.spec`.
  const exportLock = {
    runExclusively: jest.fn((_params: unknown, fn: () => Promise<unknown>) =>
      fn(),
    ),
  };

  const service = new KlipsoBasketExportService(
    prisma as never,
    sessionService as never,
    { postJson: options.postJson } as never,
    exportState as never,
    quantityGuard as never,
    exportLock as never,
  );

  return { service, created, quantityGuard, exportLock, exportState };
}

const exportParams = {
  sessionId: 'session-1',
  exhibitorId: 'expo-1',
  salespersonId: 'sp-1',
};

describe('KlipsoBasketExportService.exportCart', () => {
  const savedEnv = { ...process.env };

  beforeEach(() => {
    process.env.KLIPSO_TRACE_DRY_RUN = 'false';
    process.env.KLIPSO_SAVE_PANIER = 'true';
    // Ce qui fait sortir du dry-run, c'est le `basicToken` du contexte de session
    // monté par `createHarness`. Aucune variable d'environnement ne le peut.
  });

  afterEach(() => {
    process.env = { ...savedEnv };
  });

  it('conserve l’identifiant du panier Gaia quand le passage en devis échoue', async () => {
    // Basket/Valorize a réussi : le panier existe côté Klipso. Sans son identifiant, il
    // devient introuvable depuis le VAS et un nouvel export en créerait un second.
    const postJson = jest
      .fn()
      .mockResolvedValueOnce([{ Id: 'panier-1', NoPanier: 'DEV-42' }])
      .mockRejectedValueOnce(new Error('Gaia Entity/Save 500'));
    const { service, created } = createHarness({ postJson });

    await expect(service.exportCart(exportParams)).rejects.toThrow(
      /DEV-42.*créé côté Klipso/s,
    );

    expect(created).toHaveLength(1);
    expect(created[0]).toMatchObject({
      status: 'FAILED',
      gaiaPanierId: 'panier-1',
      noPanier: 'DEV-42',
      etat: 'EnCours',
    });
  });

  it('n’enregistre aucun identifiant si Basket/Valorize lui-même échoue', async () => {
    const postJson = jest.fn().mockRejectedValueOnce(new Error('Gaia KO'));
    const { service, created } = createHarness({ postJson });

    await expect(service.exportCart(exportParams)).rejects.toBeInstanceOf(
      BadRequestException,
    );
    expect(created[0]).toMatchObject({
      status: 'FAILED',
      gaiaPanierId: null,
      noPanier: null,
      etat: null,
    });
  });

  it('court-circuite uniquement sur un devis réel de même contenu', async () => {
    const postJson = jest.fn();
    const { service } = createHarness({
      postJson,
      matchingRealExport: {
        id: 'export-0',
        gaiaPanierId: 'panier-0',
        noPanier: 'DEV-1',
        etat: 'Devis',
        simulated: false,
        exportedAt: new Date('2026-09-14'),
        totalAmount: null,
        currency: 'EUR',
        sessionId: 'session-1',
        salespersonId: 'sp-1',
        idDossierExp: 'dossier-1',
        commercialActionPlanId: null,
        lines: [],
      },
    });

    const result = await service.exportCart(exportParams);

    expect(result.skipped).toBe(true);
    expect(postJson).not.toHaveBeenCalled();
  });

  it('met à jour le devis après le retrait d’un produit retiré Klipso (#50)', async () => {
    // Le nettoyage du matin a retiré la ligne `retired` du panier : le devis déjà
    // envoyé la contient encore. En mise à jour, seule sa suppression part chez Gaia.
    const postJson = jest.fn().mockResolvedValue([]);
    const { service } = createHarness({
      postJson,
      lastRealExport: {
        id: 'export-0',
        gaiaPanierId: 'panier-0',
        noPanier: 'DEV-1',
        etat: 'Devis',
        simulated: false,
        lines: [
          {
            productId: 'product-1',
            code: 'PUBWEB_030',
            gaiaLigneId: 'ligne-1',
            quantity: 2,
          },
          {
            productId: 'retired',
            code: 'KAKE_01',
            gaiaLigneId: 'ligne-2',
            quantity: 1,
          },
        ],
      },
    });

    const result = await service.exportCart({
      ...exportParams,
      exportStrategy: 'update',
    });

    expect(result.skipped).toBe(false);
    expect(postJson).toHaveBeenCalledTimes(1);
    const [, controller, action, body] = postJson.mock.calls[0] as [
      unknown,
      string,
      string,
      unknown,
    ];
    expect(`${controller}/${action}`).toBe('Entity/Save');
    const sent = JSON.stringify(body);
    expect(sent).toContain('ligne-2');
    expect(sent).not.toContain('ligne-1');
  });

  it('place tout l’export derrière le verrou du salon, dédoublonnage compris', async () => {
    // Le dédoublonnage par contentHash est une lecture qui décide : laissé hors du
    // verrou, deux clics simultanés concluent tous les deux « aucun devis pour ce
    // panier » et créent deux devis chez Klipso. Ce test le pinne au bon endroit en
    // neutralisant le verrou : plus rien ne doit se produire, pas même la lecture.
    const postJson = jest.fn();
    const { service, created, exportLock, exportState } = createHarness({
      postJson,
    });
    exportLock.runExclusively.mockImplementationOnce(() =>
      Promise.resolve('verrou non relayé'),
    );

    await expect(service.exportCart(exportParams)).resolves.toBe(
      'verrou non relayé',
    );

    expect(exportState.findRealExportByContentHash).not.toHaveBeenCalled();
    expect(postJson).not.toHaveBeenCalled();
    expect(created).toHaveLength(0);
    expect(exportLock.runExclusively).toHaveBeenCalledWith(
      { sessionId: 'session-1', holder: 'panier exposant expo-1' },
      expect.any(Function),
    );
  });

  it('contrôle les quantités avant tout appel Gaia', async () => {
    const postJson = jest.fn();
    const { service, quantityGuard } = createHarness({ postJson });
    quantityGuard.assertQuantitiesAllowed.mockRejectedValueOnce(
      new BadRequestException('Stock insuffisant'),
    );

    await expect(service.exportCart(exportParams)).rejects.toThrow(
      'Stock insuffisant',
    );
    expect(postJson).not.toHaveBeenCalled();
  });

  /**
   * Régression mesurée sur `cmxpsilmotest` le 17/09/2026.
   *
   * `Basket/Valorize` est asymétrique : la requête porte les lignes sous `Lignes`, la
   * réponse les rend sous `SetPanierLignePanier`. Le code lisait `Lignes` en retour,
   * donc toujours `undefined`, et se repliait sur les identifiants qu'il avait
   * lui-même générés.
   *
   * En écriture réelle, Gaia ignore ces identifiants et assigne les siens. On
   * mémorisait donc des lignes qui n'existent pas chez lui, et la stratégie
   * « mettre à jour » échouait en `EntityNotExist`. La simulation ne le montrait pas :
   * elle renvoie les identifiants envoyés.
   */
  it('mémorise les identifiants de ligne assignés par Gaia, pas ceux qu’on a envoyés', async () => {
    const postJson = jest.fn().mockResolvedValueOnce([
      {
        Id: 'panier-gaia',
        NoPanier: 'B12VEUO',
        SetPanierLignePanier: [
          { Id: 'ligne-assignee-par-gaia', IdProduit: 'guid-1' },
        ],
      },
    ]);
    const { service, created } = createHarness({ postJson });

    await service.exportCart(exportParams);

    const lines = created[0].lines as Array<{ gaiaLigneId: string }>;
    expect(lines).toHaveLength(1);
    expect(lines[0].gaiaLigneId).toBe('ligne-assignee-par-gaia');
  });

  it('se replie sur l’identifiant envoyé quand Gaia n’en rend aucun', async () => {
    const postJson = jest
      .fn()
      .mockResolvedValueOnce([{ Id: 'panier-gaia', NoPanier: 'B12VEUO' }]);
    const { service, created } = createHarness({ postJson });

    await service.exportCart(exportParams);

    const lines = created[0].lines as Array<{ gaiaLigneId: string }>;
    expect(lines[0].gaiaLigneId).toEqual(expect.any(String));
  });
});

describe('KlipsoBasketExportService — salon sans compte Gaia', () => {
  const savedEnv = { ...process.env };

  beforeEach(() => {
    process.env.KLIPSO_TRACE_DRY_RUN = 'false';
    process.env.KLIPSO_SAVE_PANIER = 'true';
  });

  afterEach(() => {
    process.env = { ...savedEnv };
  });

  it('refuse l’export en nommant l’instance et le geste à faire', async () => {
    // Régression : ce cas basculait silencieusement en dry-run, donc le commercial
    // voyait un toast vert et une bannière de devis alors que rien n'était parti.
    const postJson = jest.fn();
    const { service } = createHarness({ postJson, basicToken: null });

    await expect(service.exportCart(exportParams)).rejects.toBeInstanceOf(
      BadRequestException,
    );
    await expect(service.exportCart(exportParams)).rejects.toThrow(
      /cmxptest.*administrateur/s,
    );
  });

  it('n’enregistre aucun devis et n’appelle pas Gaia', async () => {
    const postJson = jest.fn();
    const { service, created } = createHarness({ postJson, basicToken: null });

    await expect(service.exportCart(exportParams)).rejects.toThrow();

    expect(created).toHaveLength(0);
    expect(postJson).not.toHaveBeenCalled();
  });

  it('ne contrôle pas le stock d’un export qui ne partira pas', async () => {
    const postJson = jest.fn();
    const { service, quantityGuard } = createHarness({
      postJson,
      basicToken: null,
    });

    await expect(service.exportCart(exportParams)).rejects.toThrow();

    expect(quantityGuard.assertQuantitiesAllowed).not.toHaveBeenCalled();
  });

  it('laisse passer le coupe-circuit d’administration, qui est délibéré', async () => {
    // KLIPSO_TRACE_DRY_RUN=true veut précisément dire « journalise sans credential ».
    process.env.KLIPSO_TRACE_DRY_RUN = 'true';
    const postJson = jest.fn();
    const { service, created } = createHarness({ postJson, basicToken: null });

    const result = await service.exportCart(exportParams);

    expect(result.message).toContain('KLIPSO_TRACE_DRY_RUN=true');
    expect(created).toHaveLength(1);
    expect(postJson).not.toHaveBeenCalled();
  });
});
