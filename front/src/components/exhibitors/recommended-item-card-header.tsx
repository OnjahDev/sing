"use client";

import { useTranslation } from "react-i18next";
import { ScoredValueBar } from "@/components/vas/scored-value-bar";
import { rankBadgeSpanClassName } from "@/lib/rank-badge-styles";
import { cn } from "@/lib/utils";

const rankScoreColumnClassName =
  "flex w-[4.5rem] shrink-0 flex-col items-center justify-center gap-2 self-center @min-[64rem]/exhibitor-main:justify-start @min-[64rem]/exhibitor-main:self-start";

type RecommendedItemRankScoreColumnProps = {
  rank: number;
  score: number;
  maxScore: number;
  showScore: boolean;
  rankBadgeTitle: string;
  rankBadgeClassName?: string | null;
  className?: string;
};

/** Colonne gauche des lignes reco : rang au-dessus, score en dessous. */
export function RecommendedItemRankScoreColumn({
  rank,
  score,
  maxScore,
  showScore,
  rankBadgeTitle,
  rankBadgeClassName: sectionRankBadgeClassName,
  className,
}: RecommendedItemRankScoreColumnProps) {
  const { t } = useTranslation("exhibitors");
  const scoreValue = Number.isInteger(score) ? String(score) : score.toFixed(2);

  return (
    <div className={cn(rankScoreColumnClassName, className)}>
      <span
        className={cn(
          rankBadgeSpanClassName(rank, sectionRankBadgeClassName),
          "shrink-0",
        )}
        title={rankBadgeTitle}
      >
        {rank}
      </span>
      {showScore ? (
        <div className="flex w-full min-w-0 flex-col items-center gap-1">
          <div className="flex items-baseline justify-center gap-1">
            <span className="text-muted-foreground text-xs leading-none">
              {t("detail.scoredProducts.colScore")}
            </span>
            <span className="font-medium text-foreground text-sm tabular-nums leading-none">
              {scoreValue}
            </span>
          </div>
          <ScoredValueBar score={score} maxScore={maxScore} className="w-full" />
        </div>
      ) : null}
    </div>
  );
}
