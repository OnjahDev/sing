"use client";

import { Fragment, useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import type { ExhibitorRecommendedItemsQuery } from "@comexposium_vas/graphql";
import { RecommendedGroupCard } from "@/components/exhibitors/recommended-group-card";
import { RecommendedProductCard } from "@/components/exhibitors/recommended-product-card";
import { Button } from "@/components/ui/button";
import type { CartItemProduct } from "@/hooks/use-recommendation-cart";
import { groupRecommendedItemsBySousFamille } from "@/lib/group-recommended-items-by-sous-famille";
import { objectiveTagClassName } from "@/lib/objective-tag-styles";
import { cn } from "@/lib/utils";

const RECOMMENDED_ITEMS_PAGE_SIZE = 3;
/** Nombre d’items visibles par défaut dans chaque pilier (Priorités du salon). */
const RECOMMENDED_ITEMS_PILLAR_INITIAL_VISIBLE = 1;

type RecommendedItem =
  ExhibitorRecommendedItemsQuery["exhibitorRecommendedItems"]["items"][number];

const recommendedItemsListClassName = "divide-y divide-border";

/** Empreinte stable : évite un reset quand le parent re-rend (ex. scroll spy breadcrumb). */
function recommendedItemsFingerprint(items: RecommendedItem[]): string {
  return items
    .map((item) => {
      if (item.__typename === "ExhibitorRecommendedGroupItem") {
        return `g:${item.group.id}:${item.rank}`;
      }
      return `p:${item.product.id}:${item.rank}`;
    })
    .join("|");
}

type RecommendedItemsGridProps = {
  exhibitorId: string;
  items: RecommendedItem[];
  maxScore: number;
  showScore: boolean;
  productIdSet: Set<string>;
  onToggleProduct: (product: CartItemProduct) => void;
  itemHoverClassName?: string | null;
  variantLinkHoverClassName?: string | null;
  sectionRankBadgeClassName?: (rank: number) => string | null;
  /** Regroupe par pilier catalogue (`sousFamille` : Business, Visibilité, …). */
  groupByPillar?: boolean;
  showMoreButtonClassName?: string | null;
  /** Affiche assez d’items pour rendre ce produit visible (restauration scroll). */
  ensureProductVisible?: string | null;
};

type RecommendedItemRowProps = {
  exhibitorId: string;
  item: RecommendedItem;
  maxScore: number;
  showScore: boolean;
  showCategoryBadge: boolean;
  productIdSet: Set<string>;
  onToggleProduct: (product: CartItemProduct) => void;
  itemHoverClassName?: string | null;
  variantLinkHoverClassName?: string | null;
  sectionRankBadgeClassName?: (rank: number) => string | null;
};

function RecommendedItemRow({
  exhibitorId,
  item,
  maxScore,
  showScore,
  showCategoryBadge,
  productIdSet,
  onToggleProduct,
  itemHoverClassName,
  variantLinkHoverClassName,
  sectionRankBadgeClassName,
}: RecommendedItemRowProps) {
  if (item.__typename === "ExhibitorRecommendedGroupItem") {
    return (
      <RecommendedGroupCard
        exhibitorId={exhibitorId}
        rank={item.rank}
        score={item.score}
        maxScore={maxScore}
        showScore={showScore}
        sousFamille={item.sousFamille}
        sousSousFamille={item.sousSousFamille}
        group={item.group}
        scoredProductIds={item.scoredProductIds}
        productIdSet={productIdSet}
        onToggleProduct={onToggleProduct}
        itemHoverClassName={itemHoverClassName}
        variantLinkHoverClassName={variantLinkHoverClassName}
        rankBadgeClassName={sectionRankBadgeClassName?.(item.rank)}
        showCategoryBadge={showCategoryBadge}
      />
    );
  }

  return (
    <RecommendedProductCard
      exhibitorId={exhibitorId}
      rank={item.rank}
      score={item.score}
      maxScore={maxScore}
      showScore={showScore}
      sousFamille={item.sousFamille}
      sousSousFamille={item.sousSousFamille}
      product={item.product}
      inCart={productIdSet.has(item.product.id)}
      onToggleProduct={onToggleProduct}
      itemHoverClassName={itemHoverClassName}
      variantLinkHoverClassName={variantLinkHoverClassName}
      rankBadgeClassName={sectionRankBadgeClassName?.(item.rank)}
      showCategoryBadge={showCategoryBadge}
    />
  );
}

function recommendedItemRowKey(item: RecommendedItem): string {
  if (item.__typename === "ExhibitorRecommendedGroupItem") {
    return `group-${item.group.id}-${item.rank}`;
  }
  return `product-${item.product.id}-${item.rank}`;
}

function itemContainsProduct(item: RecommendedItem, productId: string): boolean {
  if (item.__typename === "ExhibitorRecommendedGroupItem") {
    return item.group.products.some((variant) => variant.id === productId);
  }
  return item.product.id === productId;
}

function visibleCountForProductIndex(
  index: number,
  current: number,
  totalItems: number,
  initialVisible: number,
  pageSize: number,
): number {
  const needed = index + 1;
  if (needed <= current) {
    return current;
  }
  const firstPage = Math.max(initialVisible, pageSize);
  if (needed <= firstPage) {
    return Math.min(firstPage, totalItems);
  }
  const extra = needed - firstPage;
  const pages = Math.ceil(extra / pageSize);
  return Math.min(firstPage + pages * pageSize, totalItems);
}

type RecommendedPillarCategoryBadgeProps = {
  sousFamille: string | null;
  emptyLabel: string;
};

function RecommendedPillarCategoryBadge({
  sousFamille,
  emptyLabel,
}: RecommendedPillarCategoryBadgeProps) {
  const label = sousFamille?.trim() ?? "";
  if (!label) {
    return (
      <span className="text-muted-foreground text-xs">{emptyLabel}</span>
    );
  }
  return (
    <span
      className={cn(
        "inline-flex w-fit items-center whitespace-nowrap rounded-md border px-2.5 py-0.5 font-semibold text-xs",
        objectiveTagClassName(label),
      )}
      title={label}
    >
      {label}
    </span>
  );
}

type ShowMoreButtonProps = {
  label: string;
  className?: string | null;
  onClick: () => void;
};

function ShowMoreButton({ label, className, onClick }: ShowMoreButtonProps) {
  return (
    <div className="flex justify-center border-border border-t px-4 py-3">
      <Button
        type="button"
        variant="secondary"
        className={cn("px-8", className)}
        onClick={onClick}
      >
        {label}
      </Button>
    </div>
  );
}

type RecommendedItemsCategoryGroupProps = {
  exhibitorId: string;
  groupKey: string;
  sousFamille: string | null;
  items: RecommendedItem[];
  maxScore: number;
  showScore: boolean;
  productIdSet: Set<string>;
  onToggleProduct: (product: CartItemProduct) => void;
  itemHoverClassName?: string | null;
  variantLinkHoverClassName?: string | null;
  sectionRankBadgeClassName?: (rank: number) => string | null;
  showMoreButtonClassName?: string | null;
  ensureProductVisible?: string | null;
  emptyCategoryLabel: string;
  showMoreLabel: string;
  itemsFingerprint: string;
};

function RecommendedItemsCategoryGroup({
  exhibitorId,
  groupKey,
  sousFamille,
  items,
  maxScore,
  showScore,
  productIdSet,
  onToggleProduct,
  itemHoverClassName,
  variantLinkHoverClassName,
  sectionRankBadgeClassName,
  showMoreButtonClassName,
  ensureProductVisible,
  emptyCategoryLabel,
  showMoreLabel,
  itemsFingerprint,
}: RecommendedItemsCategoryGroupProps) {
  const [visibleCount, setVisibleCount] = useState(
    RECOMMENDED_ITEMS_PILLAR_INITIAL_VISIBLE,
  );

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- resets visible count when items or group change
    setVisibleCount(RECOMMENDED_ITEMS_PILLAR_INITIAL_VISIBLE);
  }, [itemsFingerprint, groupKey]);

  useEffect(() => {
    if (!ensureProductVisible) {
      return;
    }
    const index = items.findIndex((item) =>
      itemContainsProduct(item, ensureProductVisible),
    );
    if (index < 0) {
      return;
    }
    // eslint-disable-next-line react-hooks/set-state-in-effect -- expands visible count to reveal the targeted product
    setVisibleCount((current) =>
      visibleCountForProductIndex(
        index,
        current,
        items.length,
        RECOMMENDED_ITEMS_PILLAR_INITIAL_VISIBLE,
        RECOMMENDED_ITEMS_PAGE_SIZE,
      ),
    );
  }, [ensureProductVisible, items, itemsFingerprint, groupKey]);

  const visibleItems = items.slice(0, visibleCount);
  const hasMore = visibleCount < items.length;

  return (
    <Fragment key={groupKey}>
      <div className="px-4 py-3">
        <RecommendedPillarCategoryBadge
          sousFamille={sousFamille}
          emptyLabel={emptyCategoryLabel}
        />
      </div>
      {visibleItems.map((item) => (
        <RecommendedItemRow
          key={recommendedItemRowKey(item)}
          exhibitorId={exhibitorId}
          item={item}
          maxScore={maxScore}
          showScore={showScore}
          showCategoryBadge={false}
          productIdSet={productIdSet}
          onToggleProduct={onToggleProduct}
          itemHoverClassName={itemHoverClassName}
          variantLinkHoverClassName={variantLinkHoverClassName}
          sectionRankBadgeClassName={sectionRankBadgeClassName}
        />
      ))}
      {hasMore ? (
        <ShowMoreButton
          label={showMoreLabel}
          className={showMoreButtonClassName}
          onClick={() =>
            setVisibleCount((count) =>
              Math.min(count + RECOMMENDED_ITEMS_PAGE_SIZE, items.length),
            )
          }
        />
      ) : null}
    </Fragment>
  );
}

export function RecommendedItemsGrid({
  exhibitorId,
  items,
  maxScore,
  showScore,
  productIdSet,
  onToggleProduct,
  itemHoverClassName,
  variantLinkHoverClassName,
  sectionRankBadgeClassName,
  groupByPillar = false,
  showMoreButtonClassName = null,
  ensureProductVisible = null,
}: RecommendedItemsGridProps) {
  const { t } = useTranslation("exhibitors");
  const [visibleCount, setVisibleCount] = useState(RECOMMENDED_ITEMS_PAGE_SIZE);
  const itemsFingerprint = recommendedItemsFingerprint(items);

  const pillarGroups = useMemo(
    () => (groupByPillar ? groupRecommendedItemsBySousFamille(items) : null),
    [groupByPillar, items],
  );

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- resets visible count when the item list changes
    setVisibleCount(RECOMMENDED_ITEMS_PAGE_SIZE);
  }, [itemsFingerprint]);

  useEffect(() => {
    if (!ensureProductVisible || groupByPillar) {
      return;
    }
    const index = items.findIndex((item) =>
      itemContainsProduct(item, ensureProductVisible),
    );
    if (index < 0) {
      return;
    }
    // eslint-disable-next-line react-hooks/set-state-in-effect -- expands visible count to reveal the targeted product
    setVisibleCount((current) =>
      visibleCountForProductIndex(
        index,
        current,
        items.length,
        RECOMMENDED_ITEMS_PAGE_SIZE,
        RECOMMENDED_ITEMS_PAGE_SIZE,
      ),
    );
  }, [ensureProductVisible, groupByPillar, items, itemsFingerprint]);

  const emptyCategoryLabel = t("detail.scoredProducts.categoryOther");
  const showMoreLabel = t("detail.scoredProducts.showMore");

  if (pillarGroups != null) {
    return (
      <div className={recommendedItemsListClassName}>
        {pillarGroups.map((group) => (
          <RecommendedItemsCategoryGroup
            key={group.key}
            groupKey={group.key}
            sousFamille={group.sousFamille}
            items={group.items}
            exhibitorId={exhibitorId}
            maxScore={maxScore}
            showScore={showScore}
            productIdSet={productIdSet}
            onToggleProduct={onToggleProduct}
            itemHoverClassName={itemHoverClassName}
            variantLinkHoverClassName={variantLinkHoverClassName}
            sectionRankBadgeClassName={sectionRankBadgeClassName}
            showMoreButtonClassName={showMoreButtonClassName}
            ensureProductVisible={ensureProductVisible}
            emptyCategoryLabel={emptyCategoryLabel}
            showMoreLabel={showMoreLabel}
            itemsFingerprint={itemsFingerprint}
          />
        ))}
      </div>
    );
  }

  const visibleItems = items.slice(0, visibleCount);
  const hasMore = visibleCount < items.length;

  return (
    <div className="flex flex-col">
      <div className={recommendedItemsListClassName}>
        {visibleItems.map((item) => (
          <RecommendedItemRow
            key={recommendedItemRowKey(item)}
            exhibitorId={exhibitorId}
            item={item}
            maxScore={maxScore}
            showScore={showScore}
            showCategoryBadge
            productIdSet={productIdSet}
            onToggleProduct={onToggleProduct}
            itemHoverClassName={itemHoverClassName}
            variantLinkHoverClassName={variantLinkHoverClassName}
            sectionRankBadgeClassName={sectionRankBadgeClassName}
          />
        ))}
      </div>
      {hasMore ? (
        <ShowMoreButton
          label={showMoreLabel}
          className={showMoreButtonClassName}
          onClick={() =>
            setVisibleCount((count) =>
              Math.min(count + RECOMMENDED_ITEMS_PAGE_SIZE, items.length),
            )
          }
        />
      ) : null}
    </div>
  );
}
