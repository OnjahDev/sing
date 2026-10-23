import { describe, expect, it } from "vitest";
import { countryDisplayName, exhibitorCountryCode } from "./country-display";

describe("exhibitorCountryCode", () => {
  it("priorise le pays affilié", () => {
    expect(exhibitorCountryCode("FR", "DE")).toBe("FR");
  });

  it("repli sur country", () => {
    expect(exhibitorCountryCode(null, "it")).toBe("IT");
  });

  it("rejette un code inconnu", () => {
    expect(exhibitorCountryCode("ZZ", null)).toBeNull();
  });
});

describe("countryDisplayName", () => {
  it("traduit en français", () => {
    expect(countryDisplayName("FR", "fr")).toMatch(/France/i);
  });
});
