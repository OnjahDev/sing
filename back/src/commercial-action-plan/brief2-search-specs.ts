import type { NewsSearchOptions } from './news-verification/news-search-provider';

/**
 * Construction des requêtes de recherche du Brief 2 — partagée entre le pipeline de
 * prod (`Brief2NewsPipelineService`) et les scripts de diagnostic, pour qu'un test
 * reflète exactement la stratégie réelle.
 *
 * Leçon du diagnostic 2026-06-16 : `topic=news` (index presse mainstream/anglo) ignore
 * la presse spécialisée optique/ophtalmo et la presse pro française — là où vivent
 * pourtant les actus des exposants du secteur. On combine donc :
 *   - 2 passes `news` (couverture mainstream, datée nativement) ;
 *   - 1 passe `general` (web large : newsrooms + presse spécialisée) ;
 *   - 1 passe `general` ciblée sur une allowlist de presse pro optique ;
 *   - 1 passe `general` ciblée sur le site officiel, si connu.
 * La précision reste assurée en aval (garde-fou nom + classifieur LLM).
 */

export type Brief2SearchSpec = {
  query: string;
  topic: NonNullable<NewsSearchOptions['topic']>;
  includeDomains?: string[];
};

/**
 * Tavily rejette toute requête de plus de 400 caractères (HTTP 400 « Query is too
 * long. Max query length is 400 characters. »). On reste sous cette limite.
 */
const TAVILY_MAX_QUERY_LENGTH = 400;

/**
 * Construit la requête d'enrichissement « nom + signaux » en restant sous la limite
 * Tavily : les mots-clés (rangés par priorité décroissante dans la config) sont ajoutés
 * un à un tant qu'ils tiennent dans le budget ; aucun mot-clé n'est tronqué en deux.
 */
function buildEnrichmentQuery(
  exhibitorName: string,
  keywords: string[],
  maxLength = TAVILY_MAX_QUERY_LENGTH,
): string {
  let query = exhibitorName;
  for (const keyword of keywords) {
    const candidate = `${query} ${keyword}`;
    if (candidate.length > maxLength) {
      break;
    }
    query = candidate;
  }
  return query;
}

/**
 * Presse spécialisée optique / ophtalmo, absente de l'index `news` de Tavily.
 * Validé sur le diagnostic : `acuite.fr` ramène les actus Novacel / Club OpticLibre,
 * `eyewire.news` / `eyesoneyecare.com` celles de NIDEK.
 *
 * En prod la presse pro est propre au salon (`ExpoSession.newsSearchDomains`) ; cette
 * constante n'est plus qu'une **fixture** pour les scripts de diagnostic du pilote optique.
 */
export const OPTICAL_TRADE_PRESS = [
  'acuite.fr',
  'frequenceoptic.fr',
  'eyewire.news',
  'eyesoneyecare.com',
  'ophthalmologytimes.com',
  'reviewofoptometry.com',
  'opticianonline.net',
];

/**
 * Configuration de recherche du Brief 2. Deux natures distinctes :
 *  - `tradePressDomains` (presse pro, passe #4) est **propre au salon** (chargé depuis
 *    `ExpoSession.newsSearchDomains`) ;
 *  - `enrichmentKeywords` (passe #2) est un **défaut global** chargé depuis
 *    `brief2-news-defaults.json` et injecté par le pipeline (mêmes mots pour tous).
 * Dans les deux cas, `undefined` ou liste vide désactive la passe (aucun repli implicite).
 */
export type Brief2SearchConfig = {
  tradePressDomains?: string[];
  enrichmentKeywords?: string[];
};

/** Domaine enregistrable d'une URL (sans `www.`), ou `null` si invalide. */
function domainFromUrl(url: string | null | undefined): string | null {
  if (!url) {
    return null;
  }
  try {
    const host = new URL(
      url.includes('://') ? url : `https://${url}`,
    ).hostname.replace(/^www\./i, '');
    return host.toLowerCase() || null;
  } catch {
    return null;
  }
}

/** Spécifie les requêtes de recherche pour un exposant (et son site officiel, si connu). */
export function buildBrief2SearchSpecs(
  exhibitorName: string,
  officialSiteUrl?: string,
  config?: Brief2SearchConfig,
): Brief2SearchSpec[] {
  // Pas de fallback implicite : une config absente ou vide désactive simplement la passe
  // concernée. La config pilote optique vit en base (backfill SILMO) ou est passée
  // explicitement par les scripts (`OPTICAL_PILOT_SEARCH_CONFIG`).
  const tradePressDomains = config?.tradePressDomains ?? [];
  const enrichmentKeywords = config?.enrichmentKeywords ?? [];

  // Mainstream daté (couvre les acteurs suivis par la presse business/eyewear).
  const specs: Brief2SearchSpec[] = [{ query: exhibitorName, topic: 'news' }];
  if (enrichmentKeywords.length > 0) {
    specs.push({
      query: buildEnrichmentQuery(exhibitorName, enrichmentKeywords),
      topic: 'news',
    });
  }
  // Recall élargi : web général → newsrooms + presse spécialisée.
  specs.push({ query: exhibitorName, topic: 'general' });
  // Recall chirurgical sur la presse pro du secteur (allowlist propre au salon).
  if (tradePressDomains.length > 0) {
    specs.push({
      query: exhibitorName,
      topic: 'general',
      includeDomains: tradePressDomains,
    });
  }
  const domain = domainFromUrl(officialSiteUrl);
  if (domain) {
    specs.push({
      query: exhibitorName,
      topic: 'general',
      includeDomains: [domain],
    });
  }
  return specs;
}
