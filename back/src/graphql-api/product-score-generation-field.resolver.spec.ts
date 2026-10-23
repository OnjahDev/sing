import { currentDataLakeSession } from '../lib/current-datalake-session';
import { ProductScoreGenerationFieldResolver } from './product-score-generation-field.resolver';

describe('ProductScoreGenerationFieldResolver', () => {
  const resolver = new ProductScoreGenerationFieldResolver();

  it('dataLakeSession utilise la session courante si vide', () => {
    expect(
      resolver.dataLakeSession({
        id: 'g1',
        sessionId: 'silmo-paris-2026',
        createdAt: new Date(),
        recommendationCount: 1,
        exhibitorCount: 0,
        session: null,
      }),
    ).toBe(currentDataLakeSession());
  });

  it('exhibitorCount vaut 0 si null', () => {
    expect(
      resolver.exhibitorCount({
        id: 'g1',
        sessionId: 'silmo-paris-2026',
        createdAt: new Date(),
        recommendationCount: 1,
        exhibitorCount: null as unknown as number,
      }),
    ).toBe(0);
  });
});
