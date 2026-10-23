import { recommendationsCsvRowSchema } from './recommendations-csv-row.schema';

describe('recommendationsCsvRowSchema', () => {
  it('parse une ligne complète avec produit_code_kli', () => {
    const row = recommendationsCsvRowSchema.parse({
      Compte: 'REFLEX',
      code_marketing_enriched: 'PACKAGE',
      produit_code_kli: 'WEBEDIT_001',
      frequence: '4.0',
      recence: '1',
      Logique: 'achat_historique',
      score: '2.8284271247461903',
    });
    expect(row.catalogProductCode).toBe('WEBEDIT_001');
    expect(row.frequence).toBe(4);
    expect(row.recence).toBe(1);
    expect(row.score).toBeCloseTo(2.828, 3);
  });

  it('accepte le legacy Code si produit_code_kli est absent', () => {
    const row = recommendationsCsvRowSchema.parse({
      Compte: 'REFLEX',
      code_marketing_enriched: 'PACKAGE',
      Code: 'PUBEDIT_004',
      frequence: '1',
      recence: '2',
      Logique: 'achat_historique',
      score: '1',
    });
    expect(row.catalogProductCode).toBe('PUBEDIT_004');
  });

  it('préfère produit_code_kli si Code et produit_code_kli sont présents', () => {
    const row = recommendationsCsvRowSchema.parse({
      Compte: 'ACME',
      code_marketing_enriched: 'X',
      produit_code_kli: 'WEBEDIT_001',
      Code: 'PUBEDIT_004',
      frequence: '0',
      recence: '',
      Logique: 'top_5_best_seller',
      score: '0',
    });
    expect(row.catalogProductCode).toBe('WEBEDIT_001');
  });

  it('accepte frequence et recence vides', () => {
    const row = recommendationsCsvRowSchema.parse({
      Compte: 'ACME',
      code_marketing_enriched: 'EVPPC01',
      produit_code_kli: 'PUBEDIT_004',
      frequence: '',
      recence: '',
      Logique: 'top_5_best_seller',
      score: '0',
    });
    expect(row.frequence).toBeNull();
    expect(row.recence).toBeNull();
  });

  it('accepte un score négatif', () => {
    const row = recommendationsCsvRowSchema.parse({
      Compte: 'ACME',
      code_marketing_enriched: 'BLBML01',
      produit_code_kli: 'WEBEDIT_001',
      frequence: '0',
      recence: '',
      Logique: 'top_5_best_seller',
      score: '-0.9622288307590027',
    });
    expect(row.score).toBeLessThan(0);
  });

  it('parse une ligne 2026-05-19 avec catégorisation et vas_hors_salon', () => {
    const row = recommendationsCsvRowSchema.parse({
      Compte: 'AM GROUP SP Z O.O',
      code_marketing_enriched: 'BCDIG01',
      produit_code_kli: 'WEBEDIT_001',
      frequence: '2.0',
      recence: '1',
      Logique: 'achat_historique',
      score: '1.4142135623730951',
      sous_famille: 'Business',
      sous_sous_famille: 'Catalogue digital',
      vas_hors_salon: '1',
    });
    expect(row.sous_famille).toBe('Business');
    expect(row.sous_sous_famille).toBe('Catalogue digital');
    expect(row.vas_hors_salon).toBe('1');
  });

  it('accepte nom_groupe (CSV 2026-05-22)', () => {
    const row = recommendationsCsvRowSchema.parse({
      Compte: 'ACME',
      code_marketing_enriched: 'BCDIG01',
      produit_code_kli: 'WEBEDIT_001',
      frequence: '1',
      recence: '1',
      Logique: 'achat_historique',
      score: '1',
      nom_groupe: 'Kakémono au dessus du stand',
    });
    expect(row.nom_groupe).toBe('Kakémono au dessus du stand');
  });

  it('accepte des catégories vides', () => {
    const row = recommendationsCsvRowSchema.parse({
      Compte: 'ACME',
      code_marketing_enriched: 'RETROCE',
      produit_code_kli: 'RETROC_002',
      frequence: '0',
      recence: '',
      Logique: 'hors_salon',
      score: '-1',
      sous_famille: '',
      sous_sous_famille: '',
      vas_hors_salon: '0',
    });
    expect(row.sous_famille).toBeNull();
    expect(row.sous_sous_famille).toBeNull();
  });

  it('rejette une ligne sans code catalogue', () => {
    expect(() =>
      recommendationsCsvRowSchema.parse({
        Compte: 'ACME',
        code_marketing_enriched: 'X',
        frequence: '0',
        recence: '',
        Logique: 'top_5_best_seller',
        score: '0',
      }),
    ).toThrow();
  });
});
