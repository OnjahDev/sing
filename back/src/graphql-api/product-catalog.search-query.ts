const MAX_TOKEN_LEN = 100;

/**
 * Construit un `tsquery` (config `simple`) où chaque mot est en préfixe (`'mot':*`),
 * reliés par `&`, pour utilisation avec `search_document @@ to_tsquery('simple', …)`.
 * Permet par ex. « kake » de matcher le lexème « kakemono ».
 *
 * Les caractères autres que lettres (Unicode), chiffres et tirets sont retirés par mot.
 * Retourne `null` si aucun mot exploitable.
 */
export function buildPrefixTsQuery(search: string): string | null {
  const tokens = search
    .trim()
    .split(/\s+/)
    .map((t) => t.normalize('NFKC'))
    .map((t) => t.replace(/\u2019/g, "'"))
    .map((t) => t.replace(/[^\p{L}\p{N}\-']/gu, ''))
    .map((t) => (t.length > MAX_TOKEN_LEN ? t.slice(0, MAX_TOKEN_LEN) : t))
    .filter((t) => t.length > 0);

  if (tokens.length === 0) {
    return null;
  }

  const parts = tokens.map((t) => {
    const escaped = t.replace(/'/g, "''");
    return `'${escaped}':*`;
  });
  return parts.join(' & ');
}
