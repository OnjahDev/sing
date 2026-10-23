/**
 * Nettoyage et canonicalisation des URLs d'articles avant citation dans le Brief 2.
 *
 * Implémente le garde-fou « nettoyage automatique des URLs » spécifié dans
 * `knowledge/prompts-kit.md` §6 (jamais implémenté jusqu'ici) : suppression des
 * paramètres de tracking et normalisation, afin que l'URL citée soit l'URL
 * canonique du média. Sert aussi de clé de déduplication des articles.
 */

/** Paramètres de query à supprimer (tracking / analytics / partage). */
const TRACKING_PARAM_EXACT = new Set([
  'fbclid',
  'gclid',
  'dclid',
  'gclsrc',
  'wbraid',
  'gbraid',
  'msclkid',
  'mc_cid',
  'mc_eid',
  'igshid',
  'ref',
  'ref_src',
  'ref_url',
  'source',
  'spm',
  'cmpid',
  'yclid',
  'twclid',
  'ttclid',
  '_hsenc',
  '_hsmi',
  'vero_id',
  'oly_anon_id',
  'oly_enc_id',
]);

/** Préfixes de paramètres de tracking à supprimer (toute clé commençant par). */
const TRACKING_PARAM_PREFIX = ['utm_', 'pk_', 'piwik_', 'matomo_', 'hsa_'];

function isTrackingParam(key: string): boolean {
  const lower = key.toLowerCase();
  if (TRACKING_PARAM_EXACT.has(lower)) {
    return true;
  }
  return TRACKING_PARAM_PREFIX.some((prefix) => lower.startsWith(prefix));
}

/**
 * Retourne l'URL canonique (sans tracking, sans fragment, hôte en minuscules,
 * sans slash final superflu) ou `null` si l'entrée n'est pas une URL http(s)
 * valide. L'ordre des paramètres non-tracking est préservé.
 */
export function canonicalizeUrl(raw: string | null | undefined): string | null {
  if (!raw) {
    return null;
  }

  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    return null;
  }

  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    return null;
  }

  url.hostname = url.hostname.toLowerCase();
  url.hash = '';

  const kept = new URLSearchParams();
  for (const [key, value] of url.searchParams.entries()) {
    if (!isTrackingParam(key)) {
      kept.append(key, value);
    }
  }
  url.search = kept.toString();

  if (url.pathname.length > 1 && url.pathname.endsWith('/')) {
    url.pathname = url.pathname.slice(0, -1);
  }

  return url.toString();
}
