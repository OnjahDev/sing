"use client";

import { useTranslation } from "react-i18next";
import { formatMoney } from "@/lib/format-money";
import {
  computeYoYRatio,
  coerceDecimal,
  formatDeltaPct,
} from "@/lib/kpi-delta";
import type { AppLocale } from "@/providers/locale-context";
import { cn } from "@/lib/utils";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";

type DeltaTone = "positive" | "negative" | "neutral";

function toneClass(tone: DeltaTone): string {
  if (tone === "positive") {
    return "text-emerald-700 dark:text-emerald-400";
  }
  if (tone === "negative") {
    return "text-destructive";
  }
  return "text-muted-foreground";
}

function toneFromDelta(delta: number): DeltaTone {
  if (delta > 0) {
    return "positive";
  }
  if (delta < 0) {
    return "negative";
  }
  return "neutral";
}

function toneFromRatio(ratio: number | null): DeltaTone {
  if (ratio == null) {
    return "neutral";
  }
  if (ratio > 0) {
    return "positive";
  }
  if (ratio < 0) {
    return "negative";
  }
  return "neutral";
}

type DeltaTooltipProps = {
  tooltip: string;
  tone: DeltaTone;
  label: string;
  className?: string;
};

function DeltaTooltipCell({
  tooltip,
  tone,
  label,
  className,
}: DeltaTooltipProps) {
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <span
            className={cn(
              "cursor-help font-mono text-xs tabular-nums",
              toneClass(tone),
              className,
            )}
          />
        }
      >
        {label}
      </TooltipTrigger>
      <TooltipContent side="top">{tooltip}</TooltipContent>
    </Tooltip>
  );
}

type DeltaEurCellProps = {
  current?: string | null;
  previous?: string | null;
  comparisonYear?: number | null;
  previousTooltipLabel: string;
  locale: AppLocale;
  className?: string;
};

export function DeltaEurCell({
  current,
  previous,
  comparisonYear,
  previousTooltipLabel,
  locale,
  className,
}: DeltaEurCellProps) {
  const { t } = useTranslation("salespeople");
  const curr = coerceDecimal(current) ?? 0;
  const prev = coerceDecimal(previous);

  let label = t("detail.prioritizedAccounts.deltaNone");
  let tone: DeltaTone = "neutral";

  if (prev == null || prev === 0) {
    if (curr > 0) {
      label = t("detail.prioritizedAccounts.deltaNew");
      tone = "positive";
    }
  } else if (curr === prev) {
    label = t("detail.prioritizedAccounts.deltaStable");
    tone = "neutral";
  } else {
    const delta = curr - prev;
    tone = toneFromDelta(delta);
    const formatted = formatMoney({
      value: String(Math.abs(delta)),
      variant: "integer",
      locale,
    });
    label = delta > 0 ? `+${formatted}` : `-${formatted}`;
  }

  const prevFormatted =
    previous != null
      ? formatMoney({ value: previous, variant: "integer", locale })
      : "—";

  const tooltip =
    comparisonYear != null
      ? t("detail.prioritizedAccounts.tooltipValuePrecWithYear", {
          label: previousTooltipLabel,
          year: comparisonYear,
          value: prevFormatted,
        })
      : t("detail.prioritizedAccounts.tooltipValuePrec", {
          label: previousTooltipLabel,
          value: prevFormatted,
        });

  return (
    <DeltaTooltipCell
      tooltip={tooltip}
      tone={tone}
      label={label}
      className={className}
    />
  );
}

type DeltaPctCellProps = {
  current?: string | null;
  previous?: string | null;
  comparisonYear?: number | null;
  previousTooltipLabel: string;
  locale: AppLocale;
  className?: string;
};

export function DeltaPctCell({
  current,
  previous,
  comparisonYear,
  previousTooltipLabel,
  locale,
  className,
}: DeltaPctCellProps) {
  const { t } = useTranslation("salespeople");
  const curr = coerceDecimal(current) ?? 0;
  const prev = coerceDecimal(previous);

  let label = t("detail.prioritizedAccounts.deltaNone");
  let tone: DeltaTone = "neutral";

  if (prev == null || prev === 0) {
    if (curr > 0) {
      label = t("detail.prioritizedAccounts.deltaNew");
      tone = "positive";
    }
  } else if (curr === 0) {
    label = "-100 %";
    tone = "negative";
  } else {
    const ratio = computeYoYRatio(current, previous);
    if (ratio == null) {
      label = t("detail.prioritizedAccounts.deltaStable");
      tone = "neutral";
    } else if (ratio === 0) {
      label = t("detail.prioritizedAccounts.deltaStable");
      tone = "neutral";
    } else {
      tone = toneFromRatio(ratio);
      const pct = formatDeltaPct(ratio);
      label = ratio > 0 ? `+${pct} %` : `${pct} %`;
    }
  }

  const prevFormatted =
    previous != null
      ? formatMoney({ value: previous, variant: "integer", locale })
      : "—";

  const tooltip =
    comparisonYear != null
      ? t("detail.prioritizedAccounts.tooltipValuePrecWithYear", {
          label: previousTooltipLabel,
          year: comparisonYear,
          value: prevFormatted,
        })
      : t("detail.prioritizedAccounts.tooltipValuePrec", {
          label: previousTooltipLabel,
          value: prevFormatted,
        });

  return (
    <DeltaTooltipCell
      tooltip={tooltip}
      tone={tone}
      label={label}
      className={className}
    />
  );
}

type DeltaSurfaceCellProps = {
  surfaceDelta?: string | null;
  surfaceStandNuPrec?: string | null;
  comparisonYear?: number | null;
  locale: string;
  className?: string;
};

export function DeltaSurfaceCell({
  surfaceDelta,
  surfaceStandNuPrec,
  comparisonYear,
  locale,
  className,
}: DeltaSurfaceCellProps) {
  const { t } = useTranslation("salespeople");

  let label: string;
  let tone: DeltaTone = "neutral";

  const delta = coerceDecimal(surfaceDelta);
  if (delta == null) {
    label = t("detail.prioritizedAccounts.deltaNone");
  } else if (delta === 0) {
    label = t("detail.prioritizedAccounts.deltaSurfaceZero");
    tone = "neutral";
  } else {
    tone = toneFromDelta(delta);
    const abs = Math.abs(delta);
    const formatted = new Intl.NumberFormat(
      locale === "en" ? "en-GB" : "fr-FR",
      { minimumFractionDigits: 0, maximumFractionDigits: 1 },
    ).format(abs);
    label = delta > 0 ? `+${formatted} m²` : `-${formatted} m²`;
  }

  const prev = coerceDecimal(surfaceStandNuPrec);
  const prevFormatted =
    prev != null
      ? new Intl.NumberFormat(locale === "en" ? "en-GB" : "fr-FR", {
          minimumFractionDigits: 0,
          maximumFractionDigits: 1,
        }).format(prev) + " m²"
      : "—";

  const tooltip =
    comparisonYear != null
      ? t("detail.prioritizedAccounts.tooltipSurfacePrecWithYear", {
          year: comparisonYear,
          value: prevFormatted,
        })
      : t("detail.prioritizedAccounts.tooltipSurfacePrec", {
          value: prevFormatted,
        });

  return (
    <DeltaTooltipCell
      tooltip={tooltip}
      tone={tone}
      label={label}
      className={className}
    />
  );
}
