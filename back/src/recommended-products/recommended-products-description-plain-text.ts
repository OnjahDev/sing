import {
  buildRecommendedProductsDescriptionContent,
  type BuildRecommendedProductsDescriptionParams,
} from './recommended-products-description-lines';

export type BuildRecommendedProductsDescriptionPlainTextParams =
  BuildRecommendedProductsDescriptionParams;

/**
 * Texte brut pour Salesforce Task.Description (Commentaires) — pas de balises HTML.
 */
export function buildRecommendedProductsDescriptionPlainText(
  params: BuildRecommendedProductsDescriptionPlainTextParams,
): string {
  const { title, lines } = buildRecommendedProductsDescriptionContent(params);
  const numbered = lines.map(
    (line, index) => `${index + 1}. ${line.name} (${line.scoreLabel})`,
  );
  return [title, ...numbered].join('\n');
}
