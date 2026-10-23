import {
  isBlockedArticleDomain,
  isFetchableArticleUrl,
} from './article-url-filter.util';

describe('isFetchableArticleUrl', () => {
  it('écarte les PDF (avec ou sans query string)', () => {
    expect(isFetchableArticleUrl('https://retromobile.com/plan.pdf')).toBe(
      false,
    );
    expect(
      isFetchableArticleUrl('https://retromobile.com/exposants.pdf?v=2026'),
    ).toBe(false);
    expect(isFetchableArticleUrl('https://ffve.org/mag/Authentique.PDF')).toBe(
      false,
    );
  });

  it('écarte les autres documents, archives et médias binaires', () => {
    for (const url of [
      'https://x.fr/dossier.docx',
      'https://x.fr/data.xlsx',
      'https://x.fr/deck.pptx',
      'https://x.fr/archive.zip',
      'https://x.fr/photo.jpg',
      'https://x.fr/clip.mp4',
    ]) {
      expect(isFetchableArticleUrl(url)).toBe(false);
    }
  });

  it('garde les pages HTML : sans extension, avec slash final, ou extension .html', () => {
    expect(
      isFetchableArticleUrl('https://journalauto.com/volvo-car-france'),
    ).toBe(true);
    expect(isFetchableArticleUrl('https://journalauto.com/volvo/')).toBe(true);
    expect(
      isFetchableArticleUrl('https://journalauto.com/a/article.html'),
    ).toBe(true);
  });

  it('ne confond pas un point dans le chemin avec une extension de fichier', () => {
    // Dernier segment sans extension réelle (le point est ailleurs dans le chemin).
    expect(isFetchableArticleUrl('https://x.fr/2026.01.10/news-du-jour')).toBe(
      true,
    );
  });

  it('considère une URL non parsable comme fetchable (verify tranchera)', () => {
    expect(isFetchableArticleUrl('pas une url')).toBe(true);
  });
});

describe('isBlockedArticleDomain', () => {
  it('bloque linkedin.com et ses sous-domaines (trop de risque d’homonyme)', () => {
    expect(isBlockedArticleDomain('https://www.linkedin.com/in/someone')).toBe(
      true,
    );
    expect(
      isBlockedArticleDomain(
        'https://uk.linkedin.com/company/auto-sportiva-limited',
      ),
    ).toBe(true);
    expect(isBlockedArticleDomain('https://fr.linkedin.com/company/x')).toBe(
      true,
    );
  });

  it('ne bloque pas un domaine de presse normal', () => {
    expect(isBlockedArticleDomain('https://journalauto.com/volvo')).toBe(
      false,
    );
  });

  it('ne bloque pas un domaine qui contient « linkedin » sans en être un sous-domaine', () => {
    expect(isBlockedArticleDomain('https://notlinkedin.com/x')).toBe(false);
  });

  it('considère une URL non parsable comme non bloquée (verify tranchera)', () => {
    expect(isBlockedArticleDomain('pas une url')).toBe(false);
  });
});
