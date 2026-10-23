import type { TFunction } from "i18next";
import { cn } from "@/lib/utils";

/**
 * Origine d’une recommandation produit (colonne CSV `Logique`, exposée par GraphQL en `logic`).
 *  - `achat_historique` : produit déjà acheté par l’exposant dans le passé.
 *  - `top_best_seller` / `top_5_best_seller` : best-seller VAS global ajouté par le pipeline.
 *  - `priorites_salon` : produits flaggés « priorité salon » dans la configuration catalogue.
 *  - `hors_salon` : produits pour communiquer autour du salon.
 *  - (vide) : aucune information.
 */
export type RecommendationReasonInfo = {
  label: string;
  badgeClassName: string;
};

/** Le pipeline CSV expose `top_best_seller` ; le code historique utilise `top_5_best_seller`. */
export function normalizeRecommendationLogicKey(logic: string): string {
  const trimmed = logic.trim();
  if (trimmed === "top_best_seller") {
    return "top_5_best_seller";
  }
  return trimmed;
}

/**
 * Style de badge aligné sur la palette des badges de rang
 * ([`rank-badge-styles`](front/src/lib/rank-badge-styles.ts)).
 */
function reasonBadgeClassName(logic: string): string {
  const base =
    "inline-flex items-center rounded-md border px-1.5 py-0.5 font-medium text-[11px]";
  if (logic === "achat_historique") {
    return cn(base, "border-primary/40 bg-primary/12 text-primary");
  }
  if (logic === "top_5_best_seller" || logic === "top_best_seller") {
    return cn(base, "border-chart-2/45 bg-chart-2/12 text-foreground");
  }
  if (logic === "priorites_salon") {
    return cn(base, "border-chart-4/45 bg-chart-4/12 text-foreground");
  }
  if (logic === "hors_salon") {
    return cn(base, "border-chart-3/45 bg-chart-3/12 text-foreground");
  }
  return cn(base, "border-border bg-muted/70 text-muted-foreground");
}

export function recommendationReasonInfo(
  logic: string,
  t: TFunction<"exhibitors">,
): RecommendationReasonInfo | null {
  if (logic === "achat_historique") {
    return {
      label: t("detail.scoredProducts.reason.historical"),
      badgeClassName: reasonBadgeClassName(logic),
    };
  }
  if (logic === "top_5_best_seller" || logic === "top_best_seller") {
    return {
      label: t("detail.scoredProducts.reason.bestSeller"),
      badgeClassName: reasonBadgeClassName(logic),
    };
  }
  if (logic === "priorites_salon") {
    return {
      label: t("detail.scoredProducts.reason.salonPriorities"),
      badgeClassName: reasonBadgeClassName(logic),
    };
  }
  if (logic === "hors_salon") {
    return {
      label: t("detail.scoredProducts.reason.horsSalon"),
      badgeClassName: reasonBadgeClassName(logic),
    };
  }
  return null;
}
