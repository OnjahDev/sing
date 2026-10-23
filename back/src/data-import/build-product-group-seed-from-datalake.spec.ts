import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  buildProductGroupSeedFromDatalake,
  type CatalogueGroupRow,
} from './build-product-group-seed-from-datalake';
import {
  getCodeMarketingLabelsFile,
  loadCodeMarketingLabels,
} from '../lib/code-marketing-labels';

function row(
  codeMarketing: string,
  productCode: string,
  name: string,
): CatalogueGroupRow {
  return {
    code_marketing: codeMarketing,
    article_nom_kli: name,
    produit_code_kli: productCode,
    sous_famille: 'Visibilité',
    sous_sous_famille: 'Opération de promotion sur salon',
    family_short: 'Communication et Promotion',
    article_nom: name,
    name_en: '',
  };
}

// Intermat 2027 shapes from issue #47.
const ROWS: CatalogueGroupRow[] = [
  row('VOPEM01', 'ANISURF_001', 'Espace Démo Partagée'),
  row('VOPEM01', 'ANISURF_002', 'Parcelle de Démo 50 m²'),
  row('VOPEM01', 'PRODSPEC_001', 'Placement de produit'),
  row('VSPESAT', 'CASPONSOPAR_005', 'Les accueils - Hall 6'),
  row('VSPESAT', 'CASPONSOPAR_006', 'Navette du salon - Exclusivité'),
  row('VCPPP05', 'PUB_005', 'Programme officiel - page'),
  row('VCPPP06', 'PUB_006', 'Programme officiel - double page'),
  row('ZZNEW01', 'NEW_001', 'Format inconnu'),
];

const LABELS = new Map([
  ['VOPEM01', 'Exposition matériel'],
  ['VSPESAT', 'Sponsoring autres espaces ou évènements'],
  ['VCPPP05', 'Catalogue Officiel Papier – Publicité'],
  ['VCPPP06', 'Catalogue Officiel Papier – Publicité'],
]);

describe('buildProductGroupSeedFromDatalake — card naming (#47)', () => {
  const seeds = buildProductGroupSeedFromDatalake(ROWS, {}, new Map(), LABELS);
  const byCodes = (code: string) =>
    seeds.find((s) => s.productCodes.includes(code));

  it('keeps one card per code marketing', () => {
    expect(seeds).toHaveLength(5);
    expect(byCodes('PRODSPEC_001')?.productCodes).toEqual([
      'ANISURF_001',
      'ANISURF_002',
      'PRODSPEC_001',
    ]);
  });

  it('names cards after the generic product, never a format', () => {
    expect(byCodes('ANISURF_001')?.nameFr).toBe('Exposition matériel');
    expect(byCodes('CASPONSOPAR_005')?.nameFr).toBe(
      'Sponsoring autres espaces ou évènements',
    );
    const formatNames = new Set(ROWS.map((r) => r.article_nom_kli));
    for (const seed of seeds) {
      expect(formatNames.has(seed.nameFr)).toBe(false);
    }
  });

  it('falls back to the code marketing for an unknown code', () => {
    expect(byCodes('NEW_001')?.nameFr).toBe('ZZNEW01');
  });

  it('keeps aliased codes sharing a label as separate cards', () => {
    const p05 = byCodes('PUB_005');
    const p06 = byCodes('PUB_006');
    expect(p05?.nameFr).toBe(p06?.nameFr);
    expect(p05?.groupKey).not.toBe(p06?.groupKey);
    expect(new Set(seeds.map((s) => s.groupKey)).size).toBe(seeds.length);
  });

  it('gives priority to the curated nomGroupeMap label and its key', () => {
    const [seed] = buildProductGroupSeedFromDatalake(
      [
        row(
          'BSGKK01',
          'PUBSIGNAL_001',
          'Kakémono au dessus du stand (4m X 2m)',
        ),
      ],
      { BSGKK01: 'Kakémono au dessus du stand' },
      new Map(),
      new Map([['BSGKK01', 'Kakémono']]),
    );
    expect(seed.nameFr).toBe('Kakémono au dessus du stand');
    expect(seed.groupKey).toBe('kakemono-au-dessus-du-stand');
  });
});

describe('loadCodeMarketingLabels', () => {
  it('reads the shared labels file of the repo', () => {
    const labels = loadCodeMarketingLabels(
      path.resolve(__dirname, '../../../data/input/code_marketing_labels.csv'),
    );
    expect(labels.get('VOPEM01')).toBe('Exposition matériel');
    expect(labels.get('VCPPX05')).toBe(labels.get('VCPPX01'));
  });

  it('returns an empty map when the file is missing', () => {
    const logs: string[] = [];
    const labels = loadCodeMarketingLabels(
      path.join(os.tmpdir(), 'absent-labels-47.csv'),
      (m) => logs.push(m),
    );
    expect(labels.size).toBe(0);
    expect(logs[0]).toContain('code marketing');
  });

  it('resolves the default path under the data input dir', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'labels-47-'));
    const previous = process.env.COMEXPOSIUM_DATA_INPUT_DIR;
    process.env.COMEXPOSIUM_DATA_INPUT_DIR = dir;
    try {
      expect(getCodeMarketingLabelsFile()).toBe(
        path.join(dir, 'code_marketing_labels.csv'),
      );
    } finally {
      if (previous === undefined) delete process.env.COMEXPOSIUM_DATA_INPUT_DIR;
      else process.env.COMEXPOSIUM_DATA_INPUT_DIR = previous;
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});
