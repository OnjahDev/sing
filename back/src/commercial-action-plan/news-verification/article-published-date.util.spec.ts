import { extractPublishedDate } from './article-published-date.util';

describe('extractPublishedDate', () => {
  it('extrait la date depuis le JSON-LD datePublished (priorité 1)', () => {
    const html = `<script type="application/ld+json">{"@type":"NewsArticle","datePublished":"2025-06-21T09:30:00+02:00"}</script>`;
    const result = extractPublishedDate(html);
    expect(result?.source).toBe('json-ld');
    expect(result?.iso).toBe('2025-06-21T07:30:00.000Z');
  });

  it('extrait la date depuis <meta property="article:published_time">', () => {
    const html = `<meta property="article:published_time" content="2025-06-21">`;
    const result = extractPublishedDate(html);
    expect(result?.source).toBe('meta:article:published_time');
    expect(result?.iso).toBe('2025-06-21T00:00:00.000Z');
  });

  it('tolère l’ordre inversé des attributs content/property', () => {
    const html = `<meta content="2025-03-01" property="article:published_time">`;
    expect(extractPublishedDate(html)?.iso).toBe('2025-03-01T00:00:00.000Z');
  });

  it('retombe sur <time datetime> quand aucune meta n’est présente', () => {
    const html = `<article><time datetime="2025-01-15">15 janvier</time></article>`;
    const result = extractPublishedDate(html);
    expect(result?.source).toBe('time');
    expect(result?.iso).toBe('2025-01-15T00:00:00.000Z');
  });

  it('respecte l’ordre de priorité (JSON-LD avant time)', () => {
    const html = `<time datetime="2020-01-01"></time><script type="application/ld+json">{"datePublished":"2025-06-21"}</script>`;
    expect(extractPublishedDate(html)?.source).toBe('json-ld');
  });

  it('extrait la date du chemin de l’URL (tiret) en dernier recours', () => {
    const result = extractPublishedDate(
      '<html><body>NIDEK launches Phantom</body></html>',
      'https://glance.eyesoneyecare.com/stories/2026-01-28/nidek-phantom',
    );
    expect(result?.source).toBe('url');
    expect(result?.iso).toBe('2026-01-28T00:00:00.000Z');
  });

  it('extrait la date du chemin de l’URL (slashes)', () => {
    const result = extractPublishedDate(
      '<p>x</p>',
      'https://www.manilatimes.net/2026/02/02/tmt/arctic-vision/2269406',
    );
    expect(result?.iso).toBe('2026-02-02T00:00:00.000Z');
  });

  it('privilégie les métadonnées machine sur la date d’URL', () => {
    const result = extractPublishedDate(
      '<meta property="article:published_time" content="2026-03-01">',
      'https://site.com/2020-01-01/vieux-slug',
    );
    expect(result?.source).toBe('meta:article:published_time');
    expect(result?.iso).toBe('2026-03-01T00:00:00.000Z');
  });

  it('ignore un faux positif de date d’URL invalide (mois 99)', () => {
    expect(
      extractPublishedDate('<p>x</p>', 'https://site.com/2026-99-99/x'),
    ).toBeNull();
  });

  it('retourne null si aucune date n’est trouvable', () => {
    expect(
      extractPublishedDate('<html><body>pas de date</body></html>'),
    ).toBeNull();
    expect(extractPublishedDate('')).toBeNull();
    expect(extractPublishedDate(null)).toBeNull();
    expect(extractPublishedDate(undefined)).toBeNull();
  });

  it('retourne null sur une date non parsable', () => {
    const html = `<meta property="article:published_time" content="bientôt">`;
    expect(extractPublishedDate(html)).toBeNull();
  });

  it('extrait la date depuis og:article:published_time', () => {
    const html = `<meta property="og:article:published_time" content="2026-04-17">`;
    const result = extractPublishedDate(html);
    expect(result?.source).toBe('meta:article:published_time');
    expect(result?.iso).toBe('2026-04-17T00:00:00.000Z');
  });

  it('extrait la date depuis les meta de CMS répandus (parsely / sailthru / publish-date)', () => {
    expect(
      extractPublishedDate(
        '<meta name="parsely-pub-date" content="2026-02-10">',
      )?.iso,
    ).toBe('2026-02-10T00:00:00.000Z');
    expect(
      extractPublishedDate('<meta name="sailthru.date" content="2026-02-11">')
        ?.iso,
    ).toBe('2026-02-11T00:00:00.000Z');
    expect(
      extractPublishedDate('<meta name="publish-date" content="2026-02-12">')
        ?.source,
    ).toBe('meta:name:date');
  });

  it('rejette une date au millésime aberrant (garde de plausibilité)', () => {
    // Année hors [2000, 2100] → parsing douteux, jamais remontée.
    expect(
      extractPublishedDate(
        '<meta property="article:published_time" content="0001-01-01">',
      ),
    ).toBeNull();
    expect(
      extractPublishedDate(
        '<script type="application/ld+json">{"datePublished":"1970-01-01T00:00:00Z"}</script>',
      ),
    ).toBeNull();
  });
});
