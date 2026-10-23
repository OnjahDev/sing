"use client";

import { useEffect, useMemo } from "react";
import { useQuery } from "@apollo/client/react";
import { ExhibitorRecommendedItemsDocument } from "@comexposium_vas/graphql";
import type { ExhibitorRecommendedItemsQuery } from "@comexposium_vas/graphql";
import { useTranslation } from "react-i18next";
import { RecommendationCollapsibleSubsection } from "@/components/exhibitors/recommendation-collapsible-subsection";
import { RecommendedItemsGrid } from "@/components/exhibitors/recommended-items-grid";
import { useRecommendationSectionScrollSpy } from "@/hooks/use-recommendation-section-scroll-spy";
import type { ExhibitorScrollRestore } from "@/lib/exhibitor-scroll-restore";
import {
  recommendationSectionDomId,
  recommendationSectionItemHoverClassName,
  recommendationSectionRankBadgeClassName,
  recommendationSectionShowMoreButtonClassName,
  recommendationSectionVariantLinkHoverClassName,
} from "@/lib/recommendation-section-meta";
import {
  groupRecommendedItemsByOrigin,
  HISTORICAL_LOGIC_KEY,
  HORS_SALON_LOGIC_KEY,
  SALON_PRIORITIES_LOGIC_KEY,
  TOP_SELLER_LOGIC_KEY,
  logicShowsScoreColumn,
} from "@/lib/group-recommended-items-by-origin";
import type { CartItemProduct } from "@/hooks/use-recommendation-cart";
import { useVasBasketSections } from "@/providers/vas-basket-sections-context";
import { activeSessionId } from "@/lib/edition-defaults";

type RecommendedItem =
  ExhibitorRecommendedItemsQuery["exhibitorRecommendedItems"]["items"][number];

type RecommendedSection = {
  key: string;
  title: string;
  items: RecommendedItem[];
};

type ExhibitorRecommendedItemsListProps = {
  exhibitorId: string;
  productIdSet: Set<string>;
  onToggleProduct: (product: CartItemProduct) => void;
  scrollSpyEnabled?: boolean;
  scrollRestore?: ExhibitorScrollRestore | null;
};

function sectionDescriptionKey(
  sectionKey: string,
):
  | "detail.scoredProducts.sectionDescription.historical"
  | "detail.scoredProducts.sectionDescription.bestSeller"
  | "detail.scoredProducts.sectionDescription.salonPriorities"
  | "detail.scoredProducts.sectionDescription.horsSalon"
  | null {
  if (sectionKey === HISTORICAL_LOGIC_KEY) {
    return "detail.scoredProducts.sectionDescription.historical";
  }
  if (sectionKey === TOP_SELLER_LOGIC_KEY) {
    return "detail.scoredProducts.sectionDescription.bestSeller";
  }
  if (sectionKey === SALON_PRIORITIES_LOGIC_KEY) {
    return "detail.scoredProducts.sectionDescription.salonPriorities";
  }
  if (sectionKey === HORS_SALON_LOGIC_KEY) {
    return "detail.scoredProducts.sectionDescription.horsSalon";
  }
  return null;
}

function sectionEmptyKey(
  sectionKey: string,
): "detail.scoredProducts.sectionEmpty.salonPriorities" | null {
  if (sectionKey === SALON_PRIORITIES_LOGIC_KEY) {
    return "detail.scoredProducts.sectionEmpty.salonPriorities";
  }
  return null;
}

function findProductSectionKey(
  sections: RecommendedSection[],
  productId: string,
): string | null {
  for (const section of sections) {
    for (const item of section.items) {
      if (item.__typename === "ExhibitorRecommendedProductItem") {
        if (item.product.id === productId) {
          return section.key;
        }
      } else if (item.__typename === "ExhibitorRecommendedGroupItem") {
        if (item.group.products.some((variant) => variant.id === productId)) {
          return section.key;
        }
      }
    }
  }
  return null;
}

export function ExhibitorRecommendedItemsList({
  exhibitorId,
  productIdSet,
  onToggleProduct,
  scrollSpyEnabled = false,
  scrollRestore = null,
}: ExhibitorRecommendedItemsListProps) {
  const { t } = useTranslation("exhibitors");

  useRecommendationSectionScrollSpy(scrollSpyEnabled);
  const { isSectionOpen, setSectionOpen } = useVasBasketSections();

  const { data, error, loading } = useQuery(ExhibitorRecommendedItemsDocument, {
    variables: {
      sessionId: activeSessionId(),
      exhibitorId,
      search: null as string | null,
    },
  });

  const result = data?.exhibitorRecommendedItems;
  const items = useMemo(
    () => (result?.items ?? []) as RecommendedItem[],
    [result?.items],
  );
  const maxScore = result?.maxScore ?? 0;
  const sections = useMemo(
    () => groupRecommendedItemsByOrigin(items, t),
    [items, t],
  );

  useEffect(() => {
    if (!scrollRestore) {
      return;
    }

    const keysToOpen = new Set(scrollRestore.openSectionKeys);
    if (scrollRestore.productId && sections.length > 0) {
      const sectionKey = findProductSectionKey(
        sections,
        scrollRestore.productId,
      );
      if (sectionKey) {
        keysToOpen.add(sectionKey);
      }
    }

    for (const key of keysToOpen) {
      if (!isSectionOpen(key)) {
        setSectionOpen(key, true);
      }
    }
  }, [isSectionOpen, scrollRestore, sections, setSectionOpen]);

  if (error) {
    return (
      <p className="text-destructive text-sm">
        {t("detail.scoredProducts.error", { message: error.message })}
      </p>
    );
  }

  if (loading && !data) {
    return (
      <p className="text-muted-foreground text-sm">
        {t("detail.scoredProducts.loading")}
      </p>
    );
  }

  return (
    <div className="flex min-w-0 max-w-full flex-col gap-4">
      {sections.map((section) => {
        const descriptionKey = sectionDescriptionKey(section.key);
        const emptyKey = sectionEmptyKey(section.key);
        const sectionDescription = descriptionKey ? t(descriptionKey) : null;
        const itemHoverClassName = recommendationSectionItemHoverClassName(
          section.key,
        );
        const variantLinkHoverClassName =
          recommendationSectionVariantLinkHoverClassName(section.key);
        const sectionRankBadgeClassName = (rank: number) =>
          recommendationSectionRankBadgeClassName(section.key, rank);
        const showMoreButtonClassName =
          recommendationSectionShowMoreButtonClassName(section.key);

        return (
          <section
            key={section.key}
            id={recommendationSectionDomId(section.key)}
            data-recommendation-section={section.key}
            data-section-title={section.title}
            className="flex min-w-0 max-w-full flex-col scroll-mt-4"
          >
            <RecommendationCollapsibleSubsection
              sectionKey={section.key}
              title={section.title}
              description={sectionDescription}
              open={isSectionOpen(section.key)}
              onOpenChange={(open) => setSectionOpen(section.key, open)}
              variant="card"
              contentClassName="px-0 pt-0 pb-0"
            >
              {section.items.length === 0 ? (
                emptyKey ? (
                  <p className="px-4 py-3 text-muted-foreground text-sm">
                    {t(emptyKey)}
                  </p>
                ) : null
              ) : (
                <RecommendedItemsGrid
                  exhibitorId={exhibitorId}
                  items={section.items}
                  maxScore={maxScore}
                  showScore={logicShowsScoreColumn(section.key)}
                  productIdSet={productIdSet}
                  onToggleProduct={onToggleProduct}
                  itemHoverClassName={itemHoverClassName}
                  variantLinkHoverClassName={variantLinkHoverClassName}
                  sectionRankBadgeClassName={sectionRankBadgeClassName}
                  groupByPillar={section.key === SALON_PRIORITIES_LOGIC_KEY}
                  showMoreButtonClassName={showMoreButtonClassName}
                  ensureProductVisible={
                    scrollRestore?.productId &&
                    findProductSectionKey(sections, scrollRestore.productId) ===
                      section.key
                      ? scrollRestore.productId
                      : null
                  }
                />
              )}
            </RecommendationCollapsibleSubsection>
          </section>
        );
      })}
    </div>
  );
}
