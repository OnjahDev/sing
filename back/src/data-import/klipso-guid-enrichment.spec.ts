import {
  enrichSessionKlipsoContext,
  eventCodeFromAnalytique,
  fetchSessionKlipsoContextFromDatalake,
} from '../data-import/klipso-guid-enrichment';
import type { DatalakeQueryRunner } from '../datalake-sql/create-datalake-query-runner';

describe('klipso-guid-enrichment helpers', () => {
  it('mappe ASILMO26 vers SILMO26', () => {
    expect(eventCodeFromAnalytique('ASILMO26')).toBe('SILMO26');
  });

  it('fetchSessionKlipsoContextFromDatalake retourne instance + GUID', async () => {
    const runQuery = jest.fn().mockResolvedValue([
      {
        gaiaEventId: '462c91f2-844b-f011-a8d8-005056ace99d',
        klipsoInstance: 'cmxpsilmo',
      },
    ]);
    const datalake: DatalakeQueryRunner = {
      runQuery,
      close: jest.fn(),
    };

    const context = await fetchSessionKlipsoContextFromDatalake(
      datalake,
      'ASILMO26',
    );

    expect(context).toEqual({
      gaiaEventId: '462c91f2-844b-f011-a8d8-005056ace99d',
      klipsoInstance: 'cmxpsilmo',
      devisesFact: null,
    });
    expect(runQuery).toHaveBeenCalledWith(
      expect.stringContaining('x_sites_bo_V4'),
      expect.any(Function),
    );
  });

  it('fetchSessionKlipsoContextFromDatalake retourne null si absent du lake', async () => {
    const datalake: DatalakeQueryRunner = {
      runQuery: jest.fn().mockResolvedValue([]),
      close: jest.fn(),
    };

    await expect(
      fetchSessionKlipsoContextFromDatalake(datalake, 'AUNKNOWN26'),
    ).resolves.toBeNull();
  });
});

describe('devise de facturation remontée du datalake', () => {
  it('remonte DevisesFact quand l’évènement en déclare une (Vinexpo Americas)', async () => {
    const datalake: DatalakeQueryRunner = {
      runQuery: jest.fn().mockResolvedValue([
        {
          gaiaEventId: 'evt-vinexpo',
          klipsoInstance: 'cmxpwine',
          devisesFact: 'USD',
        },
      ]),
      close: jest.fn(),
    };

    const context = await fetchSessionKlipsoContextFromDatalake(
      datalake,
      'AVINEXPOAM26',
    );

    expect(context?.devisesFact).toBe('USD');
  });

  it('traite un DevisesFact vide comme absent (repli EUR à la lecture)', async () => {
    const datalake: DatalakeQueryRunner = {
      runQuery: jest.fn().mockResolvedValue([
        {
          gaiaEventId: 'evt-1',
          klipsoInstance: 'cmxpsilmo',
          devisesFact: '   ',
        },
      ]),
      close: jest.fn(),
    };

    const context = await fetchSessionKlipsoContextFromDatalake(
      datalake,
      'ASILMO26',
    );

    expect(context?.devisesFact).toBeNull();
  });
});

describe('enrichSessionKlipsoContext — instance et jeton vont ensemble', () => {
  type SessionUpdate = { data: Record<string, unknown> };

  const lake = (): DatalakeQueryRunner => ({
    runQuery: jest.fn().mockResolvedValue([
      {
        gaiaEventId: 'evt-prod',
        klipsoInstance: 'cmxpsilmo',
        devisesFact: 'EUR',
      },
    ]),
    close: jest.fn(),
  });

  const prismaWith = (session: Record<string, unknown>) => {
    const update = jest.fn((_args: SessionUpdate) => Promise.resolve({}));
    const prisma = {
      expoSession: {
        findUnique: jest.fn().mockResolvedValue(session),
        update,
      },
    } as unknown as Parameters<typeof enrichSessionKlipsoContext>[0];
    return { prisma, update };
  };

  const writtenData = (
    update: ReturnType<typeof prismaWith>['update'],
  ): Record<string, unknown> | undefined => update.mock.calls[0]?.[0]?.data;

  it('remplit l’instance vide d’une session sans jeton', async () => {
    const { prisma, update } = prismaWith({
      id: 'silmo-paris-2026',
      codeAnalytique: 'ASILMO26',
      klipsoInstance: null,
      gaiaEventId: null,
      klipsoDevise: null,
      klipsoBasicToken: null,
    });

    await expect(
      enrichSessionKlipsoContext(prisma, lake(), 'silmo-paris-2026'),
    ).resolves.toBe(true);
    expect(writtenData(update)).toMatchObject({ klipsoInstance: 'cmxpsilmo' });
  });

  /**
   * Le datalake ne connaît que les instances de production, et un jeton Gaia est
   * délivré pour une instance précise. Compléter l'instance d'une session qui porte
   * déjà un jeton dirigerait ce jeton vers une instance pour laquelle il n'a pas été
   * émis, en pratique vers la production.
   */
  it('n’écrit jamais l’instance sur une session qui porte déjà un jeton', async () => {
    const { prisma, update } = prismaWith({
      id: 'silmo-paris-2026',
      codeAnalytique: 'ASILMO26',
      klipsoInstance: null,
      gaiaEventId: null,
      klipsoDevise: null,
      klipsoBasicToken: 'am9objpzZWNyZXQ=',
    });

    await enrichSessionKlipsoContext(prisma, lake(), 'silmo-paris-2026');

    expect(writtenData(update)).not.toHaveProperty('klipsoInstance');
    // Le GUID évènement et la devise restent enrichis : ils ne portent aucun secret
    // et ne décident pas de l'instance appelée.
    expect(writtenData(update)).toMatchObject({ gaiaEventId: 'evt-prod' });
  });

  it('n’écrase pas une instance de test saisie à la main', async () => {
    const { prisma, update } = prismaWith({
      id: 'silmo-paris-2026',
      codeAnalytique: 'ASILMO26',
      klipsoInstance: 'cmxpsilmotest',
      gaiaEventId: 'evt-prod',
      klipsoDevise: 'EUR',
      klipsoBasicToken: null,
    });

    await expect(
      enrichSessionKlipsoContext(prisma, lake(), 'silmo-paris-2026'),
    ).resolves.toBe(false);
    expect(update).not.toHaveBeenCalled();
  });
});
