import { canonicalizeUrl } from './url-canonical.util';

describe('canonicalizeUrl', () => {
  it('supprime les paramètres de tracking utm_* et conserve les paramètres métier', () => {
    expect(
      canonicalizeUrl(
        'https://www.acuite.fr/article?id=42&utm_source=nl&utm_medium=email',
      ),
    ).toBe('https://www.acuite.fr/article?id=42');
  });

  it('supprime les trackers exacts (fbclid, gclid, ref, igshid…)', () => {
    expect(
      canonicalizeUrl('https://exemple.com/news?fbclid=abc&gclid=def&ref=xyz'),
    ).toBe('https://exemple.com/news');
  });

  it('retire le fragment et met l’hôte en minuscules', () => {
    expect(canonicalizeUrl('https://WWW.Acuite.FR/Article#section')).toBe(
      'https://www.acuite.fr/Article',
    );
  });

  it('normalise le slash final superflu mais préserve la racine', () => {
    expect(canonicalizeUrl('https://exemple.com/news/')).toBe(
      'https://exemple.com/news',
    );
    expect(canonicalizeUrl('https://exemple.com/')).toBe(
      'https://exemple.com/',
    );
  });

  it('préserve l’ordre des paramètres non-tracking', () => {
    expect(
      canonicalizeUrl('https://exemple.com/p?b=2&utm_campaign=x&a=1'),
    ).toBe('https://exemple.com/p?b=2&a=1');
  });

  it('rejette les entrées non http(s) ou invalides', () => {
    expect(canonicalizeUrl('ftp://exemple.com/f')).toBeNull();
    expect(canonicalizeUrl('javascript:alert(1)')).toBeNull();
    expect(canonicalizeUrl('pas une url')).toBeNull();
    expect(canonicalizeUrl('')).toBeNull();
    expect(canonicalizeUrl(null)).toBeNull();
    expect(canonicalizeUrl(undefined)).toBeNull();
  });

  it('produit la même URL canonique pour deux variantes trackées (clé de dédup)', () => {
    const a = canonicalizeUrl(
      'https://exemple.com/news/lancement?utm_source=tw#top',
    );
    const b = canonicalizeUrl('https://exemple.com/news/lancement/?ref=fb');
    expect(a).toBe(b);
  });
});
