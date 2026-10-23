"use client";

import { AlertTriangleIcon } from "lucide-react";
import { useTranslation } from "react-i18next";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

type ScorePercentBadgeProps = {
  /** Pourcentage entier affiché (mock côté client, ticket #8). */
  percent: number;
  className?: string;
};

/**
 * Affiche un pourcentage de score avec icône d’avertissement + tooltip (donnée mock).
 */
export function ScorePercentBadge({ percent, className }: ScorePercentBadgeProps) {
  const { t } = useTranslation("exhibitors");

  return (
    <div className={cn("flex shrink-0 flex-col items-end gap-0.5", className)}>
      <span className="font-medium text-foreground text-xs tabular-nums">{percent}%</span>
      <Tooltip>
        <TooltipTrigger
          render={
            <button
              type="button"
              className="inline-flex rounded-sm p-0.5 text-amber-600 outline-none focus-visible:ring-2 focus-visible:ring-ring"
              aria-label={t("detail.scoredProducts.mockScoreAria")}
            >
              <AlertTriangleIcon className="size-3.5" />
            </button>
          }
        />
        <TooltipContent side="top">
          {t("detail.scoredProducts.mockScoreTooltip")}
        </TooltipContent>
      </Tooltip>
    </div>
  );
}
