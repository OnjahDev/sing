import type { SortDirection } from "@comexposium_vas/graphql";
import { parseMoneyAmount } from "@/lib/format-money";

export type SessionLineItemsSortField =
  | "PRODUCT"
  | "QUANTITY"
  | "UNIT_PRICE"
  | "ORDER_DATE"
  | "REVENUE_HT";

export type SessionLineItemsSortState = {
  field: SessionLineItemsSortField;
  direction: SortDirection;
} | null;

export type SessionLineItemRow = {
  productName: string;
  orderedQuantity: number;
  unitPrice?: string | null;
  orderDate?: string | null;
  revenueHt: string;
};

export function cycleSessionLineItemsTableSort(
  current: SessionLineItemsSortState,
  field: SessionLineItemsSortField,
): SessionLineItemsSortState {
  if (current?.field !== field) {
    return { field, direction: "ASC" };
  }
  if (current.direction === "ASC") {
    return { field, direction: "DESC" };
  }
  return null;
}

export function sortDirectionForSessionLineItemsField(
  sort: SessionLineItemsSortState,
  field: SessionLineItemsSortField,
): SortDirection | null {
  if (sort?.field !== field) {
    return null;
  }
  return sort.direction;
}

function compareNullableStrings(
  a: string | null | undefined,
  b: string | null | undefined,
): number {
  if (a == null && b == null) {
    return 0;
  }
  if (a == null) {
    return 1;
  }
  if (b == null) {
    return -1;
  }
  return a.localeCompare(b, undefined, { sensitivity: "base" });
}

function compareSessionLineItemRows(
  a: SessionLineItemRow,
  b: SessionLineItemRow,
  field: SessionLineItemsSortField,
): number {
  switch (field) {
    case "PRODUCT":
      return a.productName.localeCompare(b.productName, undefined, {
        sensitivity: "base",
      });
    case "QUANTITY":
      return a.orderedQuantity - b.orderedQuantity;
    case "UNIT_PRICE":
      return (
        parseMoneyAmount(a.unitPrice ?? "0") -
        parseMoneyAmount(b.unitPrice ?? "0")
      );
    case "ORDER_DATE":
      return compareNullableStrings(a.orderDate, b.orderDate);
    case "REVENUE_HT":
      return parseMoneyAmount(a.revenueHt) - parseMoneyAmount(b.revenueHt);
  }
}

export function sortSessionLineItemEdges<
  T extends { node: SessionLineItemRow },
>(edges: T[], sort: SessionLineItemsSortState): T[] {
  if (sort == null) {
    return edges;
  }
  const sign = sort.direction === "ASC" ? 1 : -1;
  return [...edges].sort(
    (a, b) =>
      sign * compareSessionLineItemRows(a.node, b.node, sort.field),
  );
}
