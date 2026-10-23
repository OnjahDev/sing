import { extractHttpUrls, uniqueStrings } from './extract-urls.util';

describe('extractHttpUrls', () => {
  it('extrait les URLs d’un lien markdown sans la parenthèse finale', () => {
    expect(
      extractHttpUrls('Source : [Acuité](https://www.acuite.fr/article-1)'),
    ).toEqual(['https://www.acuite.fr/article-1']);
  });

  it('extrait plusieurs URLs et retire la ponctuation de fin', () => {
    const text =
      'Voir https://a.fr/x, et aussi https://b.com/y. Fin https://c.org/z!';
    expect(extractHttpUrls(text)).toEqual([
      'https://a.fr/x',
      'https://b.com/y',
      'https://c.org/z',
    ]);
  });

  it('retourne [] quand il n’y a pas d’URL', () => {
    expect(extractHttpUrls('aucun lien ici')).toEqual([]);
    expect(extractHttpUrls('')).toEqual([]);
    expect(extractHttpUrls(null)).toEqual([]);
  });
});

describe('uniqueStrings', () => {
  it('déduplique en préservant l’ordre', () => {
    expect(uniqueStrings(['a', 'b', 'a', 'c', 'b'])).toEqual(['a', 'b', 'c']);
  });
});
