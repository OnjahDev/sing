import type { SortDirection } from "@comexposium_vas/graphql";
import { compareSessionsChronological } from "@/lib/session-chart-order";
import { parseMoneyAmount } from "@/lib/format-money";

export type SessionHistorySortField = "SESSION" | "NON_VAS" | "VAS";

export type SessionHistorySortState = {
  field: SessionHistorySortField;
  direction: SortDirection;
} | null;

export type SessionHistoryRollupRow = {
  session: string;
  nonVasRevenueHt: string;
  vasRevenueHt: string;
};

export function cycleSessionHistoryTableSort(
  current: SessionHistorySortState,
  field: SessionHistorySortField,
): SessionHistorySortState {
  if (current?.field !== field) {
    return { field, direction: "ASC" };
  }
  if (current.direction === "ASC") {
    return { field, direction: "DESC" };
  }
  return null;
}

export function sortDirectionForSessionHistoryField(
  sort: SessionHistorySortState,
  field: SessionHistorySortField,
): SortDirection | null {
  if (sort?.field !== field) {
    return null;
  }
  return sort.direction;
}

function compareSessionHistoryRows(
  a: SessionHistoryRollupRow,
  b: SessionHistoryRollupRow,
  field: SessionHistorySortField,
): number {
  switch (field) {
    case "SESSION":
      return compareSessionsChronological(a.session, b.session);
    case "NON_VAS":
      return (
        parseMoneyAmount(a.nonVasRevenueHt) -
        parseMoneyAmount(b.nonVasRevenueHt)
      );
    case "VAS":
      return parseMoneyAmount(a.vasRevenueHt) - parseMoneyAmount(b.vasRevenueHt);
  }
}

export function sortSessionHistoryRollups<T extends SessionHistoryRollupRow>(
  rows: T[],
  sort: SessionHistorySortState,
): T[] {
  if (sort == null) {
    return rows;
  }
  const sign = sort.direction === "ASC" ? 1 : -1;
  return [...rows].sort(
    (a, b) =>
      sign * compareSessionHistoryRows(a, b, sort.field),
  );
}

export function sortSessionHistoryEdges<
  T extends { node: SessionHistoryRollupRow },
>(edges: T[], sort: SessionHistorySortState): T[] {
  if (sort == null) {
    return edges;
  }
  const sign = sort.direction === "ASC" ? 1 : -1;
  return [...edges].sort(
    (a, b) =>
      sign * compareSessionHistoryRows(a.node, b.node, sort.field),
  );
}
