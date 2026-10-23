import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { PrismaClient } from '@prisma/client';
import { ImportReport } from '../lib/import-report';
import {
  buildIdsByCompanyName,
  importExhibitorRecommendationsFromCsv,
  matchExhibitorsForCompte,
  MAX_DETAILED_ROW_ERRORS,
  readCsvRecords,
} from './recommendations-import';

describe('recommendations-import — appariement exposants', () => {
  describe('buildIdsByCompanyName', () => {
    it('regroupe les homonymes (même nom, comptes SF distincts) sous le même nom', () => {
      const map = buildIdsByCompanyName([
        {
          id: 'retromobile-2027:0012000001HyGjnAAF',
          companyName: 'AUTOMOBILES CITROEN',
        },
        {
          id: 'retromobile-2027:001Sa00000BTxsnIAD',
          companyName: 'AUTOMOBILES CITROEN',
        },
        { id: 'retromobile-2027:001ABC', companyName: 'ACME' },
      ]);
      expect(map.get('AUTOMOBILES CITROEN')).toEqual([
        'retromobile-2027:0012000001HyGjnAAF',
        'retromobile-2027:001Sa00000BTxsnIAD',
      ]);
      expect(map.get('ACME')).toEqual(['retromobile-2027:001ABC']);
    });

    it('normalise les noms (trim) pour la clé', () => {
      const map = buildIdsByCompanyName([
        { id: '1', companyName: '  ETAI  ' },
        { id: '2', companyName: 'ETAI' },
      ]);
      expect(map.get('ETAI')).toEqual(['1', '2']);
    });
  });

  describe('matchExhibitorsForCompte', () => {
    const map = buildIdsByCompanyName([
      { id: 'a1', companyName: 'BULLIT RACING' },
      { id: 'a2', companyName: 'BULLIT RACING' },
      { id: 'solo', companyName: 'PORSCHE' },
    ]);

    it('renvoie unknown si le nom est absent de la session', () => {
      expect(matchExhibitorsForCompte(map, 'INCONNU')).toEqual({
        kind: 'unknown',
      });
    });

    it('renvoie un seul id, non-homonyme, pour un nom unique', () => {
      expect(matchExhibitorsForCompte(map, 'PORSCHE')).toEqual({
        kind: 'matched',
        exhibitorIds: ['solo'],
        isHomonym: false,
      });
    });

    it('renvoie TOUS les ids et marque isHomonym pour un nom partagé', () => {
      // Régression du skip historique : les homonymes doivent désormais
      // tous être scorés (Option A), pas ignorés.
      expect(matchExhibitorsForCompte(map, 'BULLIT RACING')).toEqual({
        kind: 'matched',
        exhibitorIds: ['a1', 'a2'],
        isHomonym: true,
      });
    });

    it('apparie en ignorant les espaces autour du nom de compte', () => {
      expect(matchExhibitorsForCompte(map, '  PORSCHE ')).toEqual({
        kind: 'matched',
        exhibitorIds: ['solo'],
        isHomonym: false,
      });
    });
  });
});

describe('importExhibitorRecommendationsFromCsv — lecture en flux (#52)', () => {
  const header =
    'Compte,code_marketing_enriched,produit_code_kli,frequence,recence,Logique,score,sous_famille,sous_sous_famille';
  const csv = [
    header,
    // Doublon (ACME, P1) : score max conservé, fréquence sommée, récence min.
    'ACME,CM1,P1,2,3,achat_historique,0.5,Visibilité,Display',
    ' ACME ,CM1b,P1,1,1,top_best_seller,0.9,Business,',
    'ACME,CM2,P2,,,hors_salon,-1,,',
    // Ligne invalide (score non numérique) : rapportée, ligne 5 du fichier.
    'ACME,CM2,P2,,,hors_salon,abc,,',
    '',
    // Homonyme : deux exposants pour le même nom.
    'CITROEN,CM1,P1,1,2,achat_historique,0.3,Visibilité,Display',
    // Compte inconnu et produit inconnu : ignorés.
    'INCONNU,CM1,P1,1,1,achat_historique,0.2,,',
    'ACME,CM9,P9,1,1,achat_historique,0.2,,',
  ].join('\n');

  let dir: string;
  let csvPath: string;

  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'reco-import-'));
    csvPath = path.join(dir, 'recommendations.csv');
    fs.writeFileSync(csvPath, csv, 'utf-8');
    jest.spyOn(console, 'log').mockImplementation(() => undefined);
    jest.spyOn(console, 'warn').mockImplementation(() => undefined);
  });

  afterEach(() => {
    jest.restoreAllMocks();
    fs.rmSync(dir, { recursive: true, force: true });
  });

  function mockPrisma() {
    const create = jest.fn().mockResolvedValue({ id: 'gen-1' });
    // Copie : le tampon passé à `createMany` est vidé après chaque lot.
    const written: unknown[] = [];
    const createMany = jest.fn(({ data }: { data: unknown[] }) => {
      written.push(...data);
      return Promise.resolve({ count: data.length });
    });
    const update = jest.fn().mockResolvedValue({});
    // Rétention (#56) : gen-1 (fraîche) + deux anciennes générations du salon.
    const generationFindMany = jest
      .fn()
      .mockResolvedValue([{ id: 'gen-1' }, { id: 'old-2' }, { id: 'old-1' }]);
    const generationDeleteMany = jest.fn().mockResolvedValue({ count: 1 });
    const executeRaw = jest.fn().mockResolvedValue(0);
    const prisma = {
      $executeRaw: executeRaw,
      tacheSF: { findMany: jest.fn().mockResolvedValue([]) },
      exhibitor: {
        findMany: jest.fn().mockResolvedValue([
          { id: 'e-acme', companyName: 'ACME' },
          { id: 'e-cit-1', companyName: 'CITROEN' },
          { id: 'e-cit-2', companyName: 'CITROEN' },
        ]),
      },
      product: {
        findMany: jest.fn().mockResolvedValue([
          { id: 'p1', code: 'P1' },
          { id: 'p2', code: 'P2' },
        ]),
      },
      productScoreGeneration: {
        create,
        update,
        findMany: generationFindMany,
        deleteMany: generationDeleteMany,
      },
      exhibitorProductScore: { createMany },
    };
    return {
      prisma: prisma as unknown as PrismaClient,
      create,
      createMany,
      update,
      written,
      generationFindMany,
      generationDeleteMany,
      executeRaw,
    };
  }

  /** Générations dont les lignes ont été supprimées (2e argument du tag SQL). */
  function deletedScoreGenerations(executeRaw: jest.Mock): string[] {
    return executeRaw.mock.calls.map((call: unknown[]) => call[1] as string);
  }

  describe('rétention des générations (#56)', () => {
    it('après un import réussi, purge les générations au-delà des 3 dernières du salon', async () => {
      const { prisma, generationFindMany, generationDeleteMany, executeRaw } =
        mockPrisma();
      generationFindMany.mockResolvedValue([
        { id: 'gen-1' },
        { id: 'old-3' },
        { id: 'old-2' },
        { id: 'old-1' },
      ]);

      const result = await importExhibitorRecommendationsFromCsv(
        prisma,
        false,
        new ImportReport(),
        csvPath,
        'sial-2026',
      );

      expect(result?.generationId).toBe('gen-1');
      expect(generationFindMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: { sessionId: 'sial-2026' } }),
      );
      expect(deletedScoreGenerations(executeRaw)).toEqual(['old-1']);
      expect(generationDeleteMany).toHaveBeenCalledTimes(1);
      expect(generationDeleteMany).toHaveBeenCalledWith({
        where: { id: 'old-1', sessionId: 'sial-2026' },
      });
    });

    it('une purge en échec ne fait pas échouer l’import', async () => {
      const { prisma, generationFindMany, generationDeleteMany } = mockPrisma();
      generationFindMany.mockRejectedValue(
        new Error('No space left on device'),
      );
      const warn = jest.spyOn(console, 'warn');

      const result = await importExhibitorRecommendationsFromCsv(
        prisma,
        false,
        new ImportReport(),
        csvPath,
        'sial-2026',
      );

      expect(result).toEqual({
        generationId: 'gen-1',
        recommendationCount: 4,
        exhibitorCount: 3,
      });
      expect(generationDeleteMany).not.toHaveBeenCalled();
      expect(warn).toHaveBeenCalledWith(
        expect.stringContaining('No space left on device'),
      );
    });

    it('un import en échec supprime sa génération partielle et relance l’erreur d’origine', async () => {
      const {
        prisma,
        createMany,
        update,
        generationDeleteMany,
        generationFindMany,
        executeRaw,
      } = mockPrisma();
      const failure = new Error('Database error. Code: 53100');
      createMany.mockRejectedValueOnce(failure);

      await expect(
        importExhibitorRecommendationsFromCsv(
          prisma,
          false,
          new ImportReport(),
          csvPath,
          'sial-2026',
        ),
      ).rejects.toBe(failure);

      expect(deletedScoreGenerations(executeRaw)).toEqual(['gen-1']);
      expect(generationDeleteMany).toHaveBeenCalledWith({
        where: { id: 'gen-1', sessionId: 'sial-2026' },
      });
      expect(update).not.toHaveBeenCalled();
      // Pas de purge des anciennes générations après un échec.
      expect(generationFindMany).not.toHaveBeenCalled();
    });

    it('un import en échec garde sa génération partielle si une tâche SF la référence', async () => {
      const { prisma, createMany, generationDeleteMany, executeRaw } =
        mockPrisma();
      const failure = new Error('Database error. Code: 53100');
      createMany.mockRejectedValueOnce(failure);
      (prisma.tacheSF.findMany as unknown as jest.Mock).mockResolvedValue([
        {
          firstProductScoreGenerationId: 'old-1',
          lastProductScoreGenerationId: 'gen-1',
        },
      ]);
      const warn = jest.spyOn(console, 'warn');

      await expect(
        importExhibitorRecommendationsFromCsv(
          prisma,
          false,
          new ImportReport(),
          csvPath,
          'sial-2026',
        ),
      ).rejects.toBe(failure);

      expect(executeRaw).not.toHaveBeenCalled();
      expect(generationDeleteMany).not.toHaveBeenCalled();
      expect(warn).toHaveBeenCalledWith(
        expect.stringContaining('référencée par une tâche SF'),
      );
    });

    it('un nettoyage en échec ne masque pas l’erreur d’origine', async () => {
      const { prisma, createMany, executeRaw } = mockPrisma();
      const failure = new Error('Database error. Code: 53100');
      createMany.mockRejectedValueOnce(failure);
      executeRaw.mockRejectedValue(new Error('cleanup failed'));

      await expect(
        importExhibitorRecommendationsFromCsv(
          prisma,
          false,
          new ImportReport(),
          csvPath,
          'sial-2026',
        ),
      ).rejects.toBe(failure);
    });

    it('aucune recommandation importée : la génération vide est supprimée', async () => {
      const { prisma, generationDeleteMany } = mockPrisma();
      (prisma.product.findMany as unknown as jest.Mock).mockResolvedValue([]);

      await expect(
        importExhibitorRecommendationsFromCsv(
          prisma,
          false,
          new ImportReport(),
          csvPath,
          'sial-2026',
        ),
      ).rejects.toThrow('Aucune recommandation importée');
      expect(generationDeleteMany).toHaveBeenCalledWith({
        where: { id: 'gen-1', sessionId: 'sial-2026' },
      });
    });
  });

  it('agrège, écrit et compte comme avant, sans readFileSync', async () => {
    const readFileSync = jest.spyOn(fs, 'readFileSync');
    const { prisma, update, written } = mockPrisma();
    const report = new ImportReport();
    const progress: [number, number][] = [];

    const result = await importExhibitorRecommendationsFromCsv(
      prisma,
      false,
      report,
      csvPath,
      'sial-2026',
      (done, total) => {
        progress.push([done, total]);
      },
    );

    expect(readFileSync).not.toHaveBeenCalled();
    expect(result).toEqual({
      generationId: 'gen-1',
      recommendationCount: 4,
      exhibitorCount: 3,
    });
    expect(written).toEqual([
      {
        productScoreGenerationId: 'gen-1',
        exhibitorId: 'e-acme',
        productId: 'p1',
        score: 0.9,
        productCode: 'P1',
        codeMarketingEnriched: 'CM1b',
        frequency: 3,
        recency: 1,
        logic: 'top_best_seller',
        sousFamille: 'Business',
        sousSousFamille: null,
      },
      expect.objectContaining({
        exhibitorId: 'e-acme',
        productId: 'p2',
        score: -1,
        frequency: null,
        recency: null,
        sousFamille: null,
      }),
      expect.objectContaining({ exhibitorId: 'e-cit-1', productId: 'p1' }),
      expect.objectContaining({ exhibitorId: 'e-cit-2', productId: 'p1' }),
    ]);
    expect(update).toHaveBeenCalledWith({
      where: { id: 'gen-1' },
      data: { recommendationCount: 4, exhibitorCount: 3 },
    });
    // 5 couples agrégés (ACME×P1, ACME×P2, CITROEN×P1, INCONNU×P1, ACME×P9).
    expect(progress).toEqual([[5, 5]]);
    expect(report.errorCount()).toBe(1);
    const payload = JSON.parse(
      fs.readFileSync(report.writeIfAny(dir) as string, 'utf-8'),
    ) as {
      counts: Record<string, { ok: number; ko: number }>;
      errors: { row: number; reason: string }[];
    };
    expect(payload.counts['recommendations.csv']).toEqual({ ok: 4, ko: 1 });
    expect(payload.errors[0].row).toBe(5);
    expect(payload.errors[0].reason).toMatch(/^score:/);
  });

  it('en dry-run, compte un OK par couple agrégé sans écrire', async () => {
    const { prisma, createMany } = mockPrisma();
    const report = new ImportReport();

    const result = await importExhibitorRecommendationsFromCsv(
      prisma,
      true,
      report,
      csvPath,
      'sial-2026',
    );

    expect(result).toBeNull();
    expect(createMany).not.toHaveBeenCalled();
    expect(report.errorCount()).toBe(1);
  });

  it('remonte une erreur de lecture du fichier', async () => {
    const { prisma } = mockPrisma();
    fs.rmSync(csvPath);
    fs.mkdirSync(csvPath); // existe, mais illisible comme fichier
    await expect(
      importExhibitorRecommendationsFromCsv(
        prisma,
        false,
        new ImportReport(),
        csvPath,
        'sial-2026',
      ),
    ).rejects.toThrow(/EISDIR/);
  });
  it('ne garde le détail que des 1 000 premières lignes invalides', async () => {
    const invalid = Array.from(
      { length: MAX_DETAILED_ROW_ERRORS + 3 },
      (_, i) => `ACME,CM1,P1,1,1,achat_historique,bad${i},,`,
    );
    fs.writeFileSync(
      csvPath,
      [header, ...invalid, 'ACME,CM1,P1,1,1,achat_historique,0.5,,'].join('\n'),
      'utf-8',
    );
    const warn = jest.spyOn(console, 'warn');
    const { prisma } = mockPrisma();
    const report = new ImportReport();

    const result = await importExhibitorRecommendationsFromCsv(
      prisma,
      false,
      report,
      csvPath,
      'sial-2026',
    );

    expect(result?.recommendationCount).toBe(1);
    expect(report.errorCount()).toBe(MAX_DETAILED_ROW_ERRORS + 3);
    const payload = JSON.parse(
      fs.readFileSync(report.writeIfAny(dir) as string, 'utf-8'),
    ) as {
      counts: Record<string, { ok: number; ko: number }>;
      errors: { row: number; data: unknown }[];
      omittedErrorCount: number;
    };
    expect(payload.errors).toHaveLength(MAX_DETAILED_ROW_ERRORS);
    expect(payload.errors[0].data).toBeDefined();
    expect(payload.omittedErrorCount).toBe(3);
    expect(payload.counts['recommendations.csv']).toEqual({
      ok: 1,
      ko: MAX_DETAILED_ROW_ERRORS + 3,
    });
    expect(warn).toHaveBeenCalledWith(
      expect.stringContaining(
        `${MAX_DETAILED_ROW_ERRORS + 3} ligne(s) invalide(s)`,
      ),
    );
  });

  it('rejette une ligne démesurée avant toute écriture', async () => {
    fs.writeFileSync(
      csvPath,
      [
        header,
        'ACME,CM1,P1,1,1,achat_historique,0.5,,',
        `ACME,CM1,P2,1,1,${'x'.repeat(70 * 1024)},0.5,,`,
      ].join('\n'),
      'utf-8',
    );
    const { prisma, create, createMany } = mockPrisma();

    await expect(
      importExhibitorRecommendationsFromCsv(
        prisma,
        false,
        new ImportReport(),
        csvPath,
        'sial-2026',
      ),
    ).rejects.toThrow(/Max Record Size/);
    expect(create).not.toHaveBeenCalled();
    expect(createMany).not.toHaveBeenCalled();
  });

  it('détruit le flux fichier si la lecture s’arrête avant la fin', async () => {
    const line = 'ACME,CM1,P1,1,1,achat_historique,0.5,Visibilité,Display';
    fs.writeFileSync(
      csvPath,
      [header, ...Array.from({ length: 100_000 }, () => line)].join('\n'),
      'utf-8',
    );
    const realCreateReadStream = fs.createReadStream;
    let stream: fs.ReadStream | undefined;
    jest
      .spyOn(fs, 'createReadStream')
      .mockImplementation((...args: Parameters<typeof fs.createReadStream>) => {
        stream = realCreateReadStream(...args);
        return stream;
      });

    for await (const record of readCsvRecords(csvPath)) {
      expect(record.Compte).toBe('ACME');
      break;
    }
    await new Promise((resolve) => setImmediate(resolve));

    expect(stream?.destroyed).toBe(true);
    expect(stream?.bytesRead).toBeLessThan(fs.statSync(csvPath).size);
  });
});
