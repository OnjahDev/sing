import { describe, expect, it } from "vitest";
import { sortSessionLineItemEdges } from "./session-line-items-table-sort";

const edges = [
  {
    cursor: "1",
    node: {
      productName: "Zebra",
      orderedQuantity: 2,
      unitPrice: "100",
      orderDate: "2026-01-15",
      revenueHt: "200",
    },
  },
  {
    cursor: "2",
    node: {
      productName: "Alpha",
      orderedQuantity: 5,
      unitPrice: "50",
      orderDate: "2026-02-01",
      revenueHt: "250",
    },
  },
];

describe("sortSessionLineItemEdges", () => {
  it("trie par produit en ASC", () => {
    const sorted = sortSessionLineItemEdges(edges, {
      field: "PRODUCT",
      direction: "ASC",
    });
    expect(sorted.map((e) => e.node.productName)).toEqual(["Alpha", "Zebra"]);
  });

  it("trie par quantité en DESC", () => {
    const sorted = sortSessionLineItemEdges(edges, {
      field: "QUANTITY",
      direction: "DESC",
    });
    expect(sorted.map((e) => e.node.orderedQuantity)).toEqual([5, 2]);
  });
});
