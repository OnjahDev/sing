import type { TFunction } from "i18next";
import type {
  ExhibitorPrioritizedFilter,
  ExhibitorPrioritizedSortField,
} from "@comexposium_vas/graphql";
import {
  prospectionStateLabel,
  sfStatusLabel,
} from "@/components/exhibitors/exhibitor-labels";
import { countryDisplayName } from "@/lib/country-display";
import {
  hasAnyFilter,
  isDiscreteFieldFiltered,
  isRangeFieldFiltered,
  parseDecimalFilterInput,
  type ExhibitorTableFilterState,
} from "@/lib/exhibitor-table-filter";
import type { ExhibitorTableSortState } from "@/lib/exhibitor-table-sort";

export type PrioritizedColumnFilterId =
  | "country"
  | "sfStatus"
  | "prospectionState"
  | "caHorsVas"
  | "caVas"
  | "surfaceStandNu"
  | "potentielVas";

export type PrioritizedAccountsColLabelKey =
  | "colName"
  | "colCountry"
  | "colSfStatus"
  | "colProspectionState"
  | "colCaHorsVas"
  | "colCaVas"
  | "colSurface"
  | "colPotentielVas"
  | "colIncrementVas"
  | "colSurfaceStandNu"
  | "colSurfaceStandNuPrec"
  | "colSurfaceDelta"
  | "colCaHorsVasPrec"
  | "colCaVasPrec"
  | "colAnneeParticipationPrec";

export const PRIORITIZED_SORT_FIELD_LABEL_KEYS: Record<
  ExhibitorPrioritizedSortField,
  PrioritizedAccountsColLabelKey
> = {
  COMPANY_NAME: "colName",
  COUNTRY: "colCountry",
  SF_STATUS: "colSfStatus",
  PROSPECTION_STATE: "colProspectionState",
  INCREMENT_VAS: "colIncrementVas",
  CA_HORS_VAS: "colCaHorsVas",
  CA_VAS: "colCaVas",
  SURFACE_STAND_NU: "colSurface",
  SURFACE_STAND_NU_PREC: "colSurfaceStandNuPrec",
  SURFACE_DELTA: "colSurfaceDelta",
  CA_HORS_VAS_PREC: "colCaHorsVasPrec",
  CA_VAS_PREC: "colCaVasPrec",
  ANNEE_PARTICIPATION_PREC: "colAnneeParticipationPrec",
  POTENTIEL_VAS: "colPotentielVas",
};

/** Clés min/max numériques ou décimales (hors filtres discrets `countries` / `sfStatuses`). */
type PrioritizedRangeFilterBoundKey = {
  [K in keyof ExhibitorPrioritizedFilter]: NonNullable<
    ExhibitorPrioritizedFilter[K]
  > extends string | number
    ? K
    : never;
}[keyof ExhibitorPrioritizedFilter];

export type PrioritizedRangeFilterSpec = {
  id: Exclude<
    PrioritizedColumnFilterId,
    "country" | "sfStatus" | "prospectionState"
  >;
  labelKey: PrioritizedAccountsColLabelKey;
  minKey: Extract<PrioritizedRangeFilterBoundKey, `min${string}`>;
  maxKey: Extract<PrioritizedRangeFilterBoundKey, `max${string}`>;
  parse: (raw: string) => string | number | null;
  numericKind: "decimal" | "integer";
};

export const PRIORITIZED_DECIMAL_RANGE_SPECS: PrioritizedRangeFilterSpec[] = [
  {
    id: "potentielVas",
    labelKey: "colPotentielVas",
    minKey: "minPotentielVas",
    maxKey: "maxPotentielVas",
    parse: parseDecimalFilterInput,
    numericKind: "decimal",
  },
  {
    id: "caVas",
    labelKey: "colCaVas",
    minKey: "minCaVas",
    maxKey: "maxCaVas",
    parse: parseDecimalFilterInput,
    numericKind: "decimal",
  },
  {
    id: "surfaceStandNu",
    labelKey: "colSurface",
    minKey: "minSurfaceStandNu",
    maxKey: "maxSurfaceStandNu",
    parse: parseDecimalFilterInput,
    numericKind: "decimal",
  },
  {
    id: "caHorsVas",
    labelKey: "colCaHorsVas",
    minKey: "minCaHorsVas",
    maxKey: "maxCaHorsVas",
    parse: parseDecimalFilterInput,
    numericKind: "decimal",
  },
];

export const PRIORITIZED_RANGE_BY_FILTER_ID: Record<
  Exclude<PrioritizedColumnFilterId, "country" | "sfStatus" | "prospectionState">,
  PrioritizedRangeFilterSpec
> = {
  potentielVas: PRIORITIZED_DECIMAL_RANGE_SPECS[0]!,
  caVas: PRIORITIZED_DECIMAL_RANGE_SPECS[1]!,
  surfaceStandNu: PRIORITIZED_DECIMAL_RANGE_SPECS[2]!,
  caHorsVas: PRIORITIZED_DECIMAL_RANGE_SPECS[3]!,
};

export type PrioritizedDiscreteFilterSpec = {
  id: "country" | "sfStatus" | "prospectionState";
  labelKey: PrioritizedAccountsColLabelKey;
  filterKey: "countries" | "sfStatuses" | "prospectionStates";
};

export const PRIORITIZED_DISCRETE_FILTER_SPECS: PrioritizedDiscreteFilterSpec[] =
  [
    { id: "country", labelKey: "colCountry", filterKey: "countries" },
    { id: "sfStatus", labelKey: "colSfStatus", filterKey: "sfStatuses" },
    {
      id: "prospectionState",
      labelKey: "colProspectionState",
      filterKey: "prospectionStates",
    },
  ];

export const PRIORITIZED_FILTER_SPECS = [
  ...PRIORITIZED_DISCRETE_FILTER_SPECS,
  ...PRIORITIZED_DECIMAL_RANGE_SPECS,
] as const;

export type AppliedViewItem = {
  kind: "sort" | "filter";
  columnLabel: string;
  valueLabel: string;
};

type SalespeopleT = TFunction<"salespeople">;
type ExhibitorsT = TFunction<"exhibitors">;

export type BuildPrioritizedAccountsViewSummaryParams = {
  sort: ExhibitorTableSortState;
  filter: ExhibitorTableFilterState;
  tSp: SalespeopleT;
  tEx: ExhibitorsT;
  locale: string;
};

export function hasPrioritizedAccountsCustomView(
  sort: ExhibitorTableSortState,
  filter: ExhibitorTableFilterState,
): boolean {
  return sort != null || hasAnyFilter(filter);
}

function prioritizedColLabel(
  tSp: SalespeopleT,
  labelKey: PrioritizedAccountsColLabelKey,
): string {
  return tSp(`detail.prioritizedAccounts.${labelKey}`);
}

function formatRangeBound(value: string | number | null | undefined): string | null {
  if (value == null) {
    return null;
  }
  if (typeof value === "number") {
    return String(value);
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function formatRangeValueLabel(
  tEx: ExhibitorsT,
  min: string | number | null | undefined,
  max: string | number | null | undefined,
): string | null {
  const minStr = formatRangeBound(min);
  const maxStr = formatRangeBound(max);
  if (minStr != null && maxStr != null) {
    return tEx("catalog.viewState.rangeBetween", { min: minStr, max: maxStr });
  }
  if (minStr != null) {
    return tEx("catalog.viewState.rangeFrom", { min: minStr });
  }
  if (maxStr != null) {
    return tEx("catalog.viewState.rangeTo", { max: maxStr });
  }
  return null;
}

function formatDiscreteFilterValue(
  spec: PrioritizedDiscreteFilterSpec,
  filter: ExhibitorPrioritizedFilter,
  tEx: ExhibitorsT,
  locale: string,
): string | null {
  if (spec.filterKey === "countries") {
    const codes = filter.countries;
    if (codes == null || codes.length === 0) {
      return null;
    }
    return codes
      .map((code) => countryDisplayName(code, locale) ?? code)
      .join(", ");
  }
  if (spec.filterKey === "prospectionStates") {
    const states = filter.prospectionStates;
    if (states == null || states.length === 0) {
      return null;
    }
    return states.map((s) => prospectionStateLabel(tEx, s)).join(", ");
  }
  const statuses = filter.sfStatuses;
  if (statuses == null || statuses.length === 0) {
    return null;
  }
  return statuses.map((s) => sfStatusLabel(tEx, s)).join(", ");
}

export function buildPrioritizedAccountsViewSummary({
  sort,
  filter,
  tSp,
  tEx,
  locale,
}: BuildPrioritizedAccountsViewSummaryParams): AppliedViewItem[] {
  const items: AppliedViewItem[] = [];

  if (sort != null) {
    const labelKey = PRIORITIZED_SORT_FIELD_LABEL_KEYS[sort.field];
    const directionLabel =
      sort.direction === "ASC"
        ? tEx("catalog.viewState.sortDirectionAsc")
        : tEx("catalog.viewState.sortDirectionDesc");
    items.push({
      kind: "sort",
      columnLabel: prioritizedColLabel(tSp, labelKey),
      valueLabel: directionLabel,
    });
  }

  if (filter == null) {
    return items;
  }

  for (const spec of PRIORITIZED_DISCRETE_FILTER_SPECS) {
    if (!isDiscreteFieldFiltered(filter, spec.filterKey)) {
      continue;
    }
    const valueLabel = formatDiscreteFilterValue(spec, filter, tEx, locale);
    if (valueLabel == null) {
      continue;
    }
    items.push({
      kind: "filter",
      columnLabel: prioritizedColLabel(tSp, spec.labelKey),
      valueLabel,
    });
  }

  for (const spec of PRIORITIZED_DECIMAL_RANGE_SPECS) {
    if (!isRangeFieldFiltered(filter, spec.minKey, spec.maxKey)) {
      continue;
    }
    const valueLabel = formatRangeValueLabel(
      tEx,
      filter[spec.minKey],
      filter[spec.maxKey],
    );
    if (valueLabel == null) {
      continue;
    }
    items.push({
      kind: "filter",
      columnLabel: prioritizedColLabel(tSp, spec.labelKey),
      valueLabel,
    });
  }

  return items;
}
