import { normalizeForMatch } from './exhibitor-name-match.util';

/**
 * Garde-fou « ton » du Brief 2 : un article qui évoque un procès, un scandale ou une
 * difficulté financière/judiciaire du client n'a pas sa place dans un brief destiné à
 * outiller une vente, pas à critiquer le client. Contrairement au garde-fou nom
 * (fuzzy/Dice), la détection est en sous-chaîne EXACTE (normalisée, accent/casse
 * indifférents) : un faux négatif (mot-clé mal orthographié dans l'article) est
 * préférable à un faux positif qui écarterait un article légitime.
 */
export function containsNegativeKeyword(
  text: string,
  keywords: ReadonlyArray<string>,
): boolean {
  const normalizedText = normalizeForMatch(text);
  if (normalizedText.length === 0) {
    return false;
  }
  return keywords.some((keyword) => {
    const normalizedKeyword = normalizeForMatch(keyword);
    return (
      normalizedKeyword.length > 0 && normalizedText.includes(normalizedKeyword)
    );
  });
}
