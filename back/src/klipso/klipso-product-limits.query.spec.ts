import type sql from 'mssql';
import type { DatalakeQueryRunner } from '../datalake-sql/create-datalake-query-runner';
import {
  buildKlipsoProductLimitsQuery,
  fetchKlipsoProductLimits,
  toKlipsoAvailableQuantity,
  toKlipsoMaxQuantity,
  toKlipsoQuantity,
} from './klipso-product-limits.query';

/** Requête mssql minimale : ne capture que les paramètres liés. */
function fakeRequest(captured: Record<string, unknown>): sql.Request {
  const request = {
    input(name: string, value: unknown): sql.Request {
      captured[name] = value;
      return request;
    },
  } as unknown as sql.Request;
  return request;
}

/**
 * Runner datalake simulé : rejoue `rows` et laisse le test inspecter les paramètres liés.
 * Le cast est nécessaire car `runQuery` est générique sur la forme des lignes.
 */
function fakeRunner(
  captured: Record<string, unknown>,
  rows: unknown[] | (() => unknown[]),
): { runner: Pick<DatalakeQueryRunner, 'runQuery'>; runQuery: jest.Mock } {
  const runQuery = jest.fn(
    (_query: string, setup?: (req: sql.Request) => void) => {
      setup?.(fakeRequest(captured));
      return Promise.resolve(typeof rows === 'function' ? rows() : rows);
    },
  );
  return {
    runner: { runQuery } as unknown as Pick<DatalakeQueryRunner, 'runQuery'>,
    runQuery,
  };
}

describe('buildKlipsoProductLimitsQuery', () => {
  it('joint le stock en LEFT JOIN (un produit sans IdStock n’est pas en rupture)', () => {
    const query = buildKlipsoProductLimitsQuery(2);

    expect(query).toContain('LEFT JOIN klipso.stock s ON s.Id = p.IdStock');
    expect(query).toContain('s.QteDisponible AS qteDisponible');
    expect(query).toContain('p.QteMaxi AS qteMaxi');
    expect(query).toContain('s.GestionDepassement AS gestionDepassement');
  });

  it('n’interpole que des noms de paramètres, jamais de valeurs', () => {
    expect(buildKlipsoProductLimitsQuery(3)).toContain(
      'WHERE p.Id IN (@id0, @id1, @id2)',
    );
  });
});

describe('toKlipsoQuantity', () => {
  it('arrondit à l’entier inférieur pour ne pas relâcher la borne', () => {
    expect(toKlipsoQuantity(2.9)).toBe(2);
    expect(toKlipsoQuantity('10.5')).toBe(10);
  });

  it('renvoie null pour une valeur absente ou illisible', () => {
    expect(toKlipsoQuantity(null)).toBeNull();
    expect(toKlipsoQuantity('abc')).toBeNull();
  });
});

describe('toKlipsoMaxQuantity', () => {
  it('traite un QteMaxi à zéro comme « pas de limite »', () => {
    // Valeur par défaut côté Klipso : 620 produits du lake sont à 0 et ont malgré tout
    // été commandés des milliers de fois. Les bloquer serait un faux positif massif.
    expect(toKlipsoMaxQuantity(0)).toBeNull();
    expect(toKlipsoMaxQuantity('0')).toBeNull();
    expect(toKlipsoMaxQuantity(0.4)).toBeNull();
  });

  it('conserve un plafond positif', () => {
    expect(toKlipsoMaxQuantity(10)).toBe(10);
    expect(toKlipsoMaxQuantity('2.9')).toBe(2);
  });

  it('renvoie null quand le produit ne déclare pas de plafond', () => {
    expect(toKlipsoMaxQuantity(null)).toBeNull();
  });
});

describe('toKlipsoAvailableQuantity', () => {
  it('oppose le stock quand le dépassement n’est pas autorisé', () => {
    expect(
      toKlipsoAvailableQuantity({
        qteDisponible: 0,
        gestionDepassement: 'NonAutorise',
        depassementAutorise: null,
      }),
    ).toBe(0);
  });

  it('renonce au contrôle quand Klipso autorise le dépassement illimité', () => {
    // 3 351 lignes de stock du lake sont dans ce cas, dont 1 458 à zéro : le stock
    // n'y est qu'indicatif, commander au-delà fait partie du paramétrage du salon.
    expect(
      toKlipsoAvailableQuantity({
        qteDisponible: 0,
        gestionDepassement: 'Illimite',
        depassementAutorise: null,
      }),
    ).toBeNull();
  });

  it('renonce au contrôle quand une tolérance de dépassement est déclarée', () => {
    expect(
      toKlipsoAvailableQuantity({
        qteDisponible: 0,
        gestionDepassement: 'NonAutorise',
        depassementAutorise: '1.0',
      }),
    ).toBeNull();
  });

  it('reste tolérant devant une valeur de gestion inconnue', () => {
    expect(
      toKlipsoAvailableQuantity({
        qteDisponible: 0,
        gestionDepassement: 'ValeurFuture',
        depassementAutorise: null,
      }),
    ).toBeNull();
  });

  it('oppose le stock quand le produit n’a pas de ligne de stock jointe', () => {
    expect(
      toKlipsoAvailableQuantity({
        qteDisponible: null,
        gestionDepassement: null,
        depassementAutorise: null,
      }),
    ).toBeNull();
  });
});

describe('fetchKlipsoProductLimits', () => {
  it('indexe les limites par GUID produit', async () => {
    const captured: Record<string, unknown> = {};
    const { runner } = fakeRunner(captured, [
      {
        klipsoProduitId: 'guid-1',
        qteDisponible: 5,
        qteMaxi: 10,
        gestionDepassement: 'NonAutorise',
        depassementAutorise: null,
      },
      {
        klipsoProduitId: 'guid-2',
        qteDisponible: null,
        qteMaxi: null,
        gestionDepassement: null,
        depassementAutorise: null,
      },
    ]);

    const limits = await fetchKlipsoProductLimits(runner, ['guid-1', 'guid-2']);

    expect(limits.get('guid-1')).toEqual({ qteDisponible: 5, qteMaxi: 10 });
    expect(limits.get('guid-2')).toEqual({
      qteDisponible: null,
      qteMaxi: null,
    });
    expect(captured).toEqual({ id0: 'guid-1', id1: 'guid-2' });
  });

  it('dédoublonne et ignore les identifiants vides', async () => {
    const captured: Record<string, unknown> = {};
    const { runner } = fakeRunner(captured, []);

    await fetchKlipsoProductLimits(runner, [
      'guid-1',
      ' guid-1 ',
      '',
      'guid-2',
    ]);

    expect(captured).toEqual({ id0: 'guid-1', id1: 'guid-2' });
  });

  it('n’interroge pas le datalake sans identifiant', async () => {
    const { runner, runQuery } = fakeRunner({}, []);

    const limits = await fetchKlipsoProductLimits(runner, []);

    expect(limits.size).toBe(0);
    expect(runQuery).not.toHaveBeenCalled();
  });

  it('découpe au-delà de 500 identifiants (limite de paramètres SQL Server)', async () => {
    const { runner, runQuery } = fakeRunner({}, []);
    const ids = Array.from({ length: 1201 }, (_, i) => `guid-${i}`);

    await fetchKlipsoProductLimits(runner, ids);

    expect(runQuery).toHaveBeenCalledTimes(3);
  });
});
