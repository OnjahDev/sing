"use client";

import { useTranslation } from "react-i18next";
import { cn } from "@/lib/utils";
import { scoreFillClassName } from "@/lib/score-color";

export type ScoredValueBarProps = {
  /** Valeur du score (position sur l’échelle relative au max). */
  score: number;
  /** Maximum observé dans le contexte (largeur + normalisation des couleurs). */
  maxScore: number;
  className?: string;
};

export function ScoredValueBar({ score, maxScore, className }: ScoredValueBarProps) {
  const { t } = useTranslation("vas");
  const denom = maxScore > 0 ? maxScore : 1;
  const pct = Math.min(100, Math.max(0, (score / denom) * 100));
  const fillClass = scoreFillClassName(score, maxScore);

  return (
    <div
      className={cn(
        "h-1.5 w-full overflow-hidden rounded-full bg-muted",
        className,
      )}
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={maxScore > 0 ? maxScore : denom}
      aria-valuenow={score}
      aria-label={t("scoredValueBar.ariaLabel", {
        score: Number.isInteger(score) ? String(score) : score.toFixed(1),
        max: String(maxScore),
      })}
    >
      <div
        className={cn("h-full rounded-full transition-colors", fillClass)}
        style={{ width: `${pct}%` }}
      />
    </div>
  );
}
