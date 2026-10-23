import {
  buildRecommendedProductsDescriptionContent,
  type BuildRecommendedProductsDescriptionParams,
  type RecommendedProductInput,
} from './recommended-products-description-lines';

export type {
  BuildRecommendedProductsDescriptionParams as BuildRecommendedProductsDescriptionHtmlParams,
  RecommendedProductInput,
};

function escapeHtml(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

export function buildRecommendedProductsDescriptionHtml(
  params: BuildRecommendedProductsDescriptionParams,
): string {
  const { title, lines } = buildRecommendedProductsDescriptionContent(params);
  const items = lines.map(
    (line) =>
      `<li>${escapeHtml(line.name)} (${escapeHtml(line.scoreLabel)})</li>`,
  );
  return `<p>${escapeHtml(title)}</p><ol>${items.join('')}</ol>`;
}
