import {
  compareVasCategoryNames,
  vasCatalogCategoryLabel,
} from './vas-catalog-tree.service';

describe('vasCatalogCategoryLabel', () => {
  it('replie une catégorie non renseignée sur « Autre »', () => {
    expect(vasCatalogCategoryLabel(null)).toBe('Autre');
    expect(vasCatalogCategoryLabel(undefined)).toBe('Autre');
    expect(vasCatalogCategoryLabel('')).toBe('Autre');
    expect(vasCatalogCategoryLabel('   ')).toBe('Autre');
  });

  it('conserve et nettoie une catégorie renseignée', () => {
    expect(vasCatalogCategoryLabel(' Communication et Promotion ')).toBe(
      'Communication et Promotion',
    );
  });
});

describe('compareVasCategoryNames', () => {
  it('place « Autre » en dernier', () => {
    expect(
      ['Autre', 'Visibilité', 'Business'].sort(compareVasCategoryNames),
    ).toEqual(['Business', 'Visibilité', 'Autre']);
  });

  it('trie les catégories renseignées par ordre alphabétique français', () => {
    expect(compareVasCategoryNames('Business', 'Visibilité')).toBeLessThan(0);
  });
});
