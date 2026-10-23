import { cn } from "@/lib/utils";

/**
 * Couleurs de badge de rang alignées sur le thème (primary / chart / muted),
 * en remplacement des verts/rouges fixes utilisés pour les barres de score.
 */
export function rankBadgeClassName(
  rank: number,
  sectionRankBadgeClassName?: string | null,
): string {
  if (sectionRankBadgeClassName) {
    return sectionRankBadgeClassName;
  }
  if (rank <= 1) {
    return "border-primary/40 bg-primary/12 text-primary";
  }
  if (rank <= 3) {
    return "border-chart-2/45 bg-chart-2/12 text-foreground";
  }
  if (rank <= 10) {
    return "border-chart-4/40 bg-chart-4/12 text-foreground";
  }
  return "border-border bg-muted/70 text-muted-foreground";
}

export function rankBadgeSpanClassName(
  rank: number,
  sectionRankBadgeClassName?: string | null,
): string {
  return cn(
    "inline-flex min-w-[2.25rem] items-center justify-center rounded-md border px-2 py-0.5 font-semibold text-xs tabular-nums",
    rankBadgeClassName(rank, sectionRankBadgeClassName),
  );
}
