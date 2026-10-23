/**
 * Détection de la présence de l'exposant dans un article (garde-fou §6 « fuzzy nom »).
 *
 * Règle le problème de **pertinence / homonyme** : la recherche par mot-clé ramène
 * des actus du secteur (concurrents, sujets génériques) qui ne parlent PAS de
 * l'exposant. On ne retient un article que si le **cœur de marque** de l'exposant y
 * apparaît (sous-chaîne exacte, ou proximité Dice ≥ 0,85 pour absorber les variantes).
 */

// Les stopwords ne sont plus codés ici : le socle universel vit dans
// `brief2-news-defaults.json` (`universalNameStopwords`) et l'appelant fournit l'union
// « socle ∪ ajouts du salon » (`ExpoSession.newsNameStopwords`). Sans `stopwords` fourni,
// aucun mot n'est filtré.
const MIN_TOKEN_LENGTH = 3;
const DEFAULT_THRESHOLD = 0.85;

/** Minuscule, sans accents, ponctuation → espaces, espaces compactés. */
export function normalizeForMatch(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .replace(/\s+/g, ' ');
}

/**
 * Cœur de marque : tokens significatifs du nom (hors mots génériques). Repli sur
 * tous les tokens si le nom n'est composé que de mots génériques.
 */
export function significantNameTokens(
  name: string,
  stopwords: ReadonlySet<string> = new Set<string>(),
): string[] {
  const tokens = normalizeForMatch(name)
    .split(' ')
    .filter((token) => token.length >= MIN_TOKEN_LENGTH);
  const significant = tokens.filter((token) => !stopwords.has(token));
  return significant.length > 0 ? significant : tokens;
}

function bigrams(value: string): Map<string, number> {
  const map = new Map<string, number>();
  for (let i = 0; i < value.length - 1; i++) {
    const gram = value.slice(i, i + 2);
    map.set(gram, (map.get(gram) ?? 0) + 1);
  }
  return map;
}

/** Coefficient de Sørensen-Dice (bigrammes) entre deux chaînes. */
export function diceCoefficient(a: string, b: string): number {
  if (a.length < 2 || b.length < 2) {
    return a === b ? 1 : 0;
  }
  const aGrams = bigrams(a);
  const bGrams = bigrams(b);
  let overlap = 0;
  for (const [gram, count] of aGrams) {
    const bCount = bGrams.get(gram);
    if (bCount) {
      overlap += Math.min(count, bCount);
    }
  }
  return (2 * overlap) / (a.length - 1 + (b.length - 1));
}

/**
 * Vrai si l'exposant apparaît dans le texte : au moins un token significatif du
 * nom y figure en sous-chaîne, ou s'en approche (Dice ≥ `threshold`) d'un mot.
 */
export function exhibitorNameMatches(
  name: string,
  text: string,
  threshold: number = DEFAULT_THRESHOLD,
  stopwords?: ReadonlySet<string>,
): boolean {
  const tokens = significantNameTokens(name, stopwords);
  if (tokens.length === 0) {
    return false;
  }

  const normalizedText = normalizeForMatch(text);
  if (normalizedText.length === 0) {
    return false;
  }
  const words = normalizedText.split(' ');

  for (const token of tokens) {
    if (normalizedText.includes(token)) {
      return true;
    }
    for (const word of words) {
      if (diceCoefficient(token, word) >= threshold) {
        return true;
      }
    }
  }
  return false;
}
