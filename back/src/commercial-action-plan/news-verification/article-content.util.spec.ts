import { extractTitle, extractExcerpt } from './article-content.util';

describe('extractTitle', () => {
  it('préfère og:title', () => {
    const html = `<meta property="og:title" content="HOYA lance MiYOSMART"><title>Site - Accueil</title>`;
    expect(extractTitle(html)).toBe('HOYA lance MiYOSMART');
  });

  it('retombe sur headline JSON-LD', () => {
    const html = `<script type="application/ld+json">{"headline":"Acquisition annoncée"}</script>`;
    expect(extractTitle(html)).toBe('Acquisition annoncée');
  });

  it('retombe sur <title> en dernier recours', () => {
    expect(extractTitle('<title>Nouveau flagship à Paris</title>')).toBe(
      'Nouveau flagship à Paris',
    );
  });

  it('retourne null si rien', () => {
    expect(extractTitle('<p>texte</p>')).toBeNull();
    expect(extractTitle(null)).toBeNull();
  });
});

describe('extractExcerpt', () => {
  it('retire scripts, styles et balises et compacte les espaces', () => {
    const html = `<style>.x{color:red}</style><script>var a=1</script><article><h1>Titre</h1><p>Première   phrase.</p></article>`;
    const excerpt = extractExcerpt(html);
    expect(excerpt).toContain('Titre');
    expect(excerpt).toContain('Première phrase.');
    expect(excerpt).not.toContain('color:red');
    expect(excerpt).not.toContain('var a=1');
  });

  it('préfixe avec la meta description si présente', () => {
    const html = `<meta name="description" content="Résumé éditorial."><body><p>Corps.</p></body>`;
    expect(extractExcerpt(html).startsWith('Résumé éditorial.')).toBe(true);
  });

  it('tronque à la longueur maximale', () => {
    const html = `<p>${'a'.repeat(5000)}</p>`;
    expect(extractExcerpt(html, 100).length).toBeLessThanOrEqual(100);
  });

  it('décode les entités HTML courantes', () => {
    expect(extractExcerpt('<p>Krys &amp; Co&nbsp;: l&#39;optique</p>')).toBe(
      "Krys & Co : l'optique",
    );
  });

  it('retourne une chaîne vide pour un HTML vide', () => {
    expect(extractExcerpt('')).toBe('');
    expect(extractExcerpt(null)).toBe('');
  });

  it('retire le chrome (nav, header, footer) et cible le contenu', () => {
    const html = `
      <header>Skip to main content WWD Account Log Out</header>
      <nav>Home News Business</nav>
      <article><p>Safilo a signé un accord avec Bollé Brands.</p></article>
      <footer>© 2026 WWD</footer>`;
    const excerpt = extractExcerpt(html);
    expect(excerpt).toBe('Safilo a signé un accord avec Bollé Brands.');
    expect(excerpt).not.toContain('Log Out');
    expect(excerpt).not.toContain('Home News Business');
    expect(excerpt).not.toContain('WWD');
  });

  it('garde le plus long <article> quand il y en a plusieurs (teasers liés)', () => {
    const html = `
      <article><p>Teaser court.</p></article>
      <article><p>Le corps réel de l'article, bien plus détaillé et long.</p></article>`;
    expect(extractExcerpt(html)).toContain('corps réel');
  });

  it('retire les barres de partage répétées', () => {
    const html = `<article><p>Share this article on Facebook Share this article on X VSP rachète Marcolin.</p></article>`;
    const excerpt = extractExcerpt(html);
    expect(excerpt).toContain('VSP rachète Marcolin.');
    expect(excerpt).not.toContain('Facebook');
  });

  it('retombe sur le corps entier si aucun conteneur principal', () => {
    expect(extractExcerpt('<body><p>Corps simple.</p></body>')).toBe(
      'Corps simple.',
    );
  });
});
