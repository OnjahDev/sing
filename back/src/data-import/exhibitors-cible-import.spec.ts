import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { parse } from 'csv-parse/sync';
import type { PrismaClient } from '@prisma/client';
import {
  fidelityFromCibleRow,
  fidelityFromProspectionHistorique,
  isLegacyKlipsoExhibitorId,
  prospectionStateFromCsv,
  reconcileExhibitorIdentities,
  resolveDeletedAccountsCsvPath,
  scopedExhibitorId,
  softDeleteFlaggedExhibitors,
} from './exhibitors-cible-import';
import {
  exposantsCibleCsvRowSchema,
  type ExposantsCibleCsvRow,
} from './exposants-cible-csv-row.schema';

function cibleRow(
  overrides: Partial<ExposantsCibleCsvRow> = {},
): ExposantsCibleCsvRow {
  return {
    Compte: 'ACME',
    'ID SF compte': '001ABC',
    'Compte pays': '',
    'Compte pays affilié': '',
    'Email commercial': '',
    'ID SF commercial': '',
    'Email commercial secondaire': '',
    'Nom commercial': '',
    'Contact prénom': '',
    'Contact nom': '',
    'Contact email': '',
    'Contact fonction': '',
    'ID SF opportunite': '',
    'Date de création opp': '',
    "Secteur d'implantation client": '',
    "Domaine d'activité catégorie": '',
    "Domaine d'activité": '',
    'Etat de prospection histirique': '',
    ...overrides,
  };
}

describe('exhibitors-cible-import', () => {
  it('mappe la fidélité depuis Etat de prospection histirique', () => {
    expect(fidelityFromProspectionHistorique('A déjà été inscrit')).toBe(
      'LOYAL_FORMER_EXHIBITOR',
    );
    expect(fidelityFromProspectionHistorique("N'a jamais été contacté")).toBe(
      'NEW',
    );
    expect(fidelityFromProspectionHistorique('')).toBe('NEW');
  });

  it('priorise la colonne Fidélité quand elle est renseignée', () => {
    expect(fidelityFromCibleRow(cibleRow({ Fidélité: 'Ultra fidèle' }))).toBe(
      'ULTRA_LOYAL',
    );
    expect(fidelityFromCibleRow(cibleRow({ Fidélité: 'Abandonniste' }))).toBe(
      'CHURNED',
    );
    expect(
      fidelityFromCibleRow(cibleRow({ Fidélité: 'Fidèle (Ancien Exposant)' })),
    ).toBe('LOYAL_FORMER_EXHIBITOR');
  });

  it('retombe sur l’historique de prospection si Fidélité est absente/vide', () => {
    expect(
      fidelityFromCibleRow(
        cibleRow({
          Fidélité: '',
          'Etat de prospection histirique': 'A déjà été inscrit',
        }),
      ),
    ).toBe('LOYAL_FORMER_EXHIBITOR');
    expect(
      fidelityFromCibleRow(
        cibleRow({
          'Etat de prospection histirique': "N'a jamais été contacté",
        }),
      ),
    ).toBe('NEW');
  });

  it('parse les champs pays et contact depuis exposants_cible', () => {
    const row = exposantsCibleCsvRowSchema.parse({
      Compte: 'ACME',
      'ID SF compte': '001ABC',
      'Compte pays': 'FR',
      'Compte pays affilié': 'BE',
      'Email commercial': 'rep@comexposium.com',
      'ID SF commercial': '005XYZ',
      'Email commercial secondaire': '',
      'Nom commercial': 'Jean Dupont',
      'Contact prénom': 'Marie',
      'Contact nom': 'Martin',
      'Contact email': 'marie@acme.fr',
      'Contact fonction': 'DG',
      'ID SF opportunite': '006OPP',
      'Date de création opp': '2025-09-23',
      "Secteur d'implantation client": '',
      "Domaine d'activité catégorie": '',
      "Domaine d'activité": '',
      'Etat de prospection histirique': 'A déjà été inscrit',
    });
    expect(row['Compte pays']).toBe('FR');
    expect(row['Compte pays affilié']).toBe('BE');
    expect(row['Contact prénom']).toBe('Marie');
  });

  it('parse Calypso et nb éditions depuis exposants_cible enrichi', () => {
    const row = exposantsCibleCsvRowSchema.parse({
      Compte: 'ACME',
      'ID SF compte': '001ABC',
      'Compte pays': 'FR',
      'Compte pays affilié': '',
      'Email commercial': '',
      'ID SF commercial': '',
      'Email commercial secondaire': '',
      'Nom commercial': '',
      'Contact prénom': '',
      'Contact nom': '',
      'Contact email': '',
      'Contact fonction': '',
      'ID SF opportunite': '',
      'Date de création opp': '',
      "Secteur d'implantation client": '',
      "Domaine d'activité catégorie": '',
      "Domaine d'activité": '',
      'Etat de prospection histirique': 'NEW',
      'Identifiant dossier Calypso': 'uuid-calypso-123',
      'Nb éditions': '5',
    });
    expect(row['Identifiant dossier Calypso']).toBe('uuid-calypso-123');
    expect(row['Nb éditions']).toBe('5');
  });

  it('mappe Etat de prospection (libellés SF) vers ProspectionState', () => {
    expect(prospectionStateFromCsv('Inscrit enregistré')).toBe(
      'INSCRIT_ENREGISTRE',
    );
    expect(prospectionStateFromCsv('Non contacté')).toBe('NOT_CONTACTED');
    expect(prospectionStateFromCsv("Liste d'attente")).toBe('WAITLIST');
    // Accent / casse-insensible.
    expect(prospectionStateFromCsv('INTÉRÊT')).toBe('INTEREST');
  });

  it('rend null un Etat de prospection vide ou inconnu (dégradation gracieuse)', () => {
    expect(prospectionStateFromCsv('')).toBeNull();
    expect(prospectionStateFromCsv(undefined)).toBeNull();
    expect(prospectionStateFromCsv('Statut exotique')).toBeNull();
  });

  it('détecte les ids legacy liste_exposants', () => {
    expect(isLegacyKlipsoExhibitorId('C00370084')).toBe(true);
    expect(isLegacyKlipsoExhibitorId('001Sa00000yh7DRIAY')).toBe(false);
  });

  it('scope le PK exposant par session pour autoriser le même compte sur N éditions', () => {
    // Un même ID SF compte produit un PK distinct par édition → coexistence possible
    // (l'unicité métier est portée par @@unique([sessionId, sfAccountId])).
    expect(scopedExhibitorId('retromobile-2027', '001ABC')).toBe(
      'retromobile-2027:001ABC',
    );
    expect(scopedExhibitorId('retromobile-2026', '001ABC')).toBe(
      'retromobile-2026:001ABC',
    );
    expect(scopedExhibitorId('retromobile-2027', '001ABC')).not.toBe(
      scopedExhibitorId('retromobile-2026', '001ABC'),
    );
  });

  it('accepte les colonnes complètes du CSV vas_recommender (sans profil enrichi)', () => {
    const header =
      "Compte,ID SF compte,Compte pays,Compte pays affilié,Email commercial,ID SF commercial,Email commercial secondaire,Nom commercial,Contact prénom,Contact nom,Contact email,Contact fonction,ID SF opportunite,Date de création opp,Secteur d'implantation client,Domaine d'activité catégorie,Domaine d'activité,Etat de prospection histirique";
    const line =
      'ACME,001ABC,FR,BE,rep@comexposium.com,005XYZ,,Jean,Marie,Martin,marie@acme.fr,DG,006OPP,2025-09-23,,,,A déjà été inscrit';
    const [parsed] = parse(`${header}\n${line}`, {
      columns: true,
      skip_empty_lines: true,
      trim: true,
    });
    expect(() => exposantsCibleCsvRowSchema.parse(parsed)).not.toThrow();
  });
});

describe('softDeleteFlaggedExhibitors', () => {
  let tmpDir: string;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'comptes-a-supprimer-'));
  });

  afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it("chemin comptes_a_supprimer.csv = sibling d'exposants_cible.csv", () => {
    expect(
      resolveDeletedAccountsCsvPath('/gen/interim/exposants_cible.csv'),
    ).toBe('/gen/interim/comptes_a_supprimer.csv');
  });

  it('soft-delete les exposants dont l’id SF compte est listé, sans recréer', async () => {
    const csvPath = path.join(tmpDir, 'comptes_a_supprimer.csv');
    fs.writeFileSync(csvPath, 'ID SF compte\n001HxkF8AAJ\n001HyKYJAA3\n');
    const updateMany = jest.fn().mockResolvedValue({ count: 2 });
    const prisma = { exhibitor: { updateMany } };

    const count = await softDeleteFlaggedExhibitors(
      prisma,
      csvPath,
      'silmo-paris-2026',
    );

    expect(count).toBe(2);
    expect(updateMany).toHaveBeenCalledWith({
      where: {
        sessionId: 'silmo-paris-2026',
        sfAccountId: { in: ['001HxkF8AAJ', '001HyKYJAA3'] },
        deleted: false,
      },
      data: { deleted: true },
    });
  });

  it('ne fait rien si le fichier est absent (génération antérieure à la fonctionnalité)', async () => {
    const updateMany = jest.fn();
    const count = await softDeleteFlaggedExhibitors(
      { exhibitor: { updateMany } },
      path.join(tmpDir, 'absent.csv'),
      'silmo-paris-2026',
    );
    expect(count).toBe(0);
    expect(updateMany).not.toHaveBeenCalled();
  });

  it('ne fait rien si le fichier est vide (aucun compte flaggé)', async () => {
    const csvPath = path.join(tmpDir, 'comptes_a_supprimer.csv');
    fs.writeFileSync(csvPath, 'ID SF compte\n');
    const updateMany = jest.fn();
    const count = await softDeleteFlaggedExhibitors(
      { exhibitor: { updateMany } },
      csvPath,
      'silmo-paris-2026',
    );
    expect(count).toBe(0);
    expect(updateMany).not.toHaveBeenCalled();
  });
});

type FakeExhibitor = {
  id: string;
  sessionId: string;
  sfAccountId: string;
  companyName: string;
};

/** Prisma minimal en mémoire : seules les opérations de la réconciliation sont simulées. */
function fakePrisma(rows: FakeExhibitor[]) {
  const findMany = jest.fn(({ where }: { where: { sessionId: string } }) =>
    rows
      .filter((r) => r.sessionId === where.sessionId)
      .map(({ id, sfAccountId, companyName }) => ({
        id,
        sfAccountId,
        companyName,
      })),
  );
  const update = jest.fn(
    ({
      where,
      data,
    }: {
      where: { id: string };
      data: { id?: string; sfAccountId?: string };
    }) => {
      const row = rows.find((r) => r.id === where.id);
      if (!row) {
        throw new Error(`exhibitor ${where.id} absent`);
      }
      Object.assign(row, data);
      return row;
    },
  );
  const del = jest.fn(({ where }: { where: { id: string } }) => {
    const index = rows.findIndex((r) => r.id === where.id);
    if (index < 0) {
      throw new Error(`exhibitor ${where.id} absent`);
    }
    rows.splice(index, 1);
  });
  const prisma = {
    exhibitor: {
      findMany,
      update,
      delete: del,
      findUnique: jest.fn().mockResolvedValue({ sfStatus: null }),
    },
    tacheSF: {
      findUnique: jest.fn().mockResolvedValue(null),
      updateMany: jest.fn(),
    },
    exhibitorBriefSet: {
      findMany: jest.fn().mockResolvedValue([]),
      updateMany: jest.fn(),
    },
    recommendationCart: {
      findMany: jest.fn().mockResolvedValue([]),
      updateMany: jest.fn(),
    },
    commercialActionPlan: { updateMany: jest.fn() },
  };
  return {
    prisma: prisma as unknown as PrismaClient,
    findMany,
    update,
    del,
  };
}

describe('reconcileExhibitorIdentities', () => {
  const session = 'wine-paris-2027';

  it('re-clé une ligne legacy C00… vers le compte SF avec un seul chargement', async () => {
    const rows: FakeExhibitor[] = [
      {
        id: 'C00370084',
        sessionId: session,
        sfAccountId: 'C00370084',
        companyName: 'ACME',
      },
    ];
    const { prisma, findMany, update } = fakePrisma(rows);

    const count = await reconcileExhibitorIdentities(
      prisma,
      [
        { companyName: ' ACME ', sfAccountId: '001ABC' },
        { companyName: 'Autre', sfAccountId: '001XYZ' },
        { companyName: '', sfAccountId: '001VIDE' },
      ],
      session,
    );

    expect(count).toBe(1);
    expect(findMany).toHaveBeenCalledTimes(1);
    expect(findMany).toHaveBeenCalledWith({
      where: { sessionId: session },
      select: { id: true, sfAccountId: true, companyName: true },
    });
    expect(update).toHaveBeenCalledWith({
      where: { id: 'C00370084' },
      data: { id: `${session}:001ABC`, sfAccountId: '001ABC' },
    });
    expect(rows[0]).toMatchObject({
      id: `${session}:001ABC`,
      sfAccountId: '001ABC',
    });
  });

  it("ignore un homonyme legacy d'un autre salon", async () => {
    const rows: FakeExhibitor[] = [
      {
        id: 'C00370084',
        sessionId: 'wine-paris-2026',
        sfAccountId: 'C00370084',
        companyName: 'ACME',
      },
    ];
    const { prisma, update, del } = fakePrisma(rows);

    const count = await reconcileExhibitorIdentities(
      prisma,
      [{ companyName: 'ACME', sfAccountId: '001ABC' }],
      session,
    );

    expect(count).toBe(0);
    expect(update).not.toHaveBeenCalled();
    expect(del).not.toHaveBeenCalled();
    expect(rows[0].sfAccountId).toBe('C00370084');
  });

  it('re-clé le premier legacy et fusionne les autres homonymes legacy', async () => {
    const rows: FakeExhibitor[] = [
      {
        id: 'C001',
        sessionId: session,
        sfAccountId: 'C00000001',
        companyName: 'ACME',
      },
      {
        id: 'C002',
        sessionId: session,
        sfAccountId: 'C00000002',
        companyName: 'ACME',
      },
      {
        id: 'C003',
        sessionId: session,
        sfAccountId: 'C00000003',
        companyName: 'ACME',
      },
    ];
    const { prisma, findMany, update, del } = fakePrisma(rows);

    const count = await reconcileExhibitorIdentities(
      prisma,
      [
        { companyName: 'ACME', sfAccountId: '001ABC' },
        // Second compte SF homonyme : ne doit rien retoucher (plus aucune ligne legacy).
        { companyName: 'ACME', sfAccountId: '001DEF' },
      ],
      session,
    );

    expect(count).toBe(3);
    expect(findMany).toHaveBeenCalledTimes(1);
    expect(update).toHaveBeenCalledTimes(1);
    expect(del.mock.calls.map(([arg]) => arg.where.id)).toEqual([
      'C002',
      'C003',
    ]);
    expect(rows).toEqual([
      {
        id: `${session}:001ABC`,
        sessionId: session,
        sfAccountId: '001ABC',
        companyName: 'ACME',
      },
    ]);
  });

  it('fusionne les legacy dans la cible SF déjà présente, sans re-key', async () => {
    const rows: FakeExhibitor[] = [
      {
        id: `${session}:001ABC`,
        sessionId: session,
        sfAccountId: '001ABC',
        companyName: 'ACME',
      },
      {
        id: 'C001',
        sessionId: session,
        sfAccountId: 'C00000001',
        companyName: 'ACME',
      },
      // Autre compte SF homonyme : jamais fusionné.
      {
        id: `${session}:001DEF`,
        sessionId: session,
        sfAccountId: '001DEF',
        companyName: 'ACME',
      },
    ];
    const { prisma, update, del } = fakePrisma(rows);

    const count = await reconcileExhibitorIdentities(
      prisma,
      [
        { companyName: 'ACME', sfAccountId: '001ABC' },
        { companyName: 'ACME', sfAccountId: '001DEF' },
      ],
      session,
    );

    expect(count).toBe(1);
    expect(update).not.toHaveBeenCalled();
    expect(del).toHaveBeenCalledTimes(1);
    expect(del).toHaveBeenCalledWith({ where: { id: 'C001' } });
    expect(rows.map((r) => r.id)).toEqual([
      `${session}:001ABC`,
      `${session}:001DEF`,
    ]);
  });
});
