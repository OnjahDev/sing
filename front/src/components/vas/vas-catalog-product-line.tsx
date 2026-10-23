"use client";

import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import {
  productDescription,
  productDisplayName,
} from "@/components/vas/product-display-name";
import type { VasCatalogProductCardFields } from "@/components/vas/vas-product-card";
import { MoneyAmount } from "@/components/ui/money-amount";
import { useFormatMoney } from "@/hooks/use-format-money";
import { resolveProductPreviewUrl } from "@/lib/api-base";
import { useAppLocale } from "@/providers/locale-context";
import { cn } from "@/lib/utils";

type VasCatalogProductLineProps = {
  product: VasCatalogProductCardFields & {
    descriptionFr?: string | null;
    descriptionEn?: string | null;
  };
  className?: string;
};

export function VasCatalogProductLine({ product, className }: VasCatalogProductLineProps) {
  const { locale } = useAppLocale();
  const { format } = useFormatMoney();
  const { t } = useTranslation("vas");
  const title = productDisplayName(locale, product);
  const description = productDescription(locale, product);
  const imgSrc = resolveProductPreviewUrl(product.primaryImageUrl);
  const priceLabel = format({
    value: product.basePrice,
    variant: "product",
    currency: product.currency,
  });

  return (
    <Link
      to={`/vas/${product.id}`}
      className={cn(
        "group block rounded-xl outline-none ring-offset-background focus-visible:ring-2 focus-visible:ring-ring",
        className,
      )}
      aria-label={`${title}, ${priceLabel}`}
    >
      <Card className="transition-shadow group-hover:shadow-md">
        <CardContent className="flex gap-4 p-4">
          <div
            className="relative size-24 shrink-0 overflow-hidden rounded-lg bg-muted"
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
          <div className="flex min-w-0 flex-1 flex-col gap-2">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <span className="font-semibold text-base leading-snug">{title}</span>
              <Badge variant="secondary">{t("catalog.tree.badgeProduct")}</Badge>
            </div>
            {description ? (
              <p className="line-clamp-2 text-muted-foreground text-sm">{description}</p>
            ) : null}
            <div className="mt-auto flex justify-between border-border/60 border-t pt-2 text-sm">
              <span className="text-muted-foreground">{t("catalog.tree.priceLabel")}</span>
              <MoneyAmount
                value={product.basePrice}
                variant="product"
                currency={product.currency}
                className="font-semibold"
              />
            </div>
          </div>
        </CardContent>
      </Card>
    </Link>
  );
}
