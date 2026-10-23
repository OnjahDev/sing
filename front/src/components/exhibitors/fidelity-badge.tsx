"use client";

import { useTranslation } from "react-i18next";
import type { ExhibitorFidelity } from "@comexposium_vas/graphql";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { fidelityLabel } from "./exhibitor-labels";

type FidelityBadgeProps = {
  fidelity: ExhibitorFidelity;
  nbEditions?: number | null;
  className?: string;
};

const fidelityStyles: Record<ExhibitorFidelity, string> = {
  ULTRA_LOYAL:
    "border-primary/25 bg-primary/10 text-primary",
  NEW: "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400",
  LOYAL_FORMER_EXHIBITOR:
    "border-amber-500/35 bg-amber-500/10 text-amber-900 dark:text-amber-200",
  CHURNED:
    "border-muted-foreground/25 bg-muted text-muted-foreground",
};

export function FidelityBadge({
  fidelity,
  nbEditions,
  className,
}: FidelityBadgeProps) {
  const { t } = useTranslation("exhibitors");
  const label = fidelityLabel(t, fidelity);

  const badge = (
    <span
      className={cn(
        "inline-flex max-w-full shrink-0 items-center rounded-md border px-2 py-0.5 font-medium text-xs leading-none",
        fidelityStyles[fidelity],
        nbEditions != null && "cursor-help",
        className,
      )}
    >
      {label}
    </span>
  );

  if (nbEditions == null) {
    return badge;
  }

  return (
    <Tooltip>
      <TooltipTrigger render={<span className="inline-flex" />}>
        {badge}
      </TooltipTrigger>
      <TooltipContent side="top">
        {t("fidelity.tooltipWithCount", {
          count: nbEditions,
          label,
        })}
      </TooltipContent>
    </Tooltip>
  );
}
