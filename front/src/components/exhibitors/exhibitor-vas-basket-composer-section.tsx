"use client";

import { ExhibitorAllProductsSection } from "@/components/exhibitors/exhibitor-all-products-section";
import { ExhibitorParticipationObjectiveSubsection } from "@/components/exhibitors/exhibitor-participation-objective-section";
import { ExhibitorRecommendedItemsList } from "@/components/exhibitors/exhibitor-recommended-items-list";
import { RecommendationSectionHeader } from "@/components/exhibitors/recommendation-section-header";
import { RecommendationSectionPills } from "@/components/exhibitors/recommendation-section-pills";
import {
  VAS_BASKET_COMPOSER_SECTION_KEY,
  recommendationSectionDomId,
} from "@/lib/recommendation-section-meta";
import { VasBasketSectionsProvider } from "@/providers/vas-basket-sections-context";
import type { CartItemProduct } from "@/hooks/use-recommendation-cart";
import type { ExhibitorScrollRestore } from "@/lib/exhibitor-scroll-restore";
import { useTranslation } from "react-i18next";

type ExhibitorVasBasketComposerSectionProps = {
  exhibitorId: string;
  productIdSet: Set<string>;
  onToggleProduct: (product: CartItemProduct) => void;
  scrollSpyEnabled?: boolean;
  scrollRestore?: ExhibitorScrollRestore | null;
};

function ExhibitorVasBasketComposerSectionContent({
  exhibitorId,
  productIdSet,
  onToggleProduct,
  scrollSpyEnabled = false,
  scrollRestore = null,
}: ExhibitorVasBasketComposerSectionProps) {
  const { t } = useTranslation("exhibitors");

  return (
    <div
      id={recommendationSectionDomId(VAS_BASKET_COMPOSER_SECTION_KEY)}
      className="flex min-w-0 max-w-full flex-col scroll-mt-4"
    >
      <RecommendationSectionHeader
        sectionKey={VAS_BASKET_COMPOSER_SECTION_KEY}
        title={t("detail.vasBasketComposer.sectionTitle")}
        subtitle={
          <ExhibitorParticipationObjectiveSubsection exhibitorId={exhibitorId} />
        }
        size="section"
        className="mb-0 [&_h3]:text-xl md:[&_h3]:text-2xl"
      />

      <RecommendationSectionPills className="mt-4" />

      <div className="mt-5 flex flex-col gap-4">
        <ExhibitorRecommendedItemsList
          exhibitorId={exhibitorId}
          productIdSet={productIdSet}
          onToggleProduct={onToggleProduct}
          scrollSpyEnabled={scrollSpyEnabled}
          scrollRestore={scrollRestore}
        />
        <ExhibitorAllProductsSection
          productIdSet={productIdSet}
          onToggleProduct={onToggleProduct}
        />
      </div>
    </div>
  );
}

export function ExhibitorVasBasketComposerSection(
  props: ExhibitorVasBasketComposerSectionProps,
) {
  return (
    <VasBasketSectionsProvider scrollRestore={props.scrollRestore}>
      <ExhibitorVasBasketComposerSectionContent {...props} />
    </VasBasketSectionsProvider>
  );
}
