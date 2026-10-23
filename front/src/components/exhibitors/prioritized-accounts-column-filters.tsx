"use client";

import { useApolloClient } from "@apollo/client/react";
import {
  useCallback,
  useMemo,
  type Dispatch,
  type ReactNode,
  type SetStateAction,
} from "react";
import { useTranslation } from "react-i18next";
import {
  ExhibitorFilterOptionsDocument,
  type ExhibitorSfStatus,
  type ProspectionState,
} from "@comexposium_vas/graphql";
import { ColumnFilterButton } from "@/components/ui/column-filter/column-filter-button";
import {
  DiscreteFilterMenu,
  type DiscreteFilterOption,
} from "@/components/ui/column-filter/discrete-filter-menu";
import { RangeFilterMenu } from "@/components/ui/column-filter/range-filter-menu";
import {
  prospectionStateLabel,
  sfStatusLabel,
} from "@/components/exhibitors/exhibitor-labels";
import { PROSPECTION_STATES } from "@/lib/prospection-state";
import { countryDisplayName } from "@/lib/country-display";
import {
  isDiscreteFieldFiltered,
  isRangeFieldFiltered,
  setDiscreteFilter,
  setRangeFilter,
  type ExhibitorTableFilterState,
} from "@/lib/exhibitor-table-filter";
import {
  PRIORITIZED_DECIMAL_RANGE_SPECS,
  type PrioritizedColumnFilterId,
  type PrioritizedRangeFilterSpec,
} from "@/lib/prioritized-accounts-view-state";
import { useAppLocale } from "@/providers/locale-context";
import { activeSessionId } from "@/lib/edition-defaults";

export type { PrioritizedColumnFilterId } from "@/lib/prioritized-accounts-view-state";

const SF_STATUS_VALUES: ExhibitorSfStatus[] = [
  "NOT_CONTACTED",
  "CONTACTED_NO_RESPONSE",
  "CONTACTED_NO_DECISION",
  "INTEREST",
  "INTENTION",
  "OPTION",
  "WAITLIST",
  "VAS_PURCHASED",
  "REFUSED",
  "WITHDRAWN",
  "NA",
];

type UsePrioritizedColumnFiltersParams = {
  filter?: ExhibitorTableFilterState;
  onFilterChange?: Dispatch<SetStateAction<ExhibitorTableFilterState>>;
  filterContext?: { salespersonId?: string };
};

export function usePrioritizedColumnFilters({
  filter,
  onFilterChange,
  filterContext,
}: UsePrioritizedColumnFiltersParams): Partial<
  Record<PrioritizedColumnFilterId, ReactNode>
> {
  const { t: tEx } = useTranslation("exhibitors");
  const { t: tSp } = useTranslation("salespeople");
  const { locale } = useAppLocale();
  const client = useApolloClient();
  const filterable = onFilterChange != null;

  const loadCountryOptions = useCallback(async (): Promise<DiscreteFilterOption[]> => {
    const { data } = await client.query({
      query: ExhibitorFilterOptionsDocument,
      variables: {
        sessionId: activeSessionId(),
        salespersonId: filterContext?.salespersonId ?? null,
      },
      fetchPolicy: "cache-first",
    });
    const codes = data?.exhibitorFilterOptions?.countries ?? [];
    return codes.map((code) => ({
      value: code,
      label: countryDisplayName(code, locale) ?? code,
    }));
  }, [client, filterContext?.salespersonId, locale]);

  const loadSfStatusOptions = useCallback(async (): Promise<DiscreteFilterOption[]> => {
    return SF_STATUS_VALUES.map((status) => ({
      value: status,
      label: sfStatusLabel(tEx, status),
    }));
  }, [tEx]);

  const loadProspectionStateOptions = useCallback(async (): Promise<
    DiscreteFilterOption[]
  > => {
    return PROSPECTION_STATES.map((state) => ({
      value: state,
      label: prospectionStateLabel(tEx, state),
    }));
  }, [tEx]);

  const discreteSlot = useCallback(
    (
      columnLabel: string,
      key: "countries" | "sfStatuses" | "prospectionStates",
      loadOptions: () => Promise<DiscreteFilterOption[]>,
    ) => {
      if (!filterable) {
        return undefined;
      }
      const active = isDiscreteFieldFiltered(filter ?? null, key);
      return (
        <ColumnFilterButton
          active={active}
          ariaLabel={tEx("catalog.filters.activeBadgeAria", { column: columnLabel })}
        >
          <DiscreteFilterMenu
            value={filter?.[key] ?? null}
            loadOptions={loadOptions}
            onApply={(values) => {
              onFilterChange?.((prev) => {
                if (key === "sfStatuses") {
                  return setDiscreteFilter(
                    prev,
                    "sfStatuses",
                    values as ExhibitorSfStatus[] | null,
                  );
                }
                if (key === "prospectionStates") {
                  return setDiscreteFilter(
                    prev,
                    "prospectionStates",
                    values as ProspectionState[] | null,
                  );
                }
                return setDiscreteFilter(prev, "countries", values);
              });
            }}
          />
        </ColumnFilterButton>
      );
    },
    [filter, filterable, onFilterChange, tEx],
  );

  const rangeSlot = useCallback(
    (columnLabel: string, spec: PrioritizedRangeFilterSpec) => {
      if (!filterable) {
        return undefined;
      }
      const active = isRangeFieldFiltered(
        filter ?? null,
        spec.minKey,
        spec.maxKey,
      );
      const minVal = filter?.[spec.minKey];
      const maxVal = filter?.[spec.maxKey];
      const minStr =
        typeof minVal === "number" ? String(minVal) : (minVal as string | null) ?? null;
      const maxStr =
        typeof maxVal === "number" ? String(maxVal) : (maxVal as string | null) ?? null;

      return (
        <ColumnFilterButton
          active={active}
          ariaLabel={tEx("catalog.filters.activeBadgeAria", { column: columnLabel })}
        >
          <RangeFilterMenu
            min={minStr}
            max={maxStr}
            parseInput={spec.parse}
            numericKind={spec.numericKind}
            onApply={(min, max) => {
              const parsedMin = min != null ? spec.parse(min) : null;
              const parsedMax = max != null ? spec.parse(max) : null;
              onFilterChange?.((prev) =>
                setRangeFilter(
                  prev,
                  spec.minKey,
                  spec.maxKey,
                  parsedMin,
                  parsedMax,
                ),
              );
            }}
          />
        </ColumnFilterButton>
      );
    },
    [filter, filterable, onFilterChange, tEx],
  );

  return useMemo(() => {
    const col = (labelKey: string) =>
      tSp(`detail.prioritizedAccounts.${labelKey}` as "detail.prioritizedAccounts.colName");

    const slots: Partial<Record<PrioritizedColumnFilterId, ReactNode>> = {
      country: discreteSlot(col("colCountry"), "countries", loadCountryOptions),
      sfStatus: discreteSlot(col("colSfStatus"), "sfStatuses", loadSfStatusOptions),
      prospectionState: discreteSlot(
        col("colProspectionState"),
        "prospectionStates",
        loadProspectionStateOptions,
      ),
    };

    for (const spec of PRIORITIZED_DECIMAL_RANGE_SPECS) {
      slots[spec.id] = rangeSlot(col(spec.labelKey), spec);
    }

    return slots;
  }, [
    discreteSlot,
    rangeSlot,
    loadCountryOptions,
    loadSfStatusOptions,
    loadProspectionStateOptions,
    tSp,
  ]);
}
