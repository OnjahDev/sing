import { getBrief2NewsDefaults } from './brief2-news-defaults';

describe('getBrief2NewsDefaults', () => {
  it('charge les quatre listes globales non vides', () => {
    const d = getBrief2NewsDefaults();
    expect(d.enrichmentKeywords.length).toBeGreaterThan(0);
    expect(d.signalCategories.length).toBeGreaterThan(0);
    expect(d.negativeKeywords.length).toBeGreaterThan(0);
    expect(d.universalNameStopwords.length).toBeGreaterThan(0);
  });

  it('expose les mots-clés négatifs (garde-fou ton, ex. procès)', () => {
    expect(getBrief2NewsDefaults().negativeKeywords).toContain('procès');
  });

  it('expose les mots-clés métier de la passe #2', () => {
    expect(getBrief2NewsDefaults().enrichmentKeywords).toContain(
      'lancement produit',
    );
  });

  it('le socle de stopwords est universel, sans vocabulaire sectoriel optique', () => {
    const socle = getBrief2NewsDefaults().universalNameStopwords;
    expect(socle).toContain('group');
    expect(socle).toContain('sas');
    // Le vocabulaire optique vit côté salon (ExpoSession.newsNameStopwords), pas ici.
    expect(socle).not.toContain('optique');
    expect(socle).not.toContain('eyewear');
  });

  it('met les défauts en cache (même référence)', () => {
    expect(getBrief2NewsDefaults()).toBe(getBrief2NewsDefaults());
  });
});
