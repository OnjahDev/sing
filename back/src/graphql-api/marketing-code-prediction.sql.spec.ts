import {
  enrichedMarketingCodeExpr,
  MARKETING_CODE_PREDICTION_CTE,
} from './marketing-code-prediction.sql';

describe('enrichedMarketingCodeExpr', () => {
  it('priorise le code brut, puis le référentiel salon, puis la prédiction cross-salon', () => {
    const expr = enrichedMarketingCodeExpr('v');
    expect(expr).toContain('v.[Code marketing]');
    expect(expr).toContain('cat.code_marketing');
    expect(expr).toContain(
      'CASE WHEN cat.article_nom IS NULL THEN pred.marketing_code END',
    );
    // Ordre COALESCE : brut avant référentiel avant prédiction.
    expect(expr.indexOf('v.[Code marketing]')).toBeLessThan(
      expr.indexOf('cat.code_marketing'),
    );
    expect(expr.indexOf('cat.code_marketing')).toBeLessThan(
      expr.indexOf('pred.marketing_code'),
    );
  });
});

describe('MARKETING_CODE_PREDICTION_CTE', () => {
  it('scope le référentiel produit aux sessions du salon (dim_salon_v2, #14)', () => {
    expect(MARKETING_CODE_PREDICTION_CTE).toContain(
      '[dwh].[mvp_ai_vas_produit]',
    );
    expect(MARKETING_CODE_PREDICTION_CTE).toContain(
      'OPENJSON(@salonSessionsJson)',
    );
    expect(MARKETING_CODE_PREDICTION_CTE).not.toContain('LIKE');
    expect(MARKETING_CODE_PREDICTION_CTE).toContain('GROUP BY article_nom');
  });
});
