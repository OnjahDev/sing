import { describe, expect, it } from "vitest";
import {
  cycleSessionHistoryTableSort,
  sortSessionHistoryRollups,
} from "./session-history-table-sort";

const rows = [
  { session: "SILMO 2010", nonVasRevenueHt: "100", vasRevenueHt: "50" },
  { session: "SILMO 2005", nonVasRevenueHt: "200", vasRevenueHt: "10" },
  { session: "SILMO 2015", nonVasRevenueHt: "0", vasRevenueHt: "500" },
];

describe("cycleSessionHistoryTableSort", () => {
  it("passe de absent à ASC", () => {
    expect(cycleSessionHistoryTableSort(null, "SESSION")).toEqual({
      field: "SESSION",
      direction: "ASC",
    });
  });

  it("passe de DESC à absent", () => {
    expect(
      cycleSessionHistoryTableSort(
        { field: "VAS", direction: "DESC" },
        "VAS",
      ),
    ).toBeNull();
  });
});

describe("sortSessionHistoryRollups", () => {
  it("trie par session chronologiquement en ASC", () => {
    const sorted = sortSessionHistoryRollups(rows, {
      field: "SESSION",
      direction: "ASC",
    });
    expect(sorted.map((r) => r.session)).toEqual([
      "SILMO 2005",
      "SILMO 2010",
      "SILMO 2015",
    ]);
  });

  it("trie par CA VAS en DESC", () => {
    const sorted = sortSessionHistoryRollups(rows, {
      field: "VAS",
      direction: "DESC",
    });
    expect(sorted.map((r) => r.session)).toEqual([
      "SILMO 2015",
      "SILMO 2010",
      "SILMO 2005",
    ]);
  });
});
