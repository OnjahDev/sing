/**
 * Extraction de la date de publication d'un article à partir du HTML brut.
 *
 * Brique centrale du Jalon 1 : la date affichée dans le Brief 2 ne doit plus être
 * « devinée » par le LLM mais **lue dans les métadonnées de la page**. On teste,
 * dans l'ordre de fiabilité décroissante :
 *   1. JSON-LD `datePublished` (jamais `dateModified` : gonflerait la fraîcheur)
 *   2. `<meta property="article:published_time | og:article:published_time | article:published">`
 *   3. `<meta itemprop="datePublished">`
 *   4. `<meta name="date|pubdate|publishdate|publish-date|DC.date|parsely-pub-date|sailthru.date|cXenseParse:recs:publishtime">`
 *   5. `<time datetime="…">`
 *   6. date dans le chemin de l'URL (`url`) — ex. `/2026-01-28/`, `/2026/02/02/`.
 *
 * Parsing volontairement sans dépendance (regex + `Date.parse`) pour rester léger ;
 * suffisant pour les balises de date standardisées du web éditorial. Une date au millésime
 * aberrant (hors [2000, 2100]) est rejetée : on ne remonte que des dates plausibles, lues
 * dans la page (jamais devinées, jamais issues du seul moteur de recherche).
 */

export type PublishedDateSource =
  | 'json-ld'
  | 'meta:article:published_time'
  | 'meta:itemprop:datePublished'
  | 'meta:name:date'
  | 'time'
  | 'url';

export type ExtractedPublishedDate = {
  /** Date de publication normalisée en ISO 8601 (UTC). */
  iso: string;
  /** Provenance de la date (traçabilité + affichage « source : … » au commercial). */
  source: PublishedDateSource;
};

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Bornes de plausibilité d'une date d'article : hors de [2000, 2100] = parsing douteux. */
const MIN_PLAUSIBLE_YEAR = 2000;
const MAX_PLAUSIBLE_YEAR = 2100;

function toIsoOrNull(value: string | null | undefined): string | null {
  if (!value) {
    return null;
  }
  const trimmed = value.trim();
  if (!trimmed) {
    return null;
  }
  const ts = Date.parse(trimmed);
  if (Number.isNaN(ts)) {
    return null;
  }
  const date = new Date(ts);
  // Garde de plausibilité : une année aberrante (ex. nombre parsé par accident,
  // « 0001 », epoch) ne doit jamais être remontée comme date d'article.
  const year = date.getUTCFullYear();
  if (year < MIN_PLAUSIBLE_YEAR || year > MAX_PLAUSIBLE_YEAR) {
    return null;
  }
  return date.toISOString();
}

/**
 * Cherche le `content` d'une balise `<meta>` par attribut (`property` / `name` /
 * `itemprop`), en tolérant les deux ordres d'attributs (`attr` avant ou après
 * `content`).
 */
function metaContent(
  html: string,
  attr: 'property' | 'name' | 'itemprop',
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
    if (match?.[1]) {
      return match[1];
    }
  }
  return null;
}

function jsonLdDatePublished(html: string): string | null {
  const match = /"datePublished"\s*:\s*"([^"]+)"/i.exec(html);
  return match?.[1] ?? null;
}

function timeDatetime(html: string): string | null {
  const match = /<time[^>]+datetime=["']([^"']+)["']/i.exec(html);
  return match?.[1] ?? null;
}

/**
 * Date présente dans le chemin de l'URL (`/2026-01-28/`, `/2026/02/02/`). Une date
 * dans le slug d'un article EST sa date de publication — fiable et fréquent sur la
 * presse spécialisée (eyesoneyecare, manilatimes…) qui n'expose pas de date machine.
 * Retourne un ISO UTC (jour) ou `null`.
 */
function dateFromUrl(url: string | null | undefined): string | null {
  if (!url) {
    return null;
  }
  const match = /\/(\d{4})[-/](\d{2})[-/](\d{2})(?:[-/]|$)/.exec(url);
  if (!match) {
    return null;
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) {
    return null;
  }
  return new Date(Date.UTC(year, month - 1, day)).toISOString();
}

/**
 * Retourne la date de publication extraite du HTML (ISO + provenance), ou `null`
 * si aucune date fiable n'est trouvée. Une absence de date est un signal fort :
 * en aval, l'article sans date vérifiable doit être exclu du brief.
 */
export function extractPublishedDate(
  html: string | null | undefined,
  url?: string | null,
): ExtractedPublishedDate | null {
  if (!html) {
    return null;
  }

  const candidates: Array<[PublishedDateSource, string | null]> = [
    ['json-ld', jsonLdDatePublished(html)],
    [
      'meta:article:published_time',
      // `article:published_time` (OpenGraph) et ses variantes courantes (`og:` préfixé,
      // `article:published`) désignent toutes la date de publication.
      metaContent(html, 'property', 'article:published_time') ??
        metaContent(html, 'property', 'og:article:published_time') ??
        metaContent(html, 'property', 'article:published'),
    ],
    [
      'meta:itemprop:datePublished',
      metaContent(html, 'itemprop', 'datePublished'),
    ],
    [
      'meta:name:date',
      metaContent(html, 'name', 'date') ??
        metaContent(html, 'name', 'pubdate') ??
        metaContent(html, 'name', 'publishdate') ??
        metaContent(html, 'name', 'publish-date') ??
        metaContent(html, 'name', 'DC.date') ??
        // Métadonnées de date des CMS/plateformes éditoriales répandues.
        metaContent(html, 'name', 'parsely-pub-date') ??
        metaContent(html, 'name', 'sailthru.date') ??
        metaContent(html, 'name', 'cXenseParse:recs:publishtime'),
    ],
    ['time', timeDatetime(html)],
    // Dernier recours : date lisible dans le chemin de l'URL.
    ['url', dateFromUrl(url)],
  ];

  for (const [source, raw] of candidates) {
    const iso = toIsoOrNull(raw);
    if (iso) {
      return { iso, source };
    }
  }

  return null;
}
