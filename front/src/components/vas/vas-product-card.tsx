"use client";

import { Link } from "react-router-dom";
import { ChevronRightIcon } from "lucide-react";
import { Card } from "@/components/ui/card";
import { ScorePercentBadge } from "@/components/ui/score-percent-badge";
import type { ProductType } from "@comexposium_vas/graphql";
import { MoneyAmount } from "@/components/ui/money-amount";
import { useFormatMoney } from "@/hooks/use-format-money";
import { resolveProductPreviewUrl } from "@/lib/api-base";
import { useAppLocale } from "@/providers/locale-context";
import { productDisplayName } from "@/components/vas/product-display-name";
import { ScoredValueBar } from "@/components/vas/scored-value-bar";
import type { ProductFromExhibitorNavState } from "@/lib/nav-location-state";
import { useTranslation } from "react-i18next";

/** Champs produit attendus par la carte (catalogue VAS ou liste score exposant). */
export type VasCatalogProductCardFields = {
  id: string;
  code: string;
  nameFr: string;
  nameEn: string;
  // Non lus par la carte, mais exigés par le bouton panier (CartItemProduct) :
  // depuis graphql-codegen v6, un champ nullable est requis et non plus optionnel.
  descriptionFr: string | null;
  descriptionEn: string | null;
  basePrice: string;
  currency: string;
  type: ProductType;
  primaryImageUrl?: string | null;
  stockDisponible: number | null;
  /** Plafond Klipso par commande, borne du sélecteur de quantité du panier. */
  qteMaxi: number | null;
};

type VasProductCardProps = {
  product: VasCatalogProductCardFields;
  scoreRibbon?: {
    rank: number;
    score: number;
    maxScore: number;
    /** Pourcentage mock (ticket #8) — affiché avec avertissement. */
    mockScorePercent?: number;
  } | null;
  /** Contexte fiche exposant (fil d’Ariane sur la fiche produit). */
  productLinkState?: ProductFromExhibitorNavState | null;
};

function ScoreRibbon({
  rank,
  score,
  maxScore,
  mockScorePercent,
}: {
  rank: number;
  score: number;
  maxScore: number;
  mockScorePercent?: number;
}) {
  const scoreLabel = Number.isInteger(score) ? String(score) : score.toFixed(1);

  return (
    <div className="flex shrink-0 flex-row items-center gap-4 border-border border-r pr-3 sm:gap-6">
      <span className="shrink-0 self-center font-semibold text-foreground text-sm tabular-nums leading-none">
        {rank}.
      </span>
      <div className="flex w-[6rem] min-w-0 shrink-0 flex-col justify-center gap-1">
        <span className="text-end font-medium text-muted-foreground text-sm tabular-nums leading-none">
          {scoreLabel}
        </span>
        <ScoredValueBar score={score} maxScore={maxScore} />
      </div>
      {mockScorePercent != null ? (
        <ScorePercentBadge percent={mockScorePercent} />
      ) : null}
    </div>
  );
}

export function VasProductCard({
  product,
  scoreRibbon,
  productLinkState,
}: VasProductCardProps) {
  const { locale } = useAppLocale();
  const { format } = useFormatMoney();
  const { t } = useTranslation("vas");
  const title = productDisplayName(locale, product);
  const imgSrc = resolveProductPreviewUrl(product.primaryImageUrl);

  const priceLabel = format({
    value: product.basePrice,
    variant: "product",
    currency: product.currency,
  });
  const typeLabel = t(`catalog.productTypeLabels.${product.type}`);

  const ariaLabel = `${title}, ${typeLabel}, ${priceLabel}. ${t("catalog.openProductDetail")}`;

  return (
    <Link
      to={`/vas/${product.id}`}
      {...(productLinkState != null ? { state: productLinkState } : {})}
      aria-label={ariaLabel}
      className="group block rounded-xl outline-none ring-offset-background transition-colors hover:bg-accent/40 focus-visible:ring-2 focus-visible:ring-ring"
    >
      <Card className="flex flex-row items-center gap-3 py-3 pl-6 pr-3">
        {scoreRibbon ? (
          <ScoreRibbon
            rank={scoreRibbon.rank}
            score={scoreRibbon.score}
            maxScore={scoreRibbon.maxScore}
            mockScorePercent={scoreRibbon.mockScorePercent}
          />
        ) : null}

        <div
          className="relative size-20 shrink-0 overflow-hidden rounded-lg bg-muted"
          {...(imgSrc == null ? { "aria-hidden": true as const } : {})}
        >
          {imgSrc != null ? (
            <img
              src={imgSrc}
              alt=""
              className="size-full object-cover"
              loading="lazy"
            />
          ) : null}
        </div>

        <div className="flex min-w-0 flex-1 flex-col gap-1 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
          <div className="min-w-0 sm:flex-1">
            <p className="line-clamp-2 font-medium text-foreground text-sm leading-snug">
              {title}
            </p>
            <p className="text-muted-foreground text-xs">{typeLabel}</p>
          </div>
          <MoneyAmount
            value={product.basePrice}
            variant="product"
            currency={product.currency}
            className="shrink-0 font-medium text-foreground text-sm sm:self-center"
          />
        </div>

        <div
          className="flex shrink-0 items-center justify-center text-muted-foreground transition-colors group-hover:text-foreground"
          aria-hidden
        >
          <ChevronRightIcon className="size-5" />
        </div>
      </Card>
    </Link>
  );
}
