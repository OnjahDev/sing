"use client";

import { useTranslation } from "react-i18next";
import { RecommendationCollapsibleSubsection } from "@/components/exhibitors/recommendation-collapsible-subsection";
import { VasCatalogV2 } from "@/components/vas/catalog-v2/vas-catalog-v2";
import type { CartItemProduct } from "@/hooks/use-recommendation-cart";
import {
  ALL_PRODUCTS_SECTION_KEY,
  recommendationSectionDomId,
} from "@/lib/recommendation-section-meta";
import { useVasBasketSections } from "@/providers/vas-basket-sections-context";

type ExhibitorAllProductsSectionProps = {
  productIdSet: Set<string>;
  onToggleProduct: (product: CartItemProduct) => void;
};

/** Sous-section « Tous les produits » : reprend le catalogue VAS complet (@/components/vas/catalog-v2). */
export function ExhibitorAllProductsSection({
  productIdSet,
  onToggleProduct,
}: ExhibitorAllProductsSectionProps) {
  const { t } = useTranslation("exhibitors");
  const { isSectionOpen, setSectionOpen } = useVasBasketSections();
  const title = t("detail.scoredProducts.reason.allProducts");

  return (
    <section
      id={recommendationSectionDomId(ALL_PRODUCTS_SECTION_KEY)}
      data-recommendation-section={ALL_PRODUCTS_SECTION_KEY}
      data-section-title={title}
      className="flex min-w-0 max-w-full flex-col scroll-mt-4"
    >
      <RecommendationCollapsibleSubsection
        sectionKey={ALL_PRODUCTS_SECTION_KEY}
        title={title}
        description={t("detail.scoredProducts.sectionDescription.allProducts")}
        open={isSectionOpen(ALL_PRODUCTS_SECTION_KEY)}
        onOpenChange={(open) => setSectionOpen(ALL_PRODUCTS_SECTION_KEY, open)}
        variant="card"
        contentClassName="px-3 pt-3 pb-3"
      >
        <VasCatalogV2
          hideHeader
          productIdSet={productIdSet}
          onToggleProduct={onToggleProduct}
        />
      </RecommendationCollapsibleSubsection>
    </section>
  );
}
