import type { TFunction } from "i18next";
import type { AppLocale } from "@/providers/locale-context";
import { productDisplayName } from "@/components/vas/product-display-name";
import type {
  CartItemProduct,
  CartScoredMeta,
} from "@/hooks/use-recommendation-cart";

type ProductType = CartItemProduct["type"];

/** Libellé court de catégorie pour la ligne de méta du panier (maquette). */
export function cartItemCategoryLabel(
  type: ProductType,
  tVas: TFunction<"vas">,
): string {
  if (type === "SPONSORSHIP" || type === "MEDIA" || type === "STAND") {
    return tVas("catalog.cartCategory.visibility", { defaultValue: "Visibilité" });
  }
  return tVas("catalog.cartCategory.business", { defaultValue: "Business" });
}

export function normalizedAdequacyScore(score: number, maxScore: number): number {
  if (maxScore <= 0) {
    return Math.round(score);
  }
  return Math.round((score / maxScore) * 100);
}

export function cartItemMetaLine(params: {
  product: CartItemProduct;
  scored: CartScoredMeta | undefined;
  locale: AppLocale;
  t: TFunction<"exhibitors">;
  tVas: TFunction<"vas">;
}): string | null {
  const { product, scored, t, tVas } = params;
  const category = cartItemCategoryLabel(product.type, tVas);

  if (!scored) {
    return category;
  }

  const score100 = normalizedAdequacyScore(scored.score, scored.maxScore);
  const scoreLine = t("detail.cart.adequacyScore", { score: score100 });
  return t("detail.cart.itemMeta", {
    scoreLine,
    category,
    interpolation: { escapeValue: false },
  });
}

export function cartItemTitle(
  locale: AppLocale,
  product: CartItemProduct,
): string {
  return productDisplayName(locale, product);
}
