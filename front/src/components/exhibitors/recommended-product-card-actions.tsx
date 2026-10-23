"use client";

import { CartToggleIconButton } from "@/components/exhibitors/cart-toggle-icon-button";
import { KlipsoProductCode } from "@/components/exhibitors/klipso-product-code";
import type { VasCatalogProductCardFields } from "@/components/vas/vas-product-card";
import { MoneyAmount } from "@/components/ui/money-amount";
import type { CartItemProduct } from "@/hooks/use-recommendation-cart";

type RecommendedProductCardActionsProps = {
  product: VasCatalogProductCardFields;
  inCart: boolean;
  onToggleProduct: (product: CartItemProduct) => void;
};

export function RecommendedProductCardActions({
  product,
  inCart,
  onToggleProduct,
}: RecommendedProductCardActionsProps) {
  return (
    <div className="flex w-full min-w-0 shrink-0 flex-row items-center justify-end gap-2">
      <KlipsoProductCode code={product.code} />
      <MoneyAmount
        value={product.basePrice}
        variant="product"
        currency={product.currency}
        className="font-semibold text-sm"
      />
      <CartToggleIconButton
        product={product}
        inCart={inCart}
        onToggleProduct={onToggleProduct}
      />
    </div>
  );
}
