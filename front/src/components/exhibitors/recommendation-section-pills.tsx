"use client";

import { useTranslation } from "react-i18next";
import {
  ALL_PRODUCTS_SECTION_KEY,
  recommendationSectionPillClassName,
} from "@/lib/recommendation-section-meta";
import {
  HISTORICAL_LOGIC_KEY,
  HORS_SALON_LOGIC_KEY,
  SALON_PRIORITIES_LOGIC_KEY,
  TOP_SELLER_LOGIC_KEY,
} from "@/lib/group-recommended-items-by-origin";
import { useVasBasketSections } from "@/providers/vas-basket-sections-context";
import { useExhibitorDetailScrollOptional } from "@/providers/exhibitor-detail-scroll-provider";
import { cn } from "@/lib/utils";

const PILL_KEYS = [
  HISTORICAL_LOGIC_KEY,
  TOP_SELLER_LOGIC_KEY,
  SALON_PRIORITIES_LOGIC_KEY,
  HORS_SALON_LOGIC_KEY,
  ALL_PRODUCTS_SECTION_KEY,
] as const;

const REASON_KEY_BY_LOGIC: Record<
  (typeof PILL_KEYS)[number],
  | "detail.scoredProducts.reason.historical"
  | "detail.scoredProducts.reason.bestSeller"
  | "detail.scoredProducts.reason.salonPriorities"
  | "detail.scoredProducts.reason.horsSalon"
  | "detail.scoredProducts.reason.allProducts"
> = {
  [HISTORICAL_LOGIC_KEY]: "detail.scoredProducts.reason.historical",
  [TOP_SELLER_LOGIC_KEY]: "detail.scoredProducts.reason.bestSeller",
  [SALON_PRIORITIES_LOGIC_KEY]: "detail.scoredProducts.reason.salonPriorities",
  [HORS_SALON_LOGIC_KEY]: "detail.scoredProducts.reason.horsSalon",
  [ALL_PRODUCTS_SECTION_KEY]: "detail.scoredProducts.reason.allProducts",
};

type RecommendationSectionPillsProps = {
  className?: string;
};

export function RecommendationSectionPills({
  className,
}: RecommendationSectionPillsProps) {
  const { t } = useTranslation("exhibitors");
  const scrollContext = useExhibitorDetailScrollOptional();
  const sectionsContext = useVasBasketSections();
  const activeKey = scrollContext?.activeRecommendationSection?.key ?? null;

  return (
    <nav
      className={cn("flex flex-wrap gap-2", className)}
      aria-label={t("detail.vasBasketComposer.pillsAria")}
    >
      {PILL_KEYS.map((key) => {
        const label = t(REASON_KEY_BY_LOGIC[key]);
        const isActive = activeKey === key;

        return (
          <button
            key={key}
            type="button"
            className={cn(
              "inline-flex cursor-pointer items-center rounded-full border px-3 py-1.5 font-medium text-xs transition-colors",
              recommendationSectionPillClassName(key, isActive),
            )}
            aria-current={isActive ? "true" : undefined}
            onClick={() => sectionsContext.activateSection(key)}
          >
            {label}
          </button>
        );
      })}
    </nav>
  );
}
