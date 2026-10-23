"use client";

import { Link } from "react-router-dom";
import { Circle } from "lucide-react";
import { useTranslation } from "react-i18next";
import { CartToggleIconButton } from "@/components/exhibitors/cart-toggle-icon-button";
import { KlipsoProductCode } from "@/components/exhibitors/klipso-product-code";
import { TruncatedTextWithTooltip } from "@/components/ui/truncated-text-with-tooltip";
import { productDisplayName } from "@/components/vas/product-display-name";
import type { VasCatalogProductCardFields } from "@/components/vas/vas-product-card";
import { MoneyAmount } from "@/components/ui/money-amount";
import { useFormatMoney } from "@/hooks/use-format-money";
import { useAppLocale } from "@/providers/locale-context";
import type { CartItemProduct } from "@/hooks/use-recommendation-cart";
import { recommendedProductScrollTargetId } from "@/lib/exhibitor-scroll-restore";
import { useExhibitorProductLink } from "@/hooks/use-exhibitor-product-link";
import { cn } from "@/lib/utils";

type RecommendedCardVariantRowProps = {
  exhibitorId: string;
  variant: VasCatalogProductCardFields;
  inCart: boolean;
  showTopBorder?: boolean;
  onToggleProduct: (product: CartItemProduct) => void;
  variantLinkHoverClassName?: string | null;
};

export function RecommendedCardVariantRow({
  exhibitorId,
  variant,
  inCart,
  showTopBorder = false,
  onToggleProduct,
  variantLinkHoverClassName,
}: RecommendedCardVariantRowProps) {
  const { locale } = useAppLocale();
  const { format } = useFormatMoney();
  const { t } = useTranslation(["exhibitors", "vas"]);
  const { getProductLinkProps } = useExhibitorProductLink(exhibitorId);
  const productLink = getProductLinkProps(variant.id);

  const name = productDisplayName(locale, variant);
  const klipsoCode = variant.code?.trim() ?? "";
  const priceLabel = format({
    value: variant.basePrice,
    variant: "product",
    currency: variant.currency,
  });

  return (
    <li
      id={recommendedProductScrollTargetId(variant.id)}
      className={cn("min-w-0", showTopBorder && "border-border/60 border-t")}
    >
      <div className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2 py-0">
        <Link
          to={productLink.to}
          state={productLink.state}
          onClick={productLink.onClick}
          className={cn(
            "group/variant flex min-w-0 items-center gap-2 rounded-md px-1 py-2.5 outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring",
            variantLinkHoverClassName ?? "hover:bg-muted/50",
          )}
          aria-label={`${name}${klipsoCode ? `, ${klipsoCode}` : ""}, ${priceLabel}. ${t("vas:catalog.openProductDetail")}`}
        >
          <Circle
            className="size-2 shrink-0 fill-muted-foreground text-muted-foreground"
            aria-hidden
          />
          <div className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-2 gap-y-0.5">
            <TruncatedTextWithTooltip text={name} className="min-w-0 text-sm" />
            <KlipsoProductCode code={variant.code} />
          </div>
        </Link>
        <div className="flex shrink-0 items-center justify-end gap-2">
          <MoneyAmount
            value={variant.basePrice}
            variant="product"
            currency={variant.currency}
            className="font-semibold text-sm"
          />
          <CartToggleIconButton
            product={variant}
            inCart={inCart}
            onToggleProduct={onToggleProduct}
          />
        </div>
      </div>
    </li>
  );
}
