"use client";

import { useTranslation } from "react-i18next";
import { RecommendedCardVariantRow } from "@/components/exhibitors/recommended-card-variant-row";
import {
  RecommendedGroupDescription,
  RecommendedGroupTitle,
} from "@/components/exhibitors/recommended-group-description";
import { RecommendedItemRankScoreColumn } from "@/components/exhibitors/recommended-item-card-header";
import { ProductCategoryBadge } from "@/components/exhibitors/product-category-badge";
import { productDescription } from "@/components/vas/product-display-name";
import type { VasCatalogGroupFieldsFragment } from "@comexposium_vas/graphql";
import { resolveApiAssetUrl, resolveProductPreviewUrl } from "@/lib/api-base";
import { parseMoneyAmount } from "@/lib/format-money";
import {
  recommendedCardIdentityColumnClassName,
  recommendedCardWideGridClassName,
} from "@/lib/recommended-card-layout";
import { cn } from "@/lib/utils";
import { useAppLocale } from "@/providers/locale-context";
import type { CartItemProduct } from "@/hooks/use-recommendation-cart";

type RecommendedGroupCardProps = {
  exhibitorId: string;
  rank: number;
  score: number;
  maxScore: number;
  showScore: boolean;
  sousFamille?: string | null;
  sousSousFamille?: string | null;
  group: VasCatalogGroupFieldsFragment;
  scoredProductIds: string[];
  productIdSet: Set<string>;
  onToggleProduct: (product: CartItemProduct) => void;
  itemHoverClassName?: string | null;
  variantLinkHoverClassName?: string | null;
  rankBadgeClassName?: string | null;
  /** Si false, le badge catégorie n’est pas affiché sur la carte (ex. regroupement par tag). */
  showCategoryBadge?: boolean;
};

function sortGroupVariantsByPrice(group: VasCatalogGroupFieldsFragment) {
  return [...group.products].sort(
    (a, b) => parseMoneyAmount(a.basePrice) - parseMoneyAmount(b.basePrice),
  );
}

export function RecommendedGroupCard({
  exhibitorId,
  rank,
  score,
  maxScore,
  showScore,
  sousFamille,
  sousSousFamille,
  group,
  scoredProductIds,
  productIdSet,
  onToggleProduct,
  itemHoverClassName,
  variantLinkHoverClassName,
  rankBadgeClassName,
  showCategoryBadge = true,
}: RecommendedGroupCardProps) {
  const { locale } = useAppLocale();
  const { t } = useTranslation(["exhibitors", "vas"]);

  const title = group.nameFr;
  const description = productDescription(locale, {
    descriptionFr: group.descriptionFr,
    descriptionEn: group.descriptionEn,
  });
  // N'affiche que les variantes effectivement recommandées (présentes dans la
  // génération de scores courante). On filtre sur la PRÉSENCE dans
  // `scoredProductIds`, pas sur la valeur du score : un best-seller peut avoir un
  // score 0 ou négatif tout en étant recommandé. Une variante hors stock / non
  // recommandée par le moteur en est absente et n'apparaît donc plus.
  // Repli défensif sur toutes les variantes si la liste scorée est vide.
  const sortedVariants = sortGroupVariantsByPrice(group);
  const scoredSet = new Set(scoredProductIds);
  const scoredVariants = sortedVariants.filter((variant) =>
    scoredSet.has(variant.id),
  );
  const variants =
    scoredVariants.length > 0 ? scoredVariants : sortedVariants;
  const imageUrl =
    group.image?.url != null
      ? resolveApiAssetUrl(group.image.url)
      : resolveProductPreviewUrl(variants[0]?.primaryImageUrl);

  return (
    <div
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
        rankBadgeTitle={t("exhibitors:detail.scoredProducts.rankBadgeTitle")}
        rankBadgeClassName={rankBadgeClassName}
      />
      <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-4 self-stretch border-border/60 border-l pl-6">
        <div
          className={cn(
            "flex min-h-0 flex-col gap-4",
            recommendedCardWideGridClassName,
          )}
        >
          <div className={recommendedCardIdentityColumnClassName}>
            {showCategoryBadge ? (
              <ProductCategoryBadge
                sousFamille={sousFamille}
                sousSousFamille={sousSousFamille}
                emptyLabel={t("exhibitors:detail.scoredProducts.categoryEmpty")}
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
                    variantLinkHoverClassName={variantLinkHoverClassName}
                  />
                ) : (
                  <RecommendedGroupTitle title={title} />
                )}
              </div>
            </div>
          </div>
          <ul className="flex w-full min-w-0 flex-col border-border/60 border-t pt-4 @min-[64rem]/exhibitor-main:border-t-0 @min-[64rem]/exhibitor-main:border-l @min-[64rem]/exhibitor-main:pt-0 @min-[64rem]/exhibitor-main:pl-6">
            {variants.map((variant, index) => (
              <RecommendedCardVariantRow
                key={variant.id}
                exhibitorId={exhibitorId}
                variant={variant}
                inCart={productIdSet.has(variant.id)}
                showTopBorder={index > 0}
                onToggleProduct={onToggleProduct}
                variantLinkHoverClassName={variantLinkHoverClassName}
              />
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
