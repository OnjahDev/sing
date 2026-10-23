import { buildPrefixTsQuery } from './product-catalog.search-query';

describe('buildPrefixTsQuery', () => {
  it('retourne null pour chaîne vide ou uniquement des séparateurs', () => {
    expect(buildPrefixTsQuery('')).toBeNull();
    expect(buildPrefixTsQuery('   ')).toBeNull();
    expect(buildPrefixTsQuery('!!!')).toBeNull();
  });

  it('produit un seul lexème préfixé', () => {
    expect(buildPrefixTsQuery('kake')).toBe(`'kake':*`);
  });

  it('échappe les apostrophes dans le lexème', () => {
    expect(buildPrefixTsQuery("l'oréal")).toBe(`'l''oréal':*`);
  });

  it('combine plusieurs mots avec &', () => {
    expect(buildPrefixTsQuery('kake  media')).toBe(`'kake':* & 'media':*`);
  });
});
