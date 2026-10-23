import { buildProductGroupSeedFromDatalake } from '../../src/data-import/build-product-group-seed-from-datalake';
import type { CatalogueGroupRow } from '../../src/data-import/build-product-group-seed-from-datalake';

describe('buildProductGroupSeedFromDatalake', () => {
  it('regroupe par code_marketing et applique nomGroupeMap', () => {
    const rows: CatalogueGroupRow[] = [
      {
        code_marketing: 'VOBGV02',
        article_nom_kli: 'Guide de visite standard',
        produit_code_kli: 'PUBEDIT_004',
        sous_famille: 'Visibilité',
        sous_sous_famille: 'Guides',
        family_short: 'Communication',
        article_nom: 'Guide',
        name_en: 'Guide',
      },
      {
        code_marketing: 'VOBGV02',
        article_nom_kli: 'Guide de visite standard',
        produit_code_kli: 'PUBEDIT_005',
        sous_famille: 'Visibilité',
        sous_sous_famille: 'Guides',
        family_short: 'Communication',
        article_nom: 'Guide',
        name_en: 'Guide',
      },
      {
        code_marketing: 'EEVPR02',
        article_nom_kli: 'Evénement sur stand',
        produit_code_kli: 'PRODSPEC_001',
        sous_famille: 'Expérience',
        sous_sous_famille: 'Events',
        family_short: 'Expérience',
        article_nom: 'Event',
        name_en: 'Event',
      },
    ];

    const seeds = buildProductGroupSeedFromDatalake(
      rows,
      { VOBGV02: 'Guide de visite', EEVPR02: 'Evénement' },
      new Map(),
    );

    expect(seeds).toHaveLength(2);
    const guide = seeds.find((s) => s.nameFr === 'Guide de visite');
    expect(guide?.productCodes).toEqual(['PUBEDIT_004', 'PUBEDIT_005']);
    expect(guide?.groupKey).toBe('guide-de-visite');
    const event = seeds.find((s) => s.nameFr === 'Evénement');
    expect(event?.productCodes).toEqual(['PRODSPEC_001']);
  });
});
