"use client";

import { Link } from "react-router-dom";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardAction,
  CardDescription,
  CardFooter,
  CardHeader,
} from "@/components/ui/card";
import { MoneyAmount } from "@/components/ui/money-amount";
import { useFormatMoney } from "@/hooks/use-format-money";
import { resolveProductPreviewUrl } from "@/lib/api-base";
import { useAppLocale } from "@/providers/locale-context";
import { productDisplayName } from "@/components/vas/product-display-name";
import type { ProductFromExhibitorNavState } from "@/lib/nav-location-state";
import { useTranslation } from "react-i18next";
import { cn } from "@/lib/utils";
import type { VasCatalogProductCardFields } from "@/components/vas/vas-product-card";

type VasCatalogProductCardProps = {
  product: VasCatalogProductCardFields;
  productLinkState?: ProductFromExhibitorNavState | null;
};

export function VasCatalogProductCard({
  product,
  productLinkState,
}: VasCatalogProductCardProps) {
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
      className="group block h-full rounded-xl outline-none ring-offset-background transition-colors focus-visible:ring-2 focus-visible:ring-ring"
    >
      <Card className="relative flex h-full w-full flex-col overflow-hidden pt-0 pb-0 transition-[box-shadow] group-hover:shadow-md group-hover:ring-foreground/20">
        <div
          className="relative aspect-video w-full shrink-0 overflow-hidden bg-muted"
          {...(imgSrc == null ? { "aria-hidden": true as const } : {})}
        >
          {imgSrc != null ? (
            <>
              <div
                className="pointer-events-none absolute inset-0 z-30 bg-black/35 transition-colors duration-300 group-hover:bg-transparent"
                aria-hidden
              />
              <img
                src={imgSrc}
                alt=""
                className="relative z-20 aspect-video size-full object-cover brightness-[0.65] grayscale transition-[filter] duration-300 group-hover:brightness-100 group-hover:grayscale-0 dark:brightness-[0.45] dark:group-hover:brightness-100"
                loading="lazy"
              />
            </>
          ) : null}
        </div>

        <CardHeader className="relative z-40 gap-2 pb-2">
          <CardAction>
            <Badge variant="secondary">{typeLabel}</Badge>
          </CardAction>
          <CardDescription className="space-y-1.5 text-pretty">
            <span className="line-clamp-2 font-medium text-foreground text-base leading-snug">
              {title}
            </span>
            <MoneyAmount
              value={product.basePrice}
              variant="product"
              currency={product.currency}
              className="block font-medium text-muted-foreground text-sm"
            />
          </CardDescription>
        </CardHeader>

        <CardFooter className="mt-auto border-border/60 border-t !py-2">
          <div
            className={cn(
              buttonVariants({ variant: "default", size: "default" }),
              "w-full justify-center group-hover:bg-primary/90",
            )}
            aria-hidden
          >
            {t("catalog.viewProductCta")}
          </div>
        </CardFooter>
      </Card>
    </Link>
  );
}
