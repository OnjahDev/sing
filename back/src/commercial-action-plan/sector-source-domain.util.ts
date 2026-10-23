/**
 * Domain helpers for the sector-source discovery (Brief 2).
 *
 * Reduces a result URL to its registrable domain (eTLD+1) so that, e.g.,
 * `https://news.acuite.fr/article/123` and `https://www.acuite.fr/` collapse to
 * the same `acuite.fr`. Tavily returns article URLs; discovery only stores the
 * root domain (later consumed as Tavily `include_domains`).
 *
 * Deliberately dependency-free (no `tldts`/`psl`): a small built-in set of
 * multi-label public suffixes covers the suffixes seen in this kind of source.
 */

/** Multi-label public suffixes we must not split on (keep eTLD+1 intact). */
const MULTI_LABEL_SUFFIXES = new Set([
  'co.uk',
  'org.uk',
  'gov.uk',
  'ac.uk',
  'me.uk',
  'com.au',
  'net.au',
  'org.au',
  'gov.au',
  'co.jp',
  'or.jp',
  'ne.jp',
  'go.jp',
  'com.br',
  'com.cn',
  'com.hk',
  'com.sg',
  'com.tw',
  'com.mx',
  'co.kr',
  'co.in',
  'co.za',
  'co.nz',
]);

/**
 * Registrable domain (eTLD+1) of a URL, lowercased and without `www.`, or `null`
 * if the URL is unparseable / has no host.
 */
export function toRegistrableDomain(
  url: string | null | undefined,
): string | null {
  if (!url) {
    return null;
  }
  let host: string;
  try {
    host = new URL(url.includes('://') ? url : `https://${url}`).hostname;
  } catch {
    return null;
  }
  host = host
    .replace(/^www\./i, '')
    .toLowerCase()
    .replace(/\.$/, '');
  const labels = host.split('.').filter(Boolean);
  if (labels.length <= 2) {
    return labels.join('.') || null;
  }
  const lastTwo = labels.slice(-2).join('.');
  if (MULTI_LABEL_SUFFIXES.has(lastTwo)) {
    return labels.slice(-3).join('.');
  }
  return lastTwo;
}
