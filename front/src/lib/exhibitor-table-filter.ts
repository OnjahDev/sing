import type {
  ExhibitorPrioritizedFilter,
  ExhibitorSfStatus,
  ProspectionState,
} from "@comexposium_vas/graphql";

export type ExhibitorTableFilterState = ExhibitorPrioritizedFilter | null;

export function hasAnyFilter(
  filter: ExhibitorTableFilterState,
): boolean {
  if (filter == null) {
    return false;
  }
  return Object.values(filter).some((v) => {
    if (v == null) {
      return false;
    }
    if (Array.isArray(v)) {
      return v.length > 0;
    }
    if (typeof v === "string") {
      return v.trim().length > 0;
    }
    return true;
  });
}

export function isDiscreteFieldFiltered(
  filter: ExhibitorTableFilterState,
  key: "countries" | "sfStatuses" | "prospectionStates",
): boolean {
  const values = filter?.[key];
  return values != null && values.length > 0;
}

export function isRangeFieldFiltered(
  filter: ExhibitorTableFilterState,
  minKey: keyof ExhibitorPrioritizedFilter,
  maxKey: keyof ExhibitorPrioritizedFilter,
): boolean {
  const min = filter?.[minKey];
  const max = filter?.[maxKey];
  if (typeof min === "number" || typeof max === "number") {
    return min != null || max != null;
  }
  const minStr = typeof min === "string" ? min.trim() : "";
  const maxStr = typeof max === "string" ? max.trim() : "";
  return minStr.length > 0 || maxStr.length > 0;
}

export function setDiscreteFilter(
  filter: ExhibitorTableFilterState,
  key: "countries",
  values: string[] | null,
): ExhibitorTableFilterState;
export function setDiscreteFilter(
  filter: ExhibitorTableFilterState,
  key: "sfStatuses",
  values: ExhibitorSfStatus[] | null,
): ExhibitorTableFilterState;
export function setDiscreteFilter(
  filter: ExhibitorTableFilterState,
  key: "prospectionStates",
  values: ProspectionState[] | null,
): ExhibitorTableFilterState;
export function setDiscreteFilter(
  filter: ExhibitorTableFilterState,
  key: "countries" | "sfStatuses" | "prospectionStates",
  values: string[] | null,
): ExhibitorTableFilterState {
  const next: ExhibitorPrioritizedFilter = { ...(filter ?? {}) };
  if (values == null || values.length === 0) {
    delete next[key];
  } else if (key === "sfStatuses") {
    next.sfStatuses = values as ExhibitorSfStatus[];
  } else if (key === "prospectionStates") {
    next.prospectionStates = values as ProspectionState[];
  } else {
    next.countries = values;
  }
  return Object.keys(next).length === 0 ? null : next;
}

export function setRangeFilter(
  filter: ExhibitorTableFilterState,
  minKey: keyof ExhibitorPrioritizedFilter,
  maxKey: keyof ExhibitorPrioritizedFilter,
  min: string | number | null,
  max: string | number | null,
): ExhibitorTableFilterState {
  const next: ExhibitorPrioritizedFilter = { ...(filter ?? {}) };

  const setOrDelete = (
    k: keyof ExhibitorPrioritizedFilter,
    v: string | number | null | undefined,
  ) => {
    if (v == null || (typeof v === "string" && v.trim() === "")) {
      delete next[k];
    } else {
      (next as Record<string, string | number>)[k] = v;
    }
  };

  setOrDelete(minKey, min);
  setOrDelete(maxKey, max);

  return Object.keys(next).length === 0 ? null : next;
}

export type RangeNumericInputKind = "decimal" | "integer";

/** Restreint la saisie aux caractères numériques autorisés pendant la frappe. */
export function restrictRangeNumericInput(
  raw: string,
  kind: RangeNumericInputKind,
): string {
  const v = raw.replace(/\s/g, "");
  if (v === "" || v === "-") {
    return v;
  }
  const sign = v.startsWith("-") ? "-" : "";
  const body = v.replace(/^-/, "");
  if (kind === "integer") {
    return sign + body.replace(/\D/g, "");
  }
  const normalized = body.replace(/,/g, ".");
  const digitsAndDots = normalized.replace(/[^\d.]/g, "");
  const dotIdx = digitsAndDots.indexOf(".");
  if (dotIdx === -1) {
    return sign + digitsAndDots;
  }
  const intPart = digitsAndDots.slice(0, dotIdx);
  const fracPart = digitsAndDots.slice(dotIdx + 1).replace(/\./g, "");
  return `${sign}${intPart}.${fracPart}`;
}

export function parseDecimalFilterInput(raw: string): string | null {
  const trimmed = raw.trim().replace(/\s/g, "").replace(",", ".");
  if (!trimmed) {
    return null;
  }
  if (!/^-?\d+(\.\d+)?$/.test(trimmed)) {
    return null;
  }
  return trimmed;
}

export function parseIntFilterInput(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) {
    return null;
  }
  if (!/^-?\d+$/.test(trimmed)) {
    return null;
  }
  const n = Number.parseInt(trimmed, 10);
  return Number.isFinite(n) ? n : null;
}

export function toGraphqlFilter(
  filter: ExhibitorTableFilterState,
): ExhibitorPrioritizedFilter | null {
  if (filter == null || !hasAnyFilter(filter)) {
    return null;
  }
  return filter;
}
