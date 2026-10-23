"use client";

import { ArrowRight, CheckIcon } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Badge } from "@/components/ui/badge";
import { MoneyAmount } from "@/components/ui/money-amount";
import { cn } from "@/lib/utils";
import { dlcUrgency, type VasV2Family } from "@/lib/vas-catalog-v2";

type VasCatalogV2CardProps = {
  family: VasV2Family;
  accent: string;
  onOpen: () => void;
  /** Au moins un format de cette famille est déjà dans le panier de recommandation. */
  inCart?: boolean;
};

const DLC_TEXT_CLASS: Record<string, string> = {
  closed: "text-muted-foreground",
  urgent: "text-destructive",
  soon: "text-amber-600 dark:text-amber-400",
  open: "text-muted-foreground",
};

export function VasCatalogV2Card({
  family,
  accent,
  onOpen,
  inCart = false,
}: VasCatalogV2CardProps) {
  const { t } = useTranslation("vas");
  const formatCount = family.variants.length;
  const isBlocked = family.availability !== "open";
  const urgency = dlcUrgency(family.earliestDlcDays);

  const rightPill =
    family.availability === "out" ? (
      <Badge variant="destructive">{t("catalog.v2.badge.out")}</Badge>
    ) : family.availability === "closed" ? (
      <Badge variant="secondary">{t("catalog.v2.badge.closed")}</Badge>
    ) : formatCount > 1 ? (
      <Badge variant="outline" className="bg-background/90 backdrop-blur">
        {t("catalog.v2.formatsBadge", { count: formatCount })}
      </Badge>
    ) : null;

  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={family.name}
      className={cn(
        "group flex h-full cursor-pointer flex-col overflow-hidden rounded-xl border bg-card text-left transition-all",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        isBlocked
          ? "opacity-90"
          : "hover:-translate-y-1 hover:border-border hover:shadow-md",
      )}
    >
      <div className="relative h-36 overflow-hidden border-b bg-muted">
        {family.imageUrl != null ? (
          <img
            src={family.imageUrl}
            alt=""
            loading="lazy"
            className={cn(
              "size-full object-cover transition-transform duration-300 group-hover:scale-[1.03]",
              isBlocked && "grayscale",
            )}
          />
        ) : null}
        <div className="absolute inset-x-0 top-0 flex items-start justify-between gap-2 p-3">
          <span className="inline-flex items-center gap-1.5 rounded-full border bg-background/90 px-2.5 py-1 font-medium text-xs backdrop-blur">
            <span
              className="size-2 shrink-0 rounded-full"
              style={{ backgroundColor: accent }}
              aria-hidden
            />
            {family.subFamily}
          </span>
          <div className="flex items-center gap-1.5">
            {inCart ? (
              <Badge className="gap-1 bg-primary/90 backdrop-blur">
                <CheckIcon className="size-3" aria-hidden />
                {t("catalog.v2.badge.inCart")}
              </Badge>
            ) : null}
            {rightPill}
          </div>
        </div>
      </div>

      <div className="flex flex-1 flex-col gap-2 p-4">
        <h3 className="font-semibold text-base leading-snug">{family.name}</h3>
        {family.description ? (
          <p className="line-clamp-2 text-muted-foreground text-sm">
            {family.description}
          </p>
        ) : null}
        {family.kpi ? (
          <p className="line-clamp-1 text-muted-foreground text-xs">
            <span
              className="mr-1.5 inline-block size-1.5 rounded-full align-middle"
              style={{ backgroundColor: accent }}
              aria-hidden
            />
            {t("catalog.v2.kpiLabel")} :{" "}
            <span className="font-medium text-foreground">{family.kpi}</span>
          </p>
        ) : null}

        <div className="mt-auto flex items-end justify-between pt-3">
          <span className="flex flex-col">
            <span className="font-medium text-muted-foreground text-[10px] uppercase tracking-wide">
              {formatCount > 1
                ? t("catalog.v2.priceFrom")
                : t("catalog.v2.priceLabel")}
            </span>
            <MoneyAmount
              value={family.minPrice}
              variant="product"
              className="font-semibold text-xl"
            />
          </span>
          <span className="inline-flex items-center gap-1 font-medium text-primary text-xs transition-all group-hover:gap-1.5">
            {formatCount > 1
              ? t("catalog.v2.viewFormats")
              : t("catalog.v2.viewDetail")}
            <ArrowRight className="size-3.5" aria-hidden />
          </span>
        </div>

        <div className="mt-3 flex items-center justify-between border-t pt-3 text-muted-foreground text-xs">
          <span>{t("catalog.v2.formatsBadge", { count: formatCount })}</span>
          {family.earliestDlcDays != null && urgency != null ? (
            <span className={cn("tabular-nums", DLC_TEXT_CLASS[urgency])}>
              {t("catalog.v2.dlc.label")}{" "}
              {t("catalog.v2.dlc.daysLeft", { count: family.earliestDlcDays })}
            </span>
          ) : null}
        </div>
      </div>
    </button>
  );
}
