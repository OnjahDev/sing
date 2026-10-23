"use client";

import { useTranslation } from "react-i18next";
import { RecommendedGroupDescription } from "@/components/exhibitors/recommended-group-description";
import { RecommendedItemRankScoreColumn } from "@/components/exhibitors/recommended-item-card-header";
import { RecommendedProductCardActions } from "@/components/exhibitors/recommended-product-card-actions";
import { ProductCategoryBadge } from "@/components/exhibitors/product-category-badge";
import {
  productDescription,
  productDisplayName,
} from "@/components/vas/product-display-name";
import type { VasCatalogProductCardFields } from "@/components/vas/vas-product-card";
import { resolveProductPreviewUrl } from "@/lib/api-base";
import { recommendedProductScrollTargetId } from "@/lib/exhibitor-scroll-restore";
import {
  recommendedCardIdentityColumnClassName,
  recommendedProductCardActionsColumnClassName,
  recommendedProductCardWideGridClassName,
} from "@/lib/recommended-card-layout";
import { useExhibitorProductLink } from "@/hooks/use-exhibitor-product-link";
import { cn } from "@/lib/utils";
import { useAppLocale } from "@/providers/locale-context";
import type { CartItemProduct } from "@/hooks/use-recommendation-cart";

type RecommendedProductCardProps = {
  exhibitorId: string;
  rank: number;
  score: number;
  maxScore: number;
  showScore: boolean;
  sousFamille?: string | null;
  sousSousFamille?: string | null;
  product: VasCatalogProductCardFields & {
    descriptionFr?: string | null;
    descriptionEn?: string | null;
  };
  inCart: boolean;
  onToggleProduct: (product: CartItemProduct) => void;
  itemHoverClassName?: string | null;
  variantLinkHoverClassName?: string | null;
  rankBadgeClassName?: string | null;
  /** Si false, le badge catégorie n’est pas affiché sur la carte (ex. regroupement par tag). */
  showCategoryBadge?: boolean;
};

export function RecommendedProductCard({
  exhibitorId,
  rank,
  score,
  maxScore,
  showScore,
  sousFamille,
  sousSousFamille,
  product,
  inCart,
  onToggleProduct,
  itemHoverClassName,
  variantLinkHoverClassName,
  rankBadgeClassName,
  showCategoryBadge = true,
}: RecommendedProductCardProps) {
  const { locale } = useAppLocale();
  const { t } = useTranslation("exhibitors");
  const { getProductLinkProps } = useExhibitorProductLink(exhibitorId);

  const title = productDisplayName(locale, product);
  const description = productDescription(locale, product);
  const imageUrl = resolveProductPreviewUrl(product.primaryImageUrl);
  const productLink = getProductLinkProps(product.id);
  return (
    <div
      id={recommendedProductScrollTargetId(product.id)}
      className={cn(
        "flex min-w-0 items-center gap-4 px-4 py-4 transition-colors @min-[64rem]/exhibitor-main:items-start",
        itemHoverClassName ?? "hover:bg-muted/30",
      )}
    >
      <RecommendedItemRankScoreColumn
        rank={rank}
        score={score}
        maxScore={maxScore}
        showScore={showScore}
        rankBadgeTitle={t("detail.scoredProducts.rankBadgeTitle")}
        rankBadgeClassName={rankBadgeClassName}
      />
      <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-4 self-stretch border-border/60 border-l pl-6">
        <div
          className={cn(
            "flex min-h-0 flex-col gap-4",
            recommendedProductCardWideGridClassName,
          )}
        >
          <div
            className={cn(
              recommendedCardIdentityColumnClassName,
              "@min-[64rem]/exhibitor-main:self-start",
            )}
          >
            {showCategoryBadge ? (
              <ProductCategoryBadge
                sousFamille={sousFamille}
                sousSousFamille={sousSousFamille}
                emptyLabel={t("detail.scoredProducts.categoryEmpty")}
                className="shrink-0"
              />
            ) : null}
            <div className="flex items-center gap-4 @min-[64rem]/exhibitor-main:items-start">
              <div
                className="relative size-24 shrink-0 overflow-hidden rounded-lg bg-muted"
                {...(imageUrl == null ? { "aria-hidden": true as const } : {})}
              >
                {imageUrl != null ? (
                  <img
                    src={imageUrl}
                    alt=""
                    className="size-full object-cover"
                    loading="lazy"
                  />
                ) : null}
              </div>
              <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-2">
                {description ? (
                  <RecommendedGroupDescription
                    title={title}
                    description={description}
                    productTo={productLink.to}
                    productLinkState={productLink.state}
                    onProductLinkClick={productLink.onClick}
                    variantLinkHoverClassName={variantLinkHoverClassName}
                  />
                ) : (
                  <span className="font-semibold text-base leading-snug">
                    {title}
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className={recommendedProductCardActionsColumnClassName}>
            <RecommendedProductCardActions
              product={product}
              inCart={inCart}
              onToggleProduct={onToggleProduct}
            />
          </div>

          <ul className="flex w-full min-w-0 flex-col border-border/60 border-t pt-4 @min-[64rem]/exhibitor-main:hidden">
            <li className="flex min-w-0 justify-end py-2.5">
              <RecommendedProductCardActions
                product={product}
                inCart={inCart}
                onToggleProduct={onToggleProduct}
              />
            </li>
          </ul>
        </div>
      </div>
    </div>
  );
}
