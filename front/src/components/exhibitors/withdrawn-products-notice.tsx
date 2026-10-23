"use client";

import { TriangleAlertIcon } from "lucide-react";
import { useTranslation } from "react-i18next";

import { Button } from "@/components/ui/button";
import { productDisplayName } from "@/components/vas/product-display-name";
import type { CartWithdrawnProduct } from "@/hooks/use-recommendation-cart";
import { cn } from "@/lib/utils";
import { type AppLocale, useAppLocale } from "@/providers/locale-context";

type WithdrawnProductsNoticeProps = {
  products: CartWithdrawnProduct[];
  onDismiss: () => void;
  dismissing?: boolean;
  className?: string;
};

/**
 * Produits retirés automatiquement du panier (ou d'un brief pas encore envoyé) par
 * l'import du matin, parce que Klipso les a retirés de la vente (#50). Affiché hors du
 * panneau panier : celui-ci disparaît quand le nettoyage a vidé le panier.
 */
export function WithdrawnProductsNotice({
  products,
  onDismiss,
  dismissing = false,
  className,
}: WithdrawnProductsNoticeProps) {
  const { t } = useTranslation("exhibitors");
  const { locale } = useAppLocale();
  if (products.length === 0) {
    return null;
  }

  return (
    <div
      role="status"
      className={cn(
        "flex flex-wrap items-start gap-3 rounded-md border border-amber-300 bg-amber-50 px-4 py-3 text-amber-950 dark:border-amber-700 dark:bg-amber-950/40 dark:text-amber-100",
        className,
      )}
    >
      <TriangleAlertIcon className="mt-0.5 size-4 shrink-0" aria-hidden />
      <div className="min-w-0 flex-1 space-y-1 text-sm">
        <p className="font-medium">{t("detail.cart.withdrawnTitle")}</p>
        <ul className="space-y-0.5">
          {products.map((product) => (
            <li key={product.productId}>
              {t(withdrawnMessageKey(product), {
                name: withdrawnProductName(locale, product),
                // React échappe déjà le texte : sans cela, « & » s'afficherait « &amp; ».
                interpolation: { escapeValue: false },
              })}
            </li>
          ))}
        </ul>
      </div>
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="shrink-0"
        onClick={onDismiss}
        disabled={dismissing}
      >
        {t("detail.cart.withdrawnDismiss")}
      </Button>
    </div>
  );
}

function withdrawnMessageKey(
  product: CartWithdrawnProduct,
):
  | "detail.cart.withdrawnFromCartAndBriefs"
  | "detail.cart.withdrawnFromCart"
  | "detail.cart.withdrawnFromBriefs" {
  if (product.removedFromCart && product.removedFromBriefCount > 0) {
    return "detail.cart.withdrawnFromCartAndBriefs";
  }
  return product.removedFromCart
    ? "detail.cart.withdrawnFromCart"
    : "detail.cart.withdrawnFromBriefs";
}

function withdrawnProductName(
  locale: AppLocale,
  product: CartWithdrawnProduct,
): string {
  return (
    productDisplayName(locale, product).trim() ||
    product.nameFr.trim() ||
    product.code
  );
}
