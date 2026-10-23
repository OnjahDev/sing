import { describe, expect, it } from "vitest";
import {
  formatMoney,
  intlLocaleFromAppLocale,
  parseMoneyAmount,
} from "./format-money";

describe("intlLocaleFromAppLocale", () => {
  it("mappe fr et en", () => {
    expect(intlLocaleFromAppLocale("fr")).toBe("fr-FR");
    expect(intlLocaleFromAppLocale("en")).toBe("en-GB");
  });
});

describe("parseMoneyAmount", () => {
  it("parse espaces et virgule", () => {
    expect(parseMoneyAmount("1 234.56")).toBe(1234.56);
    expect(parseMoneyAmount("1 234,56")).toBe(1234.56);
  });
});

describe("formatMoney", () => {
  it("retourne — pour valeur invalide", () => {
    expect(
      formatMoney({ value: "abc", locale: "fr" }),
    ).toBe("—");
  });

  it("par défaut arrondit à l’euro entier (integer)", () => {
    const s = formatMoney({ value: "3450.7", locale: "fr" });
    expect(s).toMatch(/3\s?451/);
    expect(s).not.toMatch(/,7/);
  });

  it("variant full en français", () => {
    const s = formatMoney({ value: "3450.5", variant: "full", locale: "fr" });
    expect(s).toMatch(/3\s?450/);
    expect(s).toMatch(/€/);
  });

  it("variant integer sans décimales", () => {
    const s = formatMoney({
      value: "3450.7",
      variant: "integer",
      locale: "fr",
    });
    expect(s).toMatch(/3\s?451/);
  });

  it("variant compact diffère selon la locale", () => {
    const fr = formatMoney({
      value: "2800000",
      variant: "compact",
      locale: "fr",
    });
    const en = formatMoney({
      value: "2800000",
      variant: "compact",
      locale: "en",
    });
    expect(fr).not.toBe(en);
    expect(fr.length).toBeGreaterThan(0);
    expect(en.length).toBeGreaterThan(0);
  });

  it("variant product avec devise", () => {
    const s = formatMoney({
      value: "1200",
      variant: "product",
      currency: "EUR",
      locale: "fr",
    });
    expect(s).toMatch(/1\s?200/);
  });
});
