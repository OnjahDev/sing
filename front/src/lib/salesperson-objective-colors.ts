export const OTHERS_SEGMENT_COLOR = "#94a3b8";

export type SalespersonObjectiveHoverId = string | "others" | null;

export function parseAmount(value: string | null | undefined): number {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

export function progressPercent(
  achieved: number,
  target: number,
): number {
  if (target <= 0) {
    return 0;
  }
  return Math.max(0, Math.min(100, Math.round((achieved / target) * 100)));
}

export function segmentWidthPercent(
  amount: number,
  globalTarget: number,
): number {
  if (globalTarget <= 0 || amount <= 0) {
    return 0;
  }
  return Math.max(0, Math.min(100, (amount / globalTarget) * 100));
}
