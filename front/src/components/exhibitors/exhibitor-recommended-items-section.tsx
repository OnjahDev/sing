"use client";

import { ExhibitorVasBasketComposerSection } from "@/components/exhibitors/exhibitor-vas-basket-composer-section";
import type { CartItemProduct } from "@/hooks/use-recommendation-cart";
import type { ExhibitorScrollRestore } from "@/lib/exhibitor-scroll-restore";

type ExhibitorRecommendedItemsSectionProps = {
  exhibitorId: string;
  productIdSet: Set<string>;
  onToggleProduct: (product: CartItemProduct) => void;
  scrollSpyEnabled?: boolean;
  scrollRestore?: ExhibitorScrollRestore | null;
};

export function ExhibitorRecommendedItemsSection({
  exhibitorId,
  productIdSet,
  onToggleProduct,
  scrollSpyEnabled = false,
  scrollRestore = null,
}: ExhibitorRecommendedItemsSectionProps) {
  return (
    <div id="recommendations" className="min-w-0 max-w-full">
      <ExhibitorVasBasketComposerSection
        exhibitorId={exhibitorId}
        productIdSet={productIdSet}
        onToggleProduct={onToggleProduct}
        scrollSpyEnabled={scrollSpyEnabled}
        scrollRestore={scrollRestore}
      />
    </div>
  );
}
