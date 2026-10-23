"use client";

import { useTranslation } from "react-i18next";
import { formatMoney } from "@/lib/format-money";
import { coerceDecimal } from "@/lib/kpi-delta";
import type { AppLocale } from "@/providers/locale-context";
import { cn } from "@/lib/utils";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";

type PotentielVasCellProps = {
  potentielVas?: string | null;
  incrementVas?: string | null;
  caVas?: string | null;
  locale: AppLocale;
  className?: string;
};

function barFillClass(ratio: number): string {
  if (ratio >= 0.6) {
    return "bg-primary";
  }
  if (ratio >= 0.3) {
    return "bg-amber-500";
  }
  return "bg-muted-foreground/35";
}

export function PotentielVasCell({
  potentielVas,
  incrementVas,
  caVas,
  locale,
  className,
}: PotentielVasCellProps) {
  const { t } = useTranslation("salespeople");
  const potentiel = coerceDecimal(potentielVas);
  const ca = coerceDecimal(caVas) ?? 0;
  const ratio =
    potentiel != null && potentiel > 0
      ? Math.min(1, Math.max(0, ca / potentiel))
      : 0;
  const widthPct = `${Math.round(ratio * 100)}%`;

  const amount =
    potentielVas != null
      ? formatMoney({ value: potentielVas, variant: "integer", locale })
      : "—";

  const incrementLabel =
    incrementVas != null
      ? formatMoney({ value: incrementVas, variant: "integer", locale })
      : "—";

  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <span
            className={cn(
              "flex w-full cursor-help flex-col items-end gap-1",
              className,
            )}
          />
        }
      >
        <span className="font-semibold text-foreground text-sm tabular-nums">
          {amount}
        </span>
        <div
          className="h-1 w-[3.75rem] overflow-hidden rounded-full bg-muted"
          aria-hidden
        >
          <div
            className={cn("h-full rounded-full", barFillClass(ratio))}
            style={{ width: widthPct }}
          />
        </div>
      </TooltipTrigger>
      <TooltipContent side="top">
        {t("detail.prioritizedAccounts.tooltipPotentielAdditional", {
          amount: incrementLabel,
        })}
      </TooltipContent>
    </Tooltip>
  );
}
