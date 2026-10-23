import { describe, expect, it } from "vitest";
import {
  extractSessionLocation,
  extractSessionYear,
  formatSessionYearLabel,
} from "./session-year";

describe("extractSessionYear", () => {
  it("extrait l’année d’un libellé SILMO complet", () => {
    expect(extractSessionYear("SILMO PARIS 2024")).toBe(2024);
  });

  it("extrait l’année d’un libellé court", () => {
    expect(extractSessionYear("SILMO 2010")).toBe(2010);
  });

  it("lit 2 chiffres en fin de libellé comme 20xx", () => {
    expect(extractSessionYear("Wine Paris & Vinexpo Paris 23")).toBe(2023);
    expect(extractSessionYear("Wine Paris & Vinexpo Paris 25 ")).toBe(2025);
  });

  it("retourne null si aucune année n’est détectée", () => {
    expect(extractSessionYear("SILMO PARIS")).toBeNull();
    expect(extractSessionYear("SALON 123")).toBeNull();
    expect(extractSessionYear("")).toBeNull();
  });
});

describe("extractSessionLocation", () => {
  it("extrait la ville d’un libellé SILMO complet", () => {
    expect(extractSessionLocation("SILMO PARIS 2024")).toBe("PARIS");
    expect(extractSessionLocation("SILMO SINGAPORE 2023")).toBe("SINGAPORE");
    expect(extractSessionLocation("SILMO ISTANBUL 2022")).toBe("ISTANBUL");
  });

  it("retourne null si aucune localisation n’est détectée", () => {
    expect(extractSessionLocation("SILMO 2010")).toBeNull();
    expect(extractSessionLocation("SILMO PARIS")).toBeNull();
  });
});

describe("formatSessionYearLabel", () => {
  it("retourne localisation et année", () => {
    expect(formatSessionYearLabel("SILMO PARIS 2026")).toBe("PARIS 2026");
    expect(formatSessionYearLabel("SILMO SINGAPORE 2024")).toBe("SINGAPORE 2024");
  });

  it("normalise un millésime sur 2 chiffres", () => {
    expect(formatSessionYearLabel("Wine Paris & Vinexpo Paris 23")).toBe(
      "Paris & Vinexpo Paris 2023",
    );
  });

  it("retourne l’année seule si la localisation est absente", () => {
    expect(formatSessionYearLabel("SILMO 2010")).toBe("2010");
  });

  it("retourne le libellé brut si aucune année n’est détectée", () => {
    expect(formatSessionYearLabel("SILMO PARIS")).toBe("SILMO PARIS");
  });
});
