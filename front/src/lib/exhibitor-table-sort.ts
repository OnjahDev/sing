import type {
  ExhibitorPrioritizedSortField,
  ExhibitorPrioritizedSortInput,
  SortDirection,
} from "@comexposium_vas/graphql";

export type ExhibitorTableSortState = ExhibitorPrioritizedSortInput | null;

export function cycleExhibitorTableSort(
  current: ExhibitorTableSortState,
  field: ExhibitorPrioritizedSortField,
): ExhibitorTableSortState {
  if (current?.field !== field) {
    return { field, direction: "ASC" };
  }
  if (current.direction === "ASC") {
    return { field, direction: "DESC" };
  }
  return null;
}

export function sortDirectionForField(
  sort: ExhibitorTableSortState,
  field: ExhibitorPrioritizedSortField,
): SortDirection | null {
  if (sort?.field !== field) {
    return null;
  }
  return sort.direction;
}
