import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { PrismaClient } from '@prisma/client';
import type { ImportReport } from '../lib/import-report';
import {
  deactivateRetiredProducts,
  imageMapKey,
  RETIRED_PRODUCTS_CSV,
  resolveGeneratedCatalogCsvPath,
  resolveRetiredProductsCsvPath,
  resolveProductImageStorageKey,
  resolveProductTextFields,
  upsertGeneratedCatalogRow,
} from './generated-catalog-import';
import { generatedCatalogRowSchema } from './generated-catalog-row.schema';

describe('resolveProductTextFields', () => {
  it('priorise le lake quand les champs descriptifs sont renseignés', () => {
    expect(
      resolveProductTextFields({
        libelle_en: 'Label EN',
        libelle_court_en: 'Short EN',
        descriptif_fr: 'Desc FR',
        descriptif_en: 'Desc EN',
      }),
    ).toEqual({
      nameEn: 'Label EN',
      descriptionFr: 'Desc FR',
      descriptionEn: 'Desc EN',
      textSource: 'lake',
    });
  });

  it('utilise libelle_court_en si libelle_en absent', () => {
    expect(
      resolveProductTextFields({
        libelle_en: null,
        libelle_court_en: 'Short only',
        descriptif_fr: 'FR',
        descriptif_en: null,
      }),
    ).toEqual({
      nameEn: 'Short only',
      descriptionFr: 'FR',
      descriptionEn: null,
      textSource: 'lake',
    });
  });

  it('retourne none sans texte lake', () => {
    expect(
      resolveProductTextFields({
        libelle_en: null,
        libelle_court_en: null,
        descriptif_fr: null,
        descriptif_en: null,
      }),
    ).toEqual({
      nameEn: '',
      descriptionFr: null,
      descriptionEn: null,
      textSource: 'none',
    });
  });
});

describe('resolveGeneratedCatalogCsvPath', () => {
  it('priorise le chemin explicite du moteur', () => {
    expect(
      resolveGeneratedCatalogCsvPath('/gen/processed', '/gen/interim/cat.csv'),
    ).toBe('/gen/interim/cat.csv');
  });

  it('déduit interim/catalogue_vas_26.csv depuis processed/', () => {
    expect(resolveGeneratedCatalogCsvPath('/gen/processed', null)).toBe(
      path.join('/gen/processed', '..', 'interim', 'catalogue_vas_26.csv'),
    );
  });
});

describe('resolveProductImageStorageKey', () => {
  // Override curé scopé SILMO (clé composite `session_id produit_code_kli`).
  const imageMap = new Map([
    [
      imageMapKey('silmo-paris-2026', 'PUBEDIT_004'),
      'legacy/guide-de-visite.jpg',
    ],
  ]);
  const marketingImageMap = new Map([
    ['VOPDE01', 'marketing/VOPDE01.jpg'],
    ['BSGPP01', 'marketing/BSGPP01.jpg'],
  ]);

  it('replie sur le code marketing quand le produit n’a pas d’override dédié', () => {
    expect(
      resolveProductImageStorageKey(
        'retromobile-2027',
        'CASPONSOPAR_003',
        'VOPDE01',
        imageMap,
        marketingImageMap,
      ),
    ).toBe('marketing/VOPDE01.jpg');
  });

  it('priorise l’override curé sur le repli code marketing (dans sa session)', () => {
    // PUBEDIT_004 est curé pour SILMO ; l’override gagne sur l’image générique.
    expect(
      resolveProductImageStorageKey(
        'silmo-paris-2026',
        'PUBEDIT_004',
        'BSGPP01',
        imageMap,
        marketingImageMap,
      ),
    ).toBe('legacy/guide-de-visite.jpg');
  });

  it('n’applique pas l’override curé d’une autre session (anti-mislink)', () => {
    // Même produit_code_kli PUBEDIT_004 dans retromobile, mais l’override curé
    // SILMO ne s’applique pas : on tombe sur l’image générique du code marketing.
    expect(
      resolveProductImageStorageKey(
        'retromobile-2027',
        'PUBEDIT_004',
        'BSGPP01',
        imageMap,
        marketingImageMap,
      ),
    ).toBe('marketing/BSGPP01.jpg');
  });

  it('retourne null sans correspondance ni code marketing', () => {
    expect(
      resolveProductImageStorageKey(
        'retromobile-2027',
        'BADGE_002',
        null,
        imageMap,
        marketingImageMap,
      ),
    ).toBeNull();
  });

  it('retourne null quand le code marketing n’a pas d’image générique', () => {
    expect(
      resolveProductImageStorageKey(
        'retromobile-2027',
        'CASPONSOPAR_001',
        'VPOSM01',
        imageMap,
        marketingImageMap,
      ),
    ).toBeNull();
  });
});

describe('upsertGeneratedCatalogRow — visibilité par défaut', () => {
  const sessionId = 'silmo-paris-2026';
  const row = generatedCatalogRowSchema.parse({
    produit_id_kli: 'GUID-1',
    produit_code_kli: 'PUBWEB_X',
    article_nom_kli: 'Produit X',
    tarif_base_produit: '100',
    stock: '5',
    stock_disponible: '5',
  });

  const buildParams = (opts: {
    existingProductId: string | null;
    upsertedId: string;
  }) => {
    const create = jest.fn();
    type ProductUpsertArg = {
      create: { id: string; klipsoProduitId: string };
      update: { klipsoProduitId: string };
    };
    const upsert = jest.fn((_arg: ProductUpsertArg) =>
      Promise.resolve({ id: opts.upsertedId }),
    );
    const prisma = {
      product: {
        findUnique: jest
          .fn()
          .mockResolvedValue(
            opts.existingProductId ? { id: opts.existingProductId } : null,
          ),
        upsert,
        update: jest.fn().mockResolvedValue({ id: opts.upsertedId }),
      },
      productCatalogSetting: { create },
    } as unknown as PrismaClient;
    const report = { recordOk: jest.fn(), recordError: jest.fn() };
    return {
      create,
      upsert,
      params: {
        prisma,
        row,
        dryRun: false,
        report: report as unknown as ImportReport,
        fileLabel: 'catalogue_vas_26.csv',
        imageMap: new Map<string, string>(),
        marketingImageMap: new Map<string, string>(),
        imageDir: '/tmp',
        strictImages: false,
        toInt: (n: number | null) => (n == null ? null : Math.round(n)),
        sessionId,
      },
    };
  };

  it('crée un réglage Visible pour un produit neuf', async () => {
    const { create, params } = buildParams({
      existingProductId: null,
      upsertedId: `${sessionId}:GUID-1`,
    });

    await upsertGeneratedCatalogRow(params);

    expect(create).toHaveBeenCalledTimes(1);
    expect(create).toHaveBeenCalledWith({
      data: {
        productId: `${sessionId}:GUID-1`,
        sessionId,
        availableForAnalysis: true,
      },
    });
  });

  it('ne touche pas la curation admin d’un produit déjà présent (ré-import)', async () => {
    const { create, params } = buildParams({
      existingProductId: 'legacy-guid',
      upsertedId: 'legacy-guid',
    });

    await upsertGeneratedCatalogRow(params);

    expect(create).not.toHaveBeenCalled();
  });

  it('écrit klipsoProduitId depuis produit_id_kli (create et update)', async () => {
    const { upsert, params } = buildParams({
      existingProductId: null,
      upsertedId: `${sessionId}:GUID-1`,
    });

    await upsertGeneratedCatalogRow(params);

    expect(upsert).toHaveBeenCalledTimes(1);
    const upsertArg = upsert.mock.calls[0][0];
    expect(upsertArg.create.id).toBe(`${sessionId}:GUID-1`);
    expect(upsertArg.create.klipsoProduitId).toBe('GUID-1');
    expect(upsertArg.update.klipsoProduitId).toBe('GUID-1');
  });

  it('réactive un produit listé par le moteur (create et update, #46)', async () => {
    const { upsert, params } = buildParams({
      existingProductId: 'legacy-guid',
      upsertedId: 'legacy-guid',
    });

    await upsertGeneratedCatalogRow(params);

    const upsertArg = upsert.mock.calls[0][0] as unknown as {
      create: { isActive: boolean };
      update: { isActive: boolean };
    };
    expect(upsertArg.create.isActive).toBe(true);
    expect(upsertArg.update.isActive).toBe(true);
  });
});

describe('deactivateRetiredProducts — produits retirés Klipso (#46)', () => {
  const sessionId = 'gourmet-selection-2026';
  let dir: string;

  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'retired-'));
  });
  afterEach(() => {
    fs.rmSync(dir, { recursive: true, force: true });
  });

  const writeCsv = (content: string): string => {
    const file = path.join(dir, RETIRED_PRODUCTS_CSV);
    fs.writeFileSync(file, content, 'utf-8');
    return file;
  };
  const buildPrisma = (count = 2) => {
    const updateMany = jest.fn().mockResolvedValue({ count });
    const prisma = { product: { updateMany } } as unknown as PrismaClient;
    return { prisma, updateMany };
  };

  it('lit la liste à côté du catalogue généré', () => {
    expect(
      resolveRetiredProductsCsvPath('/data/interim/catalogue_vas_26.csv'),
    ).toBe(path.join('/data/interim', RETIRED_PRODUCTS_CSV));
  });

  it('masque les produits listés de la session, sans jamais les supprimer', async () => {
    const file = writeCsv(
      'produit_code_kli,produit_id_kli\nP-RETIRED,g3\n P-NOCM ,g4\nP-RETIRED,g3\n,g9\n',
    );
    const { prisma, updateMany } = buildPrisma(2);

    const count = await deactivateRetiredProducts(
      prisma,
      sessionId,
      file,
      false,
    );

    expect(count).toBe(2);
    expect(updateMany).toHaveBeenCalledTimes(1);
    expect(updateMany).toHaveBeenCalledWith({
      where: {
        sessionId,
        code: { in: ['P-RETIRED', 'P-NOCM'] },
        isActive: true,
      },
      data: { isActive: false },
    });
    expect(Object.keys(prisma.product)).toEqual(['updateMany']);
  });

  it('ne fait rien sans fichier (moteur antérieur à #46)', async () => {
    const { prisma, updateMany } = buildPrisma();

    const count = await deactivateRetiredProducts(
      prisma,
      sessionId,
      path.join(dir, RETIRED_PRODUCTS_CSV),
      false,
    );

    expect(count).toBe(0);
    expect(updateMany).not.toHaveBeenCalled();
  });

  it('ne fait rien sur une liste vide', async () => {
    const file = writeCsv('produit_code_kli,produit_id_kli\n');
    const { prisma, updateMany } = buildPrisma();

    expect(
      await deactivateRetiredProducts(prisma, sessionId, file, false),
    ).toBe(0);
    expect(updateMany).not.toHaveBeenCalled();
  });

  it("n'écrit rien en dry-run", async () => {
    const file = writeCsv('produit_code_kli,produit_id_kli\nP-RETIRED,g3\n');
    const { prisma, updateMany } = buildPrisma();

    await deactivateRetiredProducts(prisma, sessionId, file, true);

    expect(updateMany).not.toHaveBeenCalled();
  });

  it('découpe une longue liste en lots', async () => {
    const codes = Array.from({ length: 1500 }, (_, i) => `P${i}`);
    const file = writeCsv(`produit_code_kli\n${codes.join('\n')}\n`);
    const { prisma, updateMany } = buildPrisma(10);

    expect(
      await deactivateRetiredProducts(prisma, sessionId, file, false),
    ).toBe(20);
    expect(updateMany).toHaveBeenCalledTimes(2);
  });
});
