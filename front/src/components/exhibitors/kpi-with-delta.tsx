"use client";

import type { ReactNode } from "react";
import { TrendingDownIcon, TrendingUpIcon } from "lucide-react";
import { useTranslation } from "react-i18next";
import { coerceDecimal, formatDeltaPct } from "@/lib/kpi-delta";
import { formatMoney } from "@/lib/format-money";
import { cn } from "@/lib/utils";
import { useAppLocale } from "@/providers/locale-context";

type KpiWithDeltaProps = {
  label?: string;
  value?: ReactNode;
  deltaRatio: number | null;
  /** Valeur courante (ex. caVas) — utilisée pour distinguer « pas de CA N-1 » vs autres cas. */
  currentValue?: string | null;
  /** Valeur N-1 (ex. caVasPrec). */
  previousValue?: string | null;
  /** Année de la valeur de comparaison (ex. 2025). */
  comparisonYear?: number | null;
  /** Clé i18n si N-1 connu mais valeur précédente nulle (ex. pas de CA VAS l’année passée). */
  zeroPreviousLabelKey?: "detail.identityBlock.yoyNoCaVasInYear";
  className?: string;
  /** Affiche uniquement la ligne de delta (sans label ni valeur). */
  deltaOnly?: boolean;
  /**
   * Format de l'écart N-1 :
   * - `"pct"` (défaut) : écart relatif en pourcentage.
   * - `"currency"` : écart absolu en euros (calculé depuis `currentValue`/`previousValue`).
   */
  deltaFormat?: "pct" | "currency";
};

function formatSignedMoney(delta: number, locale: "fr" | "en"): string {
  const formatted = formatMoney({
    value: Math.abs(delta),
    variant: "integer",
    locale,
  });
  const sign = delta > 0 ? "+" : delta < 0 ? "-" : "";
  return `${sign}${formatted}`;
}

export function KpiWithDelta({
  label,
  value,
  deltaRatio,
  currentValue,
  previousValue,
  comparisonYear,
  zeroPreviousLabelKey,
  className,
  deltaOnly = false,
  deltaFormat = "pct",
}: KpiWithDeltaProps) {
  const { t } = useTranslation("exhibitors");
  const { locale } = useAppLocale();
  const pct =
    deltaRatio != null ? formatDeltaPct(deltaRatio) : null;
  const isPositive = deltaRatio != null && deltaRatio >= 0;
  const isNegative = deltaRatio != null && deltaRatio < 0;

  const prev = coerceDecimal(previousValue);
  const curr = coerceDecimal(currentValue) ?? 0;
  const showZeroPreviousLabel =
    pct == null &&
    comparisonYear != null &&
    zeroPreviousLabelKey != null &&
    prev === 0 &&
    curr === 0;

  const amount =
    deltaFormat === "currency" && deltaRatio != null && prev != null
      ? formatSignedMoney(curr - prev, locale)
      : null;

  const deltaLabel =
    amount != null
      ? comparisonYear != null
        ? t("detail.identityBlock.yoyDeltaCurrencyWithYear", {
            amount,
            year: comparisonYear,
          })
        : t("detail.identityBlock.yoyDeltaCurrency", { amount })
      : pct != null
        ? comparisonYear != null
          ? t("detail.identityBlock.yoyDeltaWithYear", {
              pct,
              year: comparisonYear,
            })
          : t("detail.identityBlock.yoyDelta", { pct })
        : showZeroPreviousLabel
          ? t(zeroPreviousLabelKey, { year: comparisonYear })
          : t("detail.identityBlock.yoyUnavailable");

  const deltaLine = (
    <div
      className={cn(
        "flex items-center gap-1 text-xs",
        isPositive && "text-emerald-700 dark:text-emerald-400",
        isNegative && "text-destructive",
        deltaRatio == null && "text-muted-foreground",
      )}
    >
      {isPositive ? (
        <TrendingUpIcon className="size-3 shrink-0" aria-hidden />
      ) : null}
      {isNegative ? (
        <TrendingDownIcon className="size-3 shrink-0" aria-hidden />
      ) : null}
      <span>{deltaLabel}</span>
    </div>
  );

  if (deltaOnly) {
    return <div className={className}>{deltaLine}</div>;
  }

  return (
    <div className={cn("min-w-0", className)}>
      {label ? (
        <p className="font-medium text-[0.65rem] text-muted-foreground uppercase tracking-wider">
          {label}
        </p>
      ) : null}
      {value != null ? (
        <div className="mt-1 font-semibold text-foreground text-sm leading-snug">
          {value}
        </div>
      ) : null}
      <div className={cn(value != null && "mt-1")}>{deltaLine}</div>
    </div>
  );
}
