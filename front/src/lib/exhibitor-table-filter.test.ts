import { describe, expect, it } from "vitest";
import {
  hasAnyFilter,
  isDiscreteFieldFiltered,
  isRangeFieldFiltered,
  parseDecimalFilterInput,
  parseIntFilterInput,
  restrictRangeNumericInput,
  setDiscreteFilter,
  setRangeFilter,
  toGraphqlFilter,
} from "./exhibitor-table-filter";

describe("exhibitor-table-filter", () => {
  it("hasAnyFilter détecte un filtre pays", () => {
    expect(hasAnyFilter({ countries: ["FR"] })).toBe(true);
    expect(hasAnyFilter(null)).toBe(false);
  });

  it("setDiscreteFilter efface la clé quand vide", () => {
    expect(setDiscreteFilter({ countries: ["FR"] }, "countries", null)).toBeNull();
  });

  it("setRangeFilter conserve les autres clés", () => {
    const next = setRangeFilter(
      { countries: ["DE"] },
      "minCaVas",
      "maxCaVas",
      "100",
      null,
    );
    expect(next?.countries).toEqual(["DE"]);
    expect(next?.minCaVas).toBe("100");
    expect(next?.maxCaVas).toBeUndefined();
  });

  it("isRangeFieldFiltered avec min ou max", () => {
    expect(
      isRangeFieldFiltered({ minCaVas: "10" }, "minCaVas", "maxCaVas"),
    ).toBe(true);
    expect(
      isRangeFieldFiltered({ maxCaVas: "99" }, "minCaVas", "maxCaVas"),
    ).toBe(true);
    expect(isRangeFieldFiltered(null, "minCaVas", "maxCaVas")).toBe(false);
  });

  it("isDiscreteFieldFiltered", () => {
    expect(isDiscreteFieldFiltered({ sfStatuses: ["INTEREST"] }, "sfStatuses")).toBe(
      true,
    );
    expect(isDiscreteFieldFiltered({}, "sfStatuses")).toBe(false);
  });

  it("setDiscreteFilter gère l'état de prospection", () => {
    const next = setDiscreteFilter(null, "prospectionStates", ["OPTION"]);
    expect(next?.prospectionStates).toEqual(["OPTION"]);
    expect(
      isDiscreteFieldFiltered(next, "prospectionStates"),
    ).toBe(true);
    expect(
      setDiscreteFilter(next, "prospectionStates", null),
    ).toBeNull();
  });

  it("restrictRangeNumericInput filtre les caractères non numériques", () => {
    expect(restrictRangeNumericInput("12a3", "decimal")).toBe("123");
    expect(restrictRangeNumericInput("12,5", "decimal")).toBe("12.5");
    expect(restrictRangeNumericInput("2024x", "integer")).toBe("2024");
    expect(restrictRangeNumericInput("-", "integer")).toBe("-");
  });

  it("parseDecimalFilterInput", () => {
    expect(parseDecimalFilterInput("1 234,5")).toBe("1234.5");
    expect(parseDecimalFilterInput("")).toBeNull();
    expect(parseDecimalFilterInput("abc")).toBeNull();
  });

  it("parseIntFilterInput", () => {
    expect(parseIntFilterInput("2024")).toBe(2024);
    expect(parseIntFilterInput("12.5")).toBeNull();
  });

  it("toGraphqlFilter retourne null si vide", () => {
    expect(toGraphqlFilter({})).toBeNull();
    expect(toGraphqlFilter({ minCaVas: "1" })).toEqual({ minCaVas: "1" });
  });
});
