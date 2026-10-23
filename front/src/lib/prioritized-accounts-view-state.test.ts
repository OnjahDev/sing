import { describe, expect, it } from "vitest";
import type { TFunction } from "i18next";
import {
  buildPrioritizedAccountsViewSummary,
  hasPrioritizedAccountsCustomView,
} from "./prioritized-accounts-view-state";

const tSp = ((key: string) => {
  const map: Record<string, string> = {
    "detail.prioritizedAccounts.colCountry": "Pays",
    "detail.prioritizedAccounts.colCaVas": "CA VAS",
    "detail.prioritizedAccounts.colIncrementVas": "Incrément VAS",
    "detail.prioritizedAccounts.colProspectionState": "État de prospection",
  };
  return map[key] ?? key;
}) as TFunction<"salespeople">;

const tEx = ((key: string, opts?: Record<string, string>) => {
  if (key === "catalog.viewState.sortDirectionAsc") {
    return "croissant";
  }
  if (key === "catalog.viewState.sortDirectionDesc") {
    return "décroissant";
  }
  if (key === "catalog.viewState.rangeFrom") {
    return `≥ ${opts?.min}`;
  }
  if (key === "catalog.viewState.rangeTo") {
    return `≤ ${opts?.max}`;
  }
  if (key === "catalog.viewState.rangeBetween") {
    return `${opts?.min} – ${opts?.max}`;
  }
  if (key.startsWith("sfStatus.")) {
    return key.replace("sfStatus.", "");
  }
  if (key.startsWith("prospectionState.")) {
    return key.replace("prospectionState.", "");
  }
  return key;
}) as TFunction<"exhibitors">;

describe("prioritized-accounts-view-state", () => {
  it("hasPrioritizedAccountsCustomView sans tri ni filtre", () => {
    expect(hasPrioritizedAccountsCustomView(null, null)).toBe(false);
  });

  it("hasPrioritizedAccountsCustomView avec tri", () => {
    expect(
      hasPrioritizedAccountsCustomView(
        { field: "CA_VAS", direction: "DESC" },
        null,
      ),
    ).toBe(true);
  });

  it("hasPrioritizedAccountsCustomView avec filtre", () => {
    expect(hasPrioritizedAccountsCustomView(null, { countries: ["FR"] })).toBe(
      true,
    );
  });

  it("buildPrioritizedAccountsViewSummary tri actif", () => {
    const items = buildPrioritizedAccountsViewSummary({
      sort: { field: "INCREMENT_VAS", direction: "ASC" },
      filter: null,
      tSp,
      tEx,
      locale: "fr",
    });
    expect(items).toHaveLength(1);
    expect(items[0]).toEqual({
      kind: "sort",
      columnLabel: "Incrément VAS",
      valueLabel: "croissant",
    });
  });

  it("buildPrioritizedAccountsViewSummary filtre discret pays", () => {
    const items = buildPrioritizedAccountsViewSummary({
      sort: null,
      filter: { countries: ["FR", "DE"] },
      tSp,
      tEx,
      locale: "fr",
    });
    expect(items).toHaveLength(1);
    expect(items[0]?.kind).toBe("filter");
    expect(items[0]?.columnLabel).toBe("Pays");
    expect(items[0]?.valueLabel).toContain("France");
    expect(items[0]?.valueLabel).toContain("Allemagne");
  });

  it("buildPrioritizedAccountsViewSummary filtre état de prospection", () => {
    const items = buildPrioritizedAccountsViewSummary({
      sort: null,
      filter: { prospectionStates: ["OPTION", "WAITLIST"] },
      tSp,
      tEx,
      locale: "fr",
    });
    expect(items).toHaveLength(1);
    expect(items[0]?.kind).toBe("filter");
    expect(items[0]?.columnLabel).toBe("État de prospection");
    expect(items[0]?.valueLabel).toBe("OPTION, WAITLIST");
  });

  it("buildPrioritizedAccountsViewSummary plage min seul", () => {
    const items = buildPrioritizedAccountsViewSummary({
      sort: null,
      filter: { minCaVas: "100" },
      tSp,
      tEx,
      locale: "fr",
    });
    expect(items[0]?.valueLabel).toBe("≥ 100");
  });

  it("buildPrioritizedAccountsViewSummary plage min et max", () => {
    const items = buildPrioritizedAccountsViewSummary({
      sort: null,
      filter: { minCaVas: "10", maxCaVas: "500" },
      tSp,
      tEx,
      locale: "fr",
    });
    expect(items[0]?.valueLabel).toBe("10 – 500");
  });

  it("buildPrioritizedAccountsViewSummary état vide", () => {
    expect(
      buildPrioritizedAccountsViewSummary({
        sort: null,
        filter: null,
        tSp,
        tEx,
        locale: "fr",
      }),
    ).toEqual([]);
  });
});
