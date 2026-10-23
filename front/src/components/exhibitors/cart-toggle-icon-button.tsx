"use client";

import { CheckIcon, ShoppingCartIcon } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import type { CartItemProduct } from "@/hooks/use-recommendation-cart";
import { cn } from "@/lib/utils";

type CartToggleIconButtonProps = {
  product: CartItemProduct;
  inCart: boolean;
  onToggleProduct: (product: CartItemProduct) => void;
  className?: string;
};

/** Bouton icône panier (ajouter/retirer) partagé par toutes les listes de produits exposant. */
export function CartToggleIconButton({
  product,
  inCart,
  onToggleProduct,
  className,
}: CartToggleIconButtonProps) {
  const { t } = useTranslation("exhibitors");
  // `null`/`undefined` = stock non géré (pas de limite) ; seul un chiffre <= 0 bloque l'ajout.
  const outOfStock =
    !inCart && product.stockDisponible != null && product.stockDisponible <= 0;
  const label = outOfStock
    ? t("detail.scoredProducts.outOfStock")
    : inCart
      ? t("detail.scoredProducts.removeFromCart")
      : t("detail.scoredProducts.addToCartButton");

  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Button
            type="button"
            variant={inCart ? "secondary" : "default"}
            size="icon"
            className={cn("size-8 shrink-0", className)}
            onClick={() => onToggleProduct(product)}
            disabled={outOfStock}
            aria-label={label}
          >
            {inCart ? (
              <CheckIcon className="size-4" aria-hidden />
            ) : (
              <ShoppingCartIcon className="size-4" aria-hidden />
            )}
          </Button>
        }
      />
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
}
