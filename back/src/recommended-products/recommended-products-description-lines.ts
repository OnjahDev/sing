export type RecommendedProductInput = {
  productId: string;
  score: number;
  nameFr: string;
  nameEn: string;
};

export type BuildRecommendedProductsDescriptionParams = {
  exhibitorCompanyName: string;
  salesRepEmail: string;
  products: RecommendedProductInput[];
  maxScore: number;
  locale?: 'fr' | 'en';
};

export type RecommendedProductDescriptionLine = {
  name: string;
  scoreLabel: string;
};

export type RecommendedProductsDescriptionContent = {
  locale: 'fr' | 'en';
  title: string;
  lines: RecommendedProductDescriptionLine[];
};

export function recommendedProductsSectionTitle(locale: 'fr' | 'en'): string {
  return locale === 'en' ? 'Recommended Products:' : 'Produits recommandés :';
}

export function formatRecommendationScoreLabel(
  locale: string,
  score: number,
  maxScore: number,
): string {
  const denom = maxScore > 0 ? maxScore : 1;
  const pct = Math.min(100, Math.max(0, (score / denom) * 100));
  const n = new Intl.NumberFormat(locale, {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  }).format(pct);
  return `${n}\u00A0%`;
}

/** Tri par score décroissant — source commune HTML / texte brut. */
export function buildRecommendedProductsDescriptionContent(
  params: BuildRecommendedProductsDescriptionParams,
): RecommendedProductsDescriptionContent {
  const locale = params.locale ?? 'fr';
  const sorted = [...params.products].sort((a, b) => b.score - a.score);

  return {
    locale,
    title: recommendedProductsSectionTitle(locale),
    lines: sorted.map((p) => {
      const name = locale === 'en' ? p.nameEn : p.nameFr;
      return {
        name,
        scoreLabel: formatRecommendationScoreLabel(
          locale,
          p.score,
          params.maxScore,
        ),
      };
    }),
  };
}
