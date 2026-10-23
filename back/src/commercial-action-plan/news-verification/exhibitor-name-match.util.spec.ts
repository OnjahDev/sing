import {
  exhibitorNameMatches,
  significantNameTokens,
  diceCoefficient,
} from './exhibitor-name-match.util';

// Stopwords de test représentatifs (socle universel + vocabulaire optique). En prod le
// socle vit dans brief2-news-defaults.json et l'appelant l'unit aux ajouts du salon ; le
// util lui-même est purement paramétrique (sans `stopwords`, il ne retire rien).
const STOPWORDS = new Set([
  'the',
  'and',
  'of',
  'group',
  'groupe',
  'sa',
  'sas',
  'inc',
  'limited',
  'club',
  'association',
  'exhibition',
  'service',
  'services',
  'vision',
  'care',
  'optical',
  'optique',
  'eyewear',
  'eye',
  'lens',
  'lenses',
]);

describe('significantNameTokens', () => {
  it('isole le cœur de marque en retirant les mots génériques fournis', () => {
    expect(significantNameTokens('HOYA Vision Care', STOPWORDS)).toEqual([
      'hoya',
    ]);
    expect(significantNameTokens('Krys Group', STOPWORDS)).toEqual(['krys']);
  });

  it('retombe sur tous les tokens si le nom est entièrement générique', () => {
    expect(
      significantNameTokens('Vision Care', STOPWORDS).length,
    ).toBeGreaterThan(0);
  });

  it('retire les mots organisationnels génériques (Club, Service…)', () => {
    expect(significantNameTokens('CLUB OPTICLIBRE', STOPWORDS)).toEqual([
      'opticlibre',
    ]);
    expect(
      significantNameTokens('YYC Exhibition Service Limited', STOPWORDS),
    ).toEqual(['yyc']);
  });

  it('sans stopwords fournis, ne retire rien', () => {
    expect(significantNameTokens('Krys Group')).toEqual(['krys', 'group']);
  });
});

describe('exhibitorNameMatches', () => {
  it('reconnaît l’exposant présent dans le texte', () => {
    expect(
      exhibitorNameMatches(
        'HOYA Vision Care',
        'HOYA lance un nouveau verre',
        undefined,
        STOPWORDS,
      ),
    ).toBe(true);
  });

  it('rejette un article qui ne parle pas de l’exposant (homonyme secteur)', () => {
    expect(
      exhibitorNameMatches(
        'HOYA Vision Care',
        'Bausch + Lomb launches enVista lenses in Europe',
        undefined,
        STOPWORDS,
      ),
    ).toBe(false);
    expect(
      exhibitorNameMatches(
        'HOYA Vision Care',
        'Visionworks retail landscape',
        undefined,
        STOPWORDS,
      ),
    ).toBe(false);
  });

  it('matche en sous-chaîne (nom collé)', () => {
    expect(
      exhibitorNameMatches(
        'HOYA',
        'le groupe hoyavision présente',
        undefined,
        STOPWORDS,
      ),
    ).toBe(true);
  });

  it('ne matche pas sur un mot générique du nom (faux ami « Club »)', () => {
    expect(
      exhibitorNameMatches(
        'CLUB OPTICLIBRE',
        'Adidas signs Jeff Teague Club 520 podcast to a sneaker deal',
        undefined,
        STOPWORDS,
      ),
    ).toBe(false);
    expect(
      exhibitorNameMatches(
        'CLUB OPTICLIBRE',
        'Opticlibre ouvre un magasin',
        undefined,
        STOPWORDS,
      ),
    ).toBe(true);
  });

  it('tolère une variante orthographique proche (Dice ≥ 0,85)', () => {
    expect(
      exhibitorNameMatches(
        'Essilor',
        'Essillor announces results',
        undefined,
        STOPWORDS,
      ),
    ).toBe(true);
  });

  it('ignore les accents et la casse', () => {
    expect(
      exhibitorNameMatches(
        'Krys',
        'KRYS annonce une ouverture',
        undefined,
        STOPWORDS,
      ),
    ).toBe(true);
  });
});

describe('stopwords paramétriques', () => {
  it('utilise les stopwords fournis (cœur de marque selon le secteur)', () => {
    // « textile » n'est pas universel, mais un salon mode peut le déclarer.
    const stopwords = new Set(['textile', 'mode']);
    expect(significantNameTokens('Textile Lacoste', stopwords)).toEqual([
      'lacoste',
    ]);
  });

  it('avec un set de stopwords vide, aucun mot n’est retiré', () => {
    expect(significantNameTokens('Krys Group', new Set())).toEqual([
      'krys',
      'group',
    ]);
  });

  it('propage les stopwords jusqu’à exhibitorNameMatches', () => {
    const text = 'le marché de l’optique en 2026';
    // Sans « optique » en stopword, c'est un token significatif → matche l'actu générique.
    expect(
      exhibitorNameMatches('Optique Durand', text, undefined, new Set()),
    ).toBe(true);
    // Avec « optique » en stopword, le cœur de marque devient « durand » → pas de match.
    expect(
      exhibitorNameMatches(
        'Optique Durand',
        text,
        undefined,
        new Set(['optique']),
      ),
    ).toBe(false);
  });
});

describe('diceCoefficient', () => {
  it('vaut 1 pour deux chaînes identiques', () => {
    expect(diceCoefficient('hoya', 'hoya')).toBe(1);
  });

  it('décroît avec la divergence', () => {
    expect(diceCoefficient('essilor', 'essillor')).toBeGreaterThan(0.85);
    expect(diceCoefficient('hoya', 'zeiss')).toBeLessThan(0.3);
  });
});
