import {
  mapAzureFidelityToGraphql,
  mapNtileToBudgetTier,
  mapSqlBudgetLabel,
} from './azure-mapping';

describe('azure-mapping', () => {
  it('mapAzureFidelityToGraphql reconnaît les libellés lake', () => {
    expect(mapAzureFidelityToGraphql('Ultra fidèle')).toBe('ULTRA_LOYAL');
    expect(mapAzureFidelityToGraphql('Fidèle (Ancien Exposant)')).toBe(
      'LOYAL_FORMER_EXHIBITOR',
    );
    expect(mapAzureFidelityToGraphql('Nouveau')).toBe('NEW');
    expect(mapAzureFidelityToGraphql('Abandonniste')).toBe('CHURNED');
    expect(mapAzureFidelityToGraphql(null)).toBe('NEW');
  });

  it('mapNtileToBudgetTier', () => {
    expect(mapNtileToBudgetTier(1)).toBe('LOW');
    expect(mapNtileToBudgetTier(2)).toBe('MEDIUM');
    expect(mapNtileToBudgetTier(3)).toBe('HIGH');
    expect(mapNtileToBudgetTier(null)).toBe('MEDIUM');
  });

  it('mapSqlBudgetLabel', () => {
    expect(mapSqlBudgetLabel('LOW')).toBe('LOW');
    expect(mapSqlBudgetLabel('unknown')).toBe('MEDIUM');
  });
});
