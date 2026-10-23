"use client";

import { useMemo } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { MoneyAmount } from "@/components/ui/money-amount";
import { cn } from "@/lib/utils";
import { useAppLocale } from "@/providers/locale-context";
import { productDisplayName } from "@/components/vas/product-display-name";
import { CartToggleIconButton } from "@/components/exhibitors/cart-toggle-icon-button";
import type { CartItemProduct } from "@/hooks/use-recommendation-cart";
import {
  dlcDaysFromToday,
  dlcUrgency,
  hasMeaningfulMargeInterneVas,
  variantStockState,
  type VasV2Family,
  type VasV2Variant,
} from "@/lib/vas-catalog-v2";

type VasProductFormatsDialogProps = {
  family: VasV2Family | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Panier de recommandation exposant : boutons affichés uniquement si fournis. */
  productIdSet?: Set<string>;
  onToggleProduct?: (product: CartItemProduct) => void;
};

const DLC_TEXT_CLASS: Record<string, string> = {
  closed: "text-muted-foreground",
  urgent: "text-destructive",
  soon: "text-amber-600 dark:text-amber-400",
  open: "text-emerald-600 dark:text-emerald-400",
};

const STOCK_TEXT_CLASS: Record<string, string> = {
  out: "text-destructive",
  low: "text-amber-600 dark:text-amber-400",
  ok: "text-emerald-600 dark:text-emerald-400",
  unknown: "text-muted-foreground",
};

export function VasProductFormatsDialog({
  family,
  open,
  onOpenChange,
  productIdSet,
  onToggleProduct,
}: VasProductFormatsDialogProps) {
  const { t } = useTranslation("vas");
  const { locale } = useAppLocale();
  const showCart = onToggleProduct != null;
  const today = useMemo(() => new Date(), []);
  const dateLocale = locale === "en" ? "en-GB" : "fr-FR";

  const formatStockCell = (variant: VasV2Variant) => {
    const state = variantStockState(variant.stockDisponible);
    const label =
      state === "out"
        ? t("catalog.v2.stock.out")
        : state === "unknown"
          ? t("catalog.v2.stock.unknown")
          : t("catalog.v2.stock.available", { count: variant.stockDisponible ?? 0 });
    return (
      <span className={cn("whitespace-nowrap", STOCK_TEXT_CLASS[state])}>{label}</span>
    );
  };

  const formatDlcCell = (variant: VasV2Variant) => {
    const days = dlcDaysFromToday(variant.dateLimiteCommandeVas, today);
    const urgency = dlcUrgency(days);
    if (urgency === null) {
      return <span className="text-muted-foreground">—</span>;
    }
    if (urgency === "closed") {
      return (
        <span className="text-muted-foreground">{t("catalog.v2.dlc.closed")}</span>
      );
    }
    const dateLabel = new Date(
      `${variant.dateLimiteCommandeVas}T00:00:00`,
    ).toLocaleDateString(dateLocale, { day: "numeric", month: "short" });
    return (
      <span className={cn("whitespace-nowrap tabular-nums", DLC_TEXT_CLASS[urgency])}>
        {dateLabel} · {t("catalog.v2.dlc.daysLeft", { count: days ?? 0 })}
      </span>
    );
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] gap-0 overflow-y-auto p-0 sm:max-w-3xl">
        {family ? (
          <>
            <div className="relative h-44 w-full overflow-hidden rounded-t-lg border-b bg-muted">
              {family.imageUrl != null ? (
                <img
                  src={family.imageUrl}
                  alt=""
                  className="size-full object-cover"
                />
              ) : null}
            </div>
            <div className="flex flex-col gap-5 p-6">
              <DialogHeader className="gap-2 text-left">
                <DialogTitle className="text-xl">{family.name}</DialogTitle>
                {family.description ? (
                  <p className="text-muted-foreground text-sm leading-relaxed">
                    {family.description}
                  </p>
                ) : null}
                {family.kpi ? (
                  <p className="text-sm">
                    <span className="text-muted-foreground">
                      {t("catalog.v2.kpiLabel")} :{" "}
                    </span>
                    <span className="font-medium">{family.kpi}</span>
                  </p>
                ) : null}
              </DialogHeader>

              <section className="flex flex-col gap-2">
                <h3 className="font-medium text-muted-foreground text-xs uppercase tracking-wide">
                  {family.variants.length > 1
                    ? t("catalog.v2.formatsTitle", {
                        count: family.variants.length,
                      })
                    : t("catalog.v2.detailTitle")}
                </h3>
                <div className="overflow-x-auto rounded-lg border">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>{t("catalog.v2.col.format")}</TableHead>
                        <TableHead className="text-right">
                          {t("catalog.v2.col.price")}
                        </TableHead>
                        <TableHead className="text-right">
                          {t("catalog.v2.col.margin")}
                        </TableHead>
                        <TableHead>{t("catalog.v2.col.stock")}</TableHead>
                        <TableHead>{t("catalog.v2.col.dlc")}</TableHead>
                        {showCart ? (
                          <TableHead className="text-right">
                            {t("catalog.v2.col.cart")}
                          </TableHead>
                        ) : null}
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {family.variants.map((variant) => (
                        <TableRow key={variant.id}>
                          <TableCell>
                            <Link
                              to={`/vas/${variant.id}`}
                              className="font-medium underline-offset-2 hover:underline focus-visible:underline focus-visible:outline-none"
                            >
                              {productDisplayName(locale, variant)}
                            </Link>
                            <span className="block font-mono text-muted-foreground text-xs">
                              {variant.code}
                            </span>
                          </TableCell>
                          <TableCell className="text-right">
                            <MoneyAmount
                              value={variant.basePrice}
                              variant="product"
                              currency={variant.currency}
                              className="font-medium"
                            />
                          </TableCell>
                          <TableCell className="text-right tabular-nums">
                            {hasMeaningfulMargeInterneVas(variant.margeInterneVas) ? (
                              variant.margeInterneVas
                            ) : (
                              <span className="text-muted-foreground">—</span>
                            )}
                          </TableCell>
                          <TableCell>{formatStockCell(variant)}</TableCell>
                          <TableCell>{formatDlcCell(variant)}</TableCell>
                          {showCart && onToggleProduct ? (
                            <TableCell className="text-right">
                              <CartToggleIconButton
                                product={variant}
                                inCart={productIdSet?.has(variant.id) ?? false}
                                onToggleProduct={onToggleProduct}
                              />
                            </TableCell>
                          ) : null}
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              </section>
            </div>
          </>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
