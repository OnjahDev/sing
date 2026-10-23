import {
  buildBrief2WriteUserPrompt,
  buildNoSignalsBrief2,
  formatVerifiedArticles,
} from './brief2-write-prompt.builder';
import type { VerifiedArticle } from './news-verification/news-verification.service';

function article(overrides: Partial<VerifiedArticle> = {}): VerifiedArticle {
  return {
    url: 'https://www.acuite.fr/article-1',
    finalUrl: 'https://www.acuite.fr/article-1',
    publishedIso: '2026-05-01T00:00:00.000Z',
    dateSource: 'meta:article:published_time',
    title: 'HOYA lance MiYOSMART iQ Lite',
    excerpt: 'HOYA présente une nouvelle déclinaison de son verre de myopie.',
    ...overrides,
  };
}

describe('formatVerifiedArticles', () => {
  it('expose la date vérifiée (fait foi) et l’URL de chaque article', () => {
    const block = formatVerifiedArticles([article()]);
    expect(block).toContain('2026-05-01');
    expect(block).toContain('fait foi');
    expect(block).toContain('https://www.acuite.fr/article-1');
  });

  it('numérote tous les articles fournis', () => {
    const block = formatVerifiedArticles([
      article({ url: 'https://a.fr/1' }),
      article({ url: 'https://a.fr/2' }),
    ]);
    expect(block).toContain('Article 1');
    expect(block).toContain('Article 2');
    expect(block).toContain('https://a.fr/1');
    expect(block).toContain('https://a.fr/2');
  });
});

describe('buildBrief2WriteUserPrompt', () => {
  it('reprend les consignes éditoriales puis ajoute le contrat JSON', () => {
    const prompt = buildBrief2WriteUserPrompt(
      'CONSIGNES ÉDITORIALES + articles',
      'fr-FR',
    );
    expect(prompt).toContain('CONSIGNES ÉDITORIALES + articles');
    expect(prompt).toContain('"schemaVersion"');
    expect(prompt).toContain('"locale": "fr-FR"');
    expect(prompt).toContain('"brief2"');
  });

  it('reflète la locale demandée dans le contrat', () => {
    expect(buildBrief2WriteUserPrompt('x', 'en-GB')).toContain(
      '"locale": "en-GB"',
    );
  });
});

describe('buildNoSignalsBrief2', () => {
  it('retourne un message localisé', () => {
    expect(buildNoSignalsBrief2('fr-FR')).toMatch(/Peu de signaux/);
    expect(buildNoSignalsBrief2('en-GB')).toMatch(/Few public signals/);
  });
});
