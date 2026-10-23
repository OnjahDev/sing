import { describe, expect, it } from "vitest";
import { cycleExhibitorTableSort } from "./exhibitor-table-sort";

describe("cycleExhibitorTableSort", () => {
  it("passe de absent à ASC", () => {
    expect(cycleExhibitorTableSort(null, "COMPANY_NAME")).toEqual({
      field: "COMPANY_NAME",
      direction: "ASC",
    });
  });

  it("passe de ASC à DESC", () => {
    expect(
      cycleExhibitorTableSort(
        { field: "COMPANY_NAME", direction: "ASC" },
        "COMPANY_NAME",
      ),
    ).toEqual({
      field: "COMPANY_NAME",
      direction: "DESC",
    });
  });

  it("passe de DESC à absent", () => {
    expect(
      cycleExhibitorTableSort(
        { field: "COMPANY_NAME", direction: "DESC" },
        "COMPANY_NAME",
      ),
    ).toBeNull();
  });

  it("change de colonne en repartant sur ASC", () => {
    expect(
      cycleExhibitorTableSort(
        { field: "COMPANY_NAME", direction: "DESC" },
        "CA_VAS",
      ),
    ).toEqual({
      field: "CA_VAS",
      direction: "ASC",
    });
  });
});
