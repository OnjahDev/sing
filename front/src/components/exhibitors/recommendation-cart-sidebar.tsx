"use client";

import { useState } from "react";
import {
  Loader2Icon,
  MinusIcon,
  PanelRightCloseIcon,
  PlusIcon,
  ShoppingCartIcon,
  SparklesIcon,
  XIcon,
} from "lucide-react";
import type { TFunction } from "i18next";
import { useTranslation } from "react-i18next";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarRail,
} from "@/components/ui/sidebar";
import { MoneyAmount } from "@/components/ui/money-amount";
import { KlipsoDevisStatusBanner } from "@/components/exhibitors/klipso-devis-status-banner";
import { KlipsoLogo } from "@/components/klipso-logo";
import { KlipsoProductCode } from "@/components/exhibitors/klipso-product-code";
import { calypsoPanierUrlFromSessionBase } from "@/lib/calypso-panier-url";
import { useActiveSession } from "@/providers/session-context";
import type {
  CartItemProduct,
  CartScoredMeta,
} from "@/hooks/use-recommendation-cart";
import { cartItemMetaLine, cartItemTitle } from "@/lib/cart-item-display";
import { parseMoneyAmount } from "@/lib/format-money";
import { useAppLocale } from "@/providers/locale-context";
import { rankBadgeSpanClassName } from "@/lib/rank-badge-styles";

type RecommendationCartSidebarProps = {
  cartItems: CartItemProduct[];
  quantityByProductId: Map<string, number>;
  scoredMetaByProductId: Map<string, CartScoredMeta>;
  onRemove: (productId: string) => void;
  onSetQuantity: (productId: string, quantity: number) => void;
  onClear: () => void;
  onCreatePlan: () => void;
  onExportToKlipso: (strategy: "recreate" | "update") => void;
  onClose: () => void;
  creatingPlan: boolean;
  exportingToKlipso?: boolean;
  klipsoExportState?: "NEVER_PUSHED" | "PUSHED" | "MODIFIED_SINCE_PUSH";
  lastKlipsoExport?: {
    noPanier?: string | null;
    gaiaPanierId?: string | null;
    simulated?: boolean;
    exportedAt?: string;
  } | null;
  calypsoDossierId?: string | null;
  generatingSeconds?: number;
  disabled?: boolean;
  /**
   * Le salon porte-t-il un compte Gaia ? Sans lui, le serveur refuse l'export. On le
   * dit ici plutôt que de laisser le commercial cliquer pour rien.
   */
  klipsoConfigured?: boolean;
};

export function RecommendationCartSidebar({
  cartItems,
  quantityByProductId,
  scoredMetaByProductId,
  onRemove,
  onSetQuantity,
  onClear,
  onCreatePlan,
  onExportToKlipso,
  onClose,
  creatingPlan,
  exportingToKlipso = false,
  klipsoExportState = "NEVER_PUSHED",
  lastKlipsoExport = null,
  calypsoDossierId = null,
  disabled = false,
  klipsoConfigured = true,
}: RecommendationCartSidebarProps) {
  const { t } = useTranslation("exhibitors");
  const { t: tVas } = useTranslation("vas");
  const { locale } = useAppLocale();
  const { activeSession } = useActiveSession();

  const currency = cartItems[0]?.currency ?? "EUR";
  const totalAmount = cartItems.reduce(
    (sum, product) =>
      sum +
      parseMoneyAmount(product.basePrice) *
        (quantityByProductId.get(product.id) ?? 1),
    0,
  );

  const planButtonLabel = creatingPlan
    ? t("detail.cart.generating")
    : t("detail.cart.createPlan");

  // Le bandeau récapitule le dernier export correspondant à ce panier, simulation
  // comprise (le hook ne le renseigne que si le panier local est identique au panier
  // serveur). Le bouton, lui, reste offert tant qu'aucun devis réel n'existe : une
  // simulation ne doit pas empêcher de pousser le devis pour de bon.
  const showThisCartDevisBanner = Boolean(lastKlipsoExport?.exportedAt);
  const showCreateDevisCta = klipsoExportState !== "PUSHED";
  const exportLabel = t("detail.cart.exportToKlipso");
  const devisUrl = calypsoPanierUrlFromSessionBase(
    activeSession?.calypsoDossierBaseUrl,
    calypsoDossierId,
    lastKlipsoExport?.simulated ?? false,
  );

  return (
    <Sidebar side="right" collapsible="offcanvas" className="bg-background">
      <SidebarHeader className="border-b px-5 py-4">
        <div className="flex items-center gap-3">
          <ShoppingCartIcon
            className="size-5 shrink-0 text-primary"
            aria-hidden
          />
          <h2 className="min-w-0 flex-1 font-semibold text-base text-foreground leading-snug">
            {t("detail.cart.briefTitle")}
          </h2>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="size-8 shrink-0"
            onClick={onClose}
            aria-label={t("detail.cart.toggleClose")}
          >
            <PanelRightCloseIcon className="size-4" aria-hidden />
          </Button>
        </div>
      </SidebarHeader>

      <section
        className="border-b px-5 py-4"
        aria-labelledby="cart-overview-heading"
      >
        <h3
          id="cart-overview-heading"
          className="mb-3 font-semibold text-foreground text-sm"
        >
          {t("detail.cart.overviewTitle")}
        </h3>
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <span
              className="inline-flex size-6 shrink-0 items-center justify-center rounded-full bg-primary font-semibold text-primary-foreground text-xs tabular-nums"
              aria-label={t("detail.cart.itemCount", {
                count: cartItems.length,
              })}
            >
              {cartItems.length}
            </span>
            <span className="text-muted-foreground text-sm">
              {t("detail.cart.overviewItemsLabel", {
                count: cartItems.length,
              })}
            </span>
          </div>
          <p className="text-right text-sm leading-tight">
            <span className="text-muted-foreground">
              {t("detail.cart.pitchTotalLabel")}{" "}
            </span>
            <MoneyAmount
              value={String(totalAmount)}
              variant="product"
              currency={currency}
              className="font-bold text-lg text-primary"
            />
          </p>
        </div>
      </section>

      <SidebarContent className="flex flex-col px-0 py-0">
        <ul className="divide-y divide-border">
          {cartItems.map((product, index) => {
            const scored = scoredMetaByProductId.get(product.id);
            const title = cartItemTitle(locale, product);
            const metaLine = cartItemMetaLine({
              product,
              scored,
              locale,
              t,
              tVas,
            });
            const quantity = quantityByProductId.get(product.id) ?? 1;
            const lineTotal =
              parseMoneyAmount(product.basePrice) * quantity;
            return (
              <li key={product.id} className="px-5 py-4">
                <div className="flex items-start gap-3">
                  <span
                    className={`${rankBadgeSpanClassName(index + 1)} shrink-0 self-start`}
                    aria-hidden
                  >
                    {index + 1}
                  </span>
                  <div className="flex min-w-0 flex-1 gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-2 gap-y-0.5">
                          <p className="font-semibold text-foreground text-sm leading-snug">
                            {title}
                          </p>
                          <KlipsoProductCode code={product.code} />
                        </div>
                        <MoneyAmount
                          value={lineTotal}
                          variant="product"
                          currency={product.currency}
                          className="shrink-0 font-bold text-foreground text-sm whitespace-nowrap"
                        />
                      </div>
                      {metaLine ? (
                        <p className="mt-0.5 text-muted-foreground text-xs leading-snug">
                          {metaLine}
                        </p>
                      ) : null}
                      <div className="mt-2 flex items-center gap-2">
                        <QuantityStepper
                          quantity={quantity}
                          maxStock={product.stockDisponible ?? null}
                          maxQuantity={product.qteMaxi ?? null}
                          disabled={disabled || creatingPlan}
                          onChange={(next) => onSetQuantity(product.id, next)}
                          t={t}
                        />
                        {quantity > 1 ? (
                          <span className="text-muted-foreground text-xs tabular-nums">
                            {quantity} ×{" "}
                            <MoneyAmount
                              value={product.basePrice}
                              variant="product"
                              currency={product.currency}
                              className="text-muted-foreground text-xs"
                            />
                          </span>
                        ) : null}
                      </div>
                    </div>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="size-7 shrink-0 self-center text-muted-foreground hover:text-foreground"
                      onClick={() => onRemove(product.id)}
                      disabled={disabled || creatingPlan}
                      aria-label={t("detail.cart.removeProduct")}
                    >
                      <XIcon className="size-4" aria-hidden />
                    </Button>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
        <div className="mt-auto space-y-2 border-border border-t px-5 py-4">
          {showThisCartDevisBanner && lastKlipsoExport?.exportedAt ? (
            <KlipsoDevisStatusBanner
              noPanier={lastKlipsoExport.noPanier}
              exportedAt={lastKlipsoExport.exportedAt}
              klipsoUrl={devisUrl}
              simulated={lastKlipsoExport.simulated}
            />
          ) : null}
          {showCreateDevisCta ? (
            <>
              <KlipsoLogo className="h-6 w-auto" />
              {!klipsoConfigured ? (
                <p className="text-muted-foreground text-xs">
                  {t("detail.cart.klipsoNotConfigured")}
                </p>
              ) : null}
              <Button
                type="button"
                variant="secondary"
                className="w-full gap-2"
                disabled={
                  disabled ||
                  creatingPlan ||
                  exportingToKlipso ||
                  !klipsoConfigured
                }
                onClick={() => onExportToKlipso("recreate")}
              >
                {exportingToKlipso ? (
                  <Loader2Icon className="size-4 animate-spin" aria-hidden />
                ) : null}
                {exportingToKlipso
                  ? t("detail.cart.exportToKlipsoExporting")
                  : exportLabel}
              </Button>
            </>
          ) : null}
        </div>
      </SidebarContent>

      <SidebarFooter className="gap-2 border-t bg-background p-4">
        <AlertDialog>
          <AlertDialogTrigger
            render={
              <Button
                type="button"
                variant="outline"
                className="w-full"
                disabled={disabled || creatingPlan}
              >
                {t("detail.cart.clear")}
              </Button>
            }
          />
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>
                {t("detail.cart.clearConfirmTitle")}
              </AlertDialogTitle>
              <AlertDialogDescription>
                {t("detail.cart.clearConfirmDescription")}
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>{t("detail.cart.cancel")}</AlertDialogCancel>
              <AlertDialogAction onClick={onClear}>
                {t("detail.cart.confirmClear")}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>

        <Button
          type="button"
          size="lg"
          className="h-20 w-full gap-2 text-lg font-semibold"
          disabled={disabled || creatingPlan}
          onClick={onCreatePlan}
        >
          {creatingPlan ? (
            <Loader2Icon className="size-6 animate-spin" aria-hidden />
          ) : (
            <SparklesIcon className="size-6" aria-hidden />
          )}
          {planButtonLabel}
        </Button>
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  );
}

type QuantityStepperProps = {
  quantity: number;
  /** Stock disponible : borne haute de la quantité. `null` = stock non géré (pas de limite). */
  maxStock?: number | null;
  /** Plafond Klipso par commande (`produit.QteMaxi`). `null` = aucun plafond déclaré. */
  maxQuantity?: number | null;
  disabled?: boolean;
  onChange: (quantity: number) => void;
  t: TFunction<"exhibitors">;
};

/**
 * Sélecteur de quantité (− / champ éditable / +) pour une ligne de panier.
 * Le champ garde un état texte local pour permettre la saisie directe (ex. 15)
 * puis borne la valeur à un entier entre 1 et la plus basse des deux limites
 * Klipso (stock disponible et quantité maximale par commande) au blur / à la
 * validation. Le serveur revérifie de toute façon les deux contraintes en
 * lisant le datalake : cette borne n'est qu'un confort de saisie.
 */
function QuantityStepper({
  quantity,
  maxStock = null,
  maxQuantity = null,
  disabled = false,
  onChange,
  t,
}: QuantityStepperProps) {
  const limits = [maxStock, maxQuantity].filter(
    (limit): limit is number => limit != null,
  );
  const max = limits.length > 0 ? Math.min(...limits) : null;
  // Message du bouton « + » désactivé : on nomme la contrainte réellement atteinte.
  const maxReachedLabel =
    max == null
      ? undefined
      : maxStock != null && max === maxStock
        ? t("detail.cart.maxStockReached", { count: max })
        : t("detail.cart.maxQuantityReached", { count: max });
  const [text, setText] = useState(String(quantity));
  // Resynchronise le champ texte quand la quantité change hors du stepper
  // (rechargement serveur, reset parent) — ajustement d'état pendant le rendu,
  // recommandé plutôt qu'un effet (https://react.dev/learn/you-might-not-need-an-effect).
  const [lastQuantity, setLastQuantity] = useState(quantity);
  if (quantity !== lastQuantity) {
    setLastQuantity(quantity);
    setText(String(quantity));
  }

  const commit = (raw: string) => {
    const parsed = Number.parseInt(raw, 10);
    const bounded = Number.isFinite(parsed) ? Math.max(1, parsed) : 1;
    const next = max != null ? Math.min(max, bounded) : bounded;
    setText(String(next));
    onChange(next);
  };

  const atMax = max != null && quantity >= max;

  return (
    <div className="inline-flex items-center rounded-md border border-input">
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="size-7 rounded-r-none"
        onClick={() => commit(String(quantity - 1))}
        disabled={disabled || quantity <= 1}
        aria-label={t("detail.cart.decreaseQuantity")}
      >
        <MinusIcon className="size-3.5" aria-hidden />
      </Button>
      <input
        type="text"
        inputMode="numeric"
        value={text}
        disabled={disabled}
        onChange={(event) =>
          setText(event.target.value.replace(/[^0-9]/g, ""))
        }
        onBlur={(event) => commit(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            commit(event.currentTarget.value);
            event.currentTarget.blur();
          }
        }}
        aria-label={t("detail.cart.quantityLabel")}
        className="h-7 w-9 border-input border-x bg-transparent text-center text-foreground text-sm tabular-nums outline-none focus:bg-accent"
      />
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="size-7 rounded-l-none"
        onClick={() => commit(String(quantity + 1))}
        disabled={disabled || atMax}
        aria-label={t("detail.cart.increaseQuantity")}
        title={atMax ? maxReachedLabel : undefined}
      >
        <PlusIcon className="size-3.5" aria-hidden />
      </Button>
    </div>
  );
}
