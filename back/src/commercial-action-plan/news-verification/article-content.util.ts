/**
 * Extraction du titre et d'un extrait lisible d'un article, à partir du HTML.
 *
 * Sert la **Phase 2 (rédaction)** du pipeline Brief 2 : le rédacteur n'a plus accès
 * au web, il résume uniquement le contenu vérifié qu'on lui fournit. Le titre et
 * l'extrait sont donc tirés de la page déjà récupérée pour la vérification de date.
 *
 * Parsing volontairement sans dépendance (regex), suffisant pour produire une
 * matière première de résumé propre.
 */

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Cherche le `content` d'une balise `<meta>` (ordre d'attributs tolérant). */
function metaContent(
  html: string,
  attr: 'property' | 'name',
  value: string,
): string | null {
  const escaped = escapeRegExp(value);
  const patterns = [
    new RegExp(
      `<meta[^>]+${attr}=["']${escaped}["'][^>]*content=["']([^"']*)["']`,
      'i',
    ),
    new RegExp(
      `<meta[^>]+content=["']([^"']*)["'][^>]*${attr}=["']${escaped}["']`,
      'i',
    ),
  ];
  for (const pattern of patterns) {
    const match = pattern.exec(html);
    if (match?.[1]?.trim()) {
      return match[1].trim();
    }
  }
  return null;
}

/** Décode les quelques entités HTML les plus courantes. */
function decodeEntities(text: string): string {
  return text
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#0?39;|&apos;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>');
}

const DEFAULT_EXCERPT_MAX_CHARS = 2000;

/**
 * Isole le contenu principal de l'article : retire le « chrome » (scripts, styles,
 * `nav` / `header` / `footer` / `aside` / `form`) puis, si la page balise son corps
 * avec `<article>` ou `<main>`, ne garde que celui-ci (le plus long `<article>` si
 * plusieurs). Évite que menus, fils d'Ariane et barres de partage polluent l'extrait
 * servi au classifieur et au rédacteur. Repli sur le corps entier si rien n'est balisé.
 */
function stripToMainContent(html: string): string {
  const withoutChrome = html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<(nav|header|footer|aside|form)\b[\s\S]*?<\/\1>/gi, ' ');

  const articles = [
    ...withoutChrome.matchAll(/<article[^>]*>([\s\S]*?)<\/article>/gi),
  ].map((match) => match[1]);
  if (articles.length > 0) {
    return articles.reduce((longest, current) =>
      current.length > longest.length ? current : longest,
    );
  }
  const main = /<main[^>]*>([\s\S]*?)<\/main>/i.exec(withoutChrome);
  return main?.[1] ?? withoutChrome;
}

/** Retire le boilerplate textuel résiduel (barres de partage, « skip to content »). */
function removeBoilerplate(text: string): string {
  return text
    .replace(/share this (?:article|story)(?: on)?\s+\w+/gi, ' ')
    .replace(/print this article/gi, ' ')
    .replace(/skip to (?:main )?content/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Titre de l'article : `og:title`, puis `headline` JSON-LD, puis `<title>`.
 * Retourne `null` si rien n'est trouvable.
 */
export function extractTitle(html: string | null | undefined): string | null {
  if (!html) {
    return null;
  }
  const og = metaContent(html, 'property', 'og:title');
  if (og) {
    return og;
  }
  const jsonLd = /"headline"\s*:\s*"([^"]+)"/i.exec(html);
  if (jsonLd?.[1]?.trim()) {
    return decodeEntities(jsonLd[1].trim());
  }
  const title = /<title[^>]*>([^<]+)<\/title>/i.exec(html);
  if (title?.[1]?.trim()) {
    return decodeEntities(title[1].trim());
  }
  return null;
}

/**
 * Extrait lisible : texte visible débarrassé des scripts/styles/balises, espaces
 * compactés, tronqué à `maxChars`. Préfixé par la meta description si présente
 * (souvent un bon résumé éditorial).
 */
export function extractExcerpt(
  html: string | null | undefined,
  maxChars: number = DEFAULT_EXCERPT_MAX_CHARS,
): string {
  if (!html) {
    return '';
  }

  const description =
    metaContent(html, 'name', 'description') ??
    metaContent(html, 'property', 'og:description') ??
    '';

  const body = stripToMainContent(html).replace(/<[^>]+>/g, ' ');

  const text = removeBoilerplate(decodeEntities(`${description} ${body}`));

  return text.length > maxChars ? text.slice(0, maxChars).trimEnd() : text;
}
