"use client";

import { Link } from "react-router-dom";
import { ChevronRight, Circle } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import {
  productDescription,
  productDisplayName,
} from "@/components/vas/product-display-name";
import type { VasCatalogGroupFieldsFragment } from "@comexposium_vas/graphql";
import { resolveApiAssetUrl, resolveProductPreviewUrl } from "@/lib/api-base";
import { MoneyAmount } from "@/components/ui/money-amount";
import { useFormatMoney } from "@/hooks/use-format-money";
import { parseMoneyAmount } from "@/lib/format-money";
import { useAppLocale } from "@/providers/locale-context";

type VasCatalogGroupCardProps = {
  group: VasCatalogGroupFieldsFragment;
};

export function VasCatalogGroupCard({ group }: VasCatalogGroupCardProps) {
  const { locale } = useAppLocale();
  const { format } = useFormatMoney();
  const { t } = useTranslation("vas");

  const title = group.nameFr;
  const description = productDescription(locale, {
    descriptionFr: group.descriptionFr,
    descriptionEn: group.descriptionEn,
  });

  const imageUrl =
    group.image?.url != null
      ? resolveApiAssetUrl(group.image.url)
      : resolveProductPreviewUrl(group.products[0]?.primaryImageUrl);

  const variants = [...group.products].sort(
    (a, b) => parseMoneyAmount(a.basePrice) - parseMoneyAmount(b.basePrice),
  );

  return (
    <Card>
      <CardContent className="flex gap-4 p-4">
        <div
          className="relative size-24 shrink-0 overflow-hidden rounded-lg bg-muted"
          {...(imageUrl == null ? { "aria-hidden": true as const } : {})}
        >
          {imageUrl != null ? (
            <img src={imageUrl} alt="" className="size-full object-cover" loading="lazy" />
          ) : null}
        </div>
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <span className="font-semibold text-base leading-snug">{title}</span>
            <Badge>{t("catalog.tree.badgeGroup")}</Badge>
          </div>
          {description ? (
            <p className="line-clamp-3 text-muted-foreground text-sm">{description}</p>
          ) : null}
          <ul className="flex flex-col divide-y divide-border/60 border-border/60 border-t">
            {variants.map((variant) => {
              const name = productDisplayName(locale, variant);
              const priceLabel = format({
                value: variant.basePrice,
                variant: "product",
                currency: variant.currency,
              });
              return (
                <li key={variant.id}>
                  <Link
                    to={`/vas/${variant.id}`}
                    className="group/variant -mx-1 flex items-center gap-3 rounded-md px-1 py-2.5 outline-none transition-colors hover:bg-accent/50 focus-visible:ring-2 focus-visible:ring-ring"
                    aria-label={`${name}, ${priceLabel}. ${t("catalog.openProductDetail")}`}
                  >
                    <Circle
                      className="size-2 shrink-0 fill-muted-foreground text-muted-foreground"
                      aria-hidden
                    />
                    <span className="min-w-0 flex-1 truncate text-sm">{name}</span>
                    <MoneyAmount
                      value={variant.basePrice}
                      variant="product"
                      currency={variant.currency}
                      className="shrink-0 font-semibold text-sm"
                    />
                    <ChevronRight
                      className="size-4 shrink-0 text-muted-foreground transition-colors group-hover/variant:text-foreground"
                      aria-hidden
                    />
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      </CardContent>
    </Card>
  );
}
