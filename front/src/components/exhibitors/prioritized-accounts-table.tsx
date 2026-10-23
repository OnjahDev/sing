"use client";

import {
  type CSSProperties,
  type Dispatch,
  type SetStateAction,
} from "react";
import { Link, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { ChevronRightIcon } from "lucide-react";
import { ExhibitorCountryFlag } from "@/components/exhibitors/exhibitor-country-flag";
import { ExhibitorSfStatusBadge } from "@/components/exhibitors/exhibitor-sf-status-badge";
import { FidelityBadge } from "@/components/exhibitors/fidelity-badge";
import { ProspectionStateBadge } from "@/components/exhibitors/prospection-state-badge";
import { computeAbsoluteDelta } from "@/lib/kpi-delta";
import { isProspectState } from "@/lib/prospection-state";
import {
  DeltaEurCell,
  DeltaSurfaceCell,
} from "@/components/exhibitors/prio-delta-cells";
import { PotentielVasCell } from "@/components/exhibitors/potentiel-vas-cell";
import type {
  ExhibitorFidelity,
  ExhibitorSfStatus,
  ProspectionState,
} from "@comexposium_vas/graphql";
import {
  PrioColumnHeader,
  SortablePrioColumnHeader,
} from "@/components/exhibitors/prio-column-header";
import type {
  ExhibitorPrioritizedSortField,
  ExhibitorPrioritizedSortInput,
} from "@comexposium_vas/graphql";
import {
  cycleExhibitorTableSort,
  sortDirectionForField,
  type ExhibitorTableSortState,
} from "@/lib/exhibitor-table-sort";
import type { ExhibitorTableFilterState } from "@/lib/exhibitor-table-filter";
import { usePrioritizedColumnFilters } from "@/components/exhibitors/prioritized-accounts-column-filters";
import { rankBadgeSpanClassName } from "@/lib/rank-badge-styles";
import { formatMoney } from "@/lib/format-money";
import type { AppLocale } from "@/providers/locale-context";
import { formatSquareMetersFromDecimalString } from "@/lib/format-square-meters";
import { useAppLocale } from "@/providers/locale-context";
import { useActiveSession } from "@/providers/session-context";
import { cn } from "@/lib/utils";
import { DataTable } from "@/components/ui/data-table";
import { TruncatedTextWithTooltip } from "@/components/ui/truncated-text-with-tooltip";
import {
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

const cellNowrap = "whitespace-nowrap";
const headCell = cn(cellNowrap, "px-3");
const nameCol = "w-[220px] max-w-[220px]";
const nameHead = cn(headCell, nameCol);
const nameCell = cn(nameCol, "overflow-hidden px-3 align-middle font-medium");
const centerHead = cn(headCell, "text-center");
const numHead = cn(headCell, "text-right");
const numCell = cn(
  cellNowrap,
  "min-w-[5.5rem] pl-3 pr-4 text-right align-middle font-mono text-muted-foreground text-xs tabular-nums",
);
const centerCell = cn(cellNowrap, "px-3 text-center align-middle");
const pairValueHead = cn(numHead, "pl-5 pr-1");
const pairDeltaHead = cn(
  numHead,
  "pl-1 pr-3 text-[0.625rem] font-normal text-muted-foreground/70",
);
const pairValueCell = cn(numCell, "pl-5 pr-1 text-foreground");
const pairDeltaCell = cn(numCell, "pl-1 pr-3");

const rankColWidth = "4.5rem";
const rankColClass =
  "box-border w-[var(--prio-rank-col-width)] min-w-[var(--prio-rank-col-width)] max-w-[var(--prio-rank-col-width)]";
const rankColPadding = "pl-3 pr-1";

const stickyEdgeShadowRight =
  "shadow-[inset_-1px_0_0_0_var(--border),2px_0_4px_-2px_rgba(0,0,0,0.06)]";
const stickyEdgeShadowLeft =
  "shadow-[inset_1px_0_0_0_var(--border),-2px_0_4px_-2px_rgba(0,0,0,0.06)]";

const stickyLeftRank = cn("sticky left-0 z-10 bg-card", stickyEdgeShadowRight);
const stickyLeftName = cn(
  "sticky left-[var(--prio-rank-col-width)] z-10 bg-card",
  stickyEdgeShadowRight,
);
const stickyRightAction = cn(
  "sticky right-0 z-10 bg-card",
  stickyEdgeShadowLeft,
);

const stickyBodyHover = "group-hover:bg-muted";
const stickyBodyLeftRank = cn(stickyLeftRank, stickyBodyHover);
const stickyBodyLeftName = cn(stickyLeftName, stickyBodyHover);
const stickyBodyRightAction = cn(stickyRightAction, stickyBodyHover);

function stickyHeadLeftRank(stickyHeader: boolean) {
  return cn(stickyLeftRank, stickyHeader && "top-0 z-30");
}

function stickyHeadLeftName(stickyHeader: boolean) {
  return cn(stickyLeftName, stickyHeader && "top-0 z-30");
}

function stickyHeadRightAction(stickyHeader: boolean) {
  return cn(stickyRightAction, stickyHeader && "top-0 z-30");
}

export type PrioritizedExhibitorNode = {
  id: string;
  companyName: string;
  country?: string | null;
  affiliatedCountry?: string | null;
  sfStatus?: ExhibitorSfStatus | null;
  /** État de prospection SF — null si indisponible (lake/import). */
  prospectionState?: ProspectionState | null;
  /** Surface demandée (m², décimal sérialisé) — null si le champ SF est absent. */
  requestedSurfaceSqm?: string | null;
  fidelity?: ExhibitorFidelity | null;
  nbEditions?: number | null;
  caHorsVas?: string | null;
  caVas?: string | null;
  surfaceStandNu?: string | null;
  surfaceStandNuPrec?: string | null;
  caHorsVasPrec?: string | null;
  caVasPrec?: string | null;
  anneeParticipationPrec?: number | null;
  potentielVas?: string | null;
  incrementVas?: string | null;
  surfaceDelta?: string | null;
};

export type PrioritizedAccountsEdge = {
  rank: number;
  node: PrioritizedExhibitorNode;
};

const COLUMN_COUNT = 13;

type PrioritizedAccountsTableProps = {
  edges: PrioritizedAccountsEdge[];
  exhibitorPath: (id: string) => string;
  exhibitorLinkState?: (id: string) => object | undefined;
  stickyHeader?: boolean;
  sort?: ExhibitorTableSortState;
  onSortChange?: (sort: ExhibitorPrioritizedSortInput | null) => void;
  filter?: ExhibitorTableFilterState;
  onFilterChange?: Dispatch<SetStateAction<ExhibitorTableFilterState>>;
  filterContext?: { salespersonId?: string };
  bodyLoading?: boolean;
};

function formatEuro(
  value: string | null | undefined,
  locale: AppLocale,
): string {
  if (value == null) {
    return "—";
  }
  return formatMoney({ value, variant: "integer", locale });
}

function formatSurface(
  value: string | null | undefined,
  locale: string,
): string {
  return value != null
    ? formatSquareMetersFromDecimalString(value, locale)
    : "—";
}

export function PrioritizedAccountsTable({
  edges,
  exhibitorPath,
  exhibitorLinkState,
  stickyHeader = false,
  sort,
  onSortChange,
  filter,
  onFilterChange,
  filterContext,
  bodyLoading = false,
}: PrioritizedAccountsTableProps) {
  const { t } = useTranslation("salespeople");
  const { locale } = useAppLocale();
  const { activeSession } = useActiveSession();
  const salon = activeSession?.displayName ?? "";
  const navigate = useNavigate();

  const columnFilters = usePrioritizedColumnFilters({
    filter,
    onFilterChange,
    filterContext,
  });

  const sortable = onSortChange != null;
  const toggleSort = (field: ExhibitorPrioritizedSortField) => {
    onSortChange?.(cycleExhibitorTableSort(sort ?? null, field));
  };

  const sortAria = (field: ExhibitorPrioritizedSortField, label: string) => {
    const dir = sortDirectionForField(sort ?? null, field);
    if (dir == null) {
      return t("detail.prioritizedAccounts.sortColumnInactive", { column: label });
    }
    return dir === "ASC"
      ? t("detail.prioritizedAccounts.sortColumnAsc", { column: label })
      : t("detail.prioritizedAccounts.sortColumnDesc", { column: label });
  };

  const vsPrevLabel = t("detail.prioritizedAccounts.colVsPrev");

  return (
    <DataTable
      className={cn(
        "rounded-none border-0",
        stickyHeader && "overflow-visible",
      )}
    >
      <table
        className="w-max min-w-full caption-bottom text-sm"
        style={{ "--prio-rank-col-width": rankColWidth } as CSSProperties}
      >
        <colgroup>
          <col style={{ width: "var(--prio-rank-col-width)" }} />
          <col style={{ width: "220px" }} />
          <col />
          <col />
          <col />
          <col />
          <col />
          <col />
          <col />
          <col />
          <col />
          <col />
          <col />
        </colgroup>
        <TableHeader>
          <TableRow
            className={cn(
              stickyHeader &&
                "sticky top-0 z-20 border-b bg-card shadow-sm [&_th]:bg-card",
            )}
          >
            <TableHead
              className={cn(
                centerHead,
                rankColClass,
                rankColPadding,
                stickyHeadLeftRank(stickyHeader),
              )}
            >
              <PrioColumnHeader
                label={t("detail.prioritizedAccounts.colRank")}
                description={t("detail.prioritizedAccounts.colRankDesc")}
              />
            </TableHead>
            <TableHead className={cn(nameHead, stickyHeadLeftName(stickyHeader))}>
              {sortable ? (
                <SortablePrioColumnHeader
                  label={t("detail.prioritizedAccounts.colName")}
                  description={t("detail.prioritizedAccounts.colNameDesc")}
                  sortField="COMPANY_NAME"
                  sortDirection={sortDirectionForField(sort ?? null, "COMPANY_NAME")}
                  onSortToggle={toggleSort}
                  sortAriaLabel={sortAria(
                    "COMPANY_NAME",
                    t("detail.prioritizedAccounts.colName"),
                  )}
                />
              ) : (
                <PrioColumnHeader
                  label={t("detail.prioritizedAccounts.colName")}
                  description={t("detail.prioritizedAccounts.colNameDesc")}
                />
              )}
            </TableHead>
            <TableHead className={cn(centerHead, "w-16 min-w-16")}>
              {sortable ? (
                <SortablePrioColumnHeader
                  label={t("detail.prioritizedAccounts.colCountry")}
                  description={t("detail.prioritizedAccounts.colCountryDesc")}
                  sortField="COUNTRY"
                  sortDirection={sortDirectionForField(sort ?? null, "COUNTRY")}
                  onSortToggle={toggleSort}
                  sortAriaLabel={sortAria(
                    "COUNTRY",
                    t("detail.prioritizedAccounts.colCountry"),
                  )}
                  filterSlot={columnFilters.country}
                />
              ) : (
                <PrioColumnHeader
                  label={t("detail.prioritizedAccounts.colCountry")}
                  description={t("detail.prioritizedAccounts.colCountryDesc")}
                  filterSlot={columnFilters.country}
                />
              )}
            </TableHead>
            <TableHead className={cn(centerHead, "min-w-0")}>
              {sortable ? (
                <SortablePrioColumnHeader
                  label={t("detail.prioritizedAccounts.colSfStatus")}
                  description={t("detail.prioritizedAccounts.colSfStatusDesc")}
                  sortField="SF_STATUS"
                  sortDirection={sortDirectionForField(sort ?? null, "SF_STATUS")}
                  onSortToggle={toggleSort}
                  sortAriaLabel={sortAria(
                    "SF_STATUS",
                    t("detail.prioritizedAccounts.colSfStatus"),
                  )}
                  filterSlot={columnFilters.sfStatus}
                />
              ) : (
                <PrioColumnHeader
                  label={t("detail.prioritizedAccounts.colSfStatus")}
                  description={t("detail.prioritizedAccounts.colSfStatusDesc")}
                  filterSlot={columnFilters.sfStatus}
                />
              )}
            </TableHead>
            <TableHead className={cn(centerHead, "min-w-0")}>
              {sortable ? (
                <SortablePrioColumnHeader
                  label={t("detail.prioritizedAccounts.colProspectionState")}
                  description={t(
                    "detail.prioritizedAccounts.colProspectionStateDesc",
                  )}
                  className="justify-center"
                  sortField="PROSPECTION_STATE"
                  sortDirection={sortDirectionForField(
                    sort ?? null,
                    "PROSPECTION_STATE",
                  )}
                  onSortToggle={toggleSort}
                  sortAriaLabel={sortAria(
                    "PROSPECTION_STATE",
                    t("detail.prioritizedAccounts.colProspectionState"),
                  )}
                  filterSlot={columnFilters.prospectionState}
                />
              ) : (
                <PrioColumnHeader
                  label={t("detail.prioritizedAccounts.colProspectionState")}
                  description={t(
                    "detail.prioritizedAccounts.colProspectionStateDesc",
                  )}
                  className="justify-center"
                  filterSlot={columnFilters.prospectionState}
                />
              )}
            </TableHead>
            <TableHead className={numHead}>
              {sortable ? (
                <SortablePrioColumnHeader
                  label={t("detail.prioritizedAccounts.colPotentielVas")}
                  description={t("detail.prioritizedAccounts.colPotentielVasDesc")}
                  className="justify-end"
                  sortField="POTENTIEL_VAS"
                  sortDirection={sortDirectionForField(sort ?? null, "POTENTIEL_VAS")}
                  onSortToggle={toggleSort}
                  sortAriaLabel={sortAria(
                    "POTENTIEL_VAS",
                    t("detail.prioritizedAccounts.colPotentielVas"),
                  )}
                  filterSlot={columnFilters.potentielVas}
                />
              ) : (
                <PrioColumnHeader
                  label={t("detail.prioritizedAccounts.colPotentielVas")}
                  description={t("detail.prioritizedAccounts.colPotentielVasDesc")}
                  className="justify-end"
                  filterSlot={columnFilters.potentielVas}
                />
              )}
            </TableHead>
            <TableHead className={numHead}>
              {sortable ? (
                <SortablePrioColumnHeader
                  label={t("detail.prioritizedAccounts.colCaHorsVas")}
                  description={t("detail.prioritizedAccounts.colCaHorsVasDesc", { salon })}
                  className="justify-end"
                  sortField="CA_HORS_VAS"
                  sortDirection={sortDirectionForField(sort ?? null, "CA_HORS_VAS")}
                  onSortToggle={toggleSort}
                  sortAriaLabel={sortAria(
                    "CA_HORS_VAS",
                    t("detail.prioritizedAccounts.colCaHorsVas"),
                  )}
                  filterSlot={columnFilters.caHorsVas}
                />
              ) : (
                <PrioColumnHeader
                  label={t("detail.prioritizedAccounts.colCaHorsVas")}
                  description={t("detail.prioritizedAccounts.colCaHorsVasDesc", { salon })}
                  className="justify-end"
                  filterSlot={columnFilters.caHorsVas}
                />
              )}
            </TableHead>
            <TableHead className={pairValueHead}>
              {sortable ? (
                <SortablePrioColumnHeader
                  label={t("detail.prioritizedAccounts.colCaVas")}
                  description={t("detail.prioritizedAccounts.colCaVasDesc", { salon })}
                  className="justify-end"
                  sortField="CA_VAS"
                  sortDirection={sortDirectionForField(sort ?? null, "CA_VAS")}
                  onSortToggle={toggleSort}
                  sortAriaLabel={sortAria(
                    "CA_VAS",
                    t("detail.prioritizedAccounts.colCaVas"),
                  )}
                  filterSlot={columnFilters.caVas}
                />
              ) : (
                <PrioColumnHeader
                  label={t("detail.prioritizedAccounts.colCaVas")}
                  description={t("detail.prioritizedAccounts.colCaVasDesc", { salon })}
                  className="justify-end"
                  filterSlot={columnFilters.caVas}
                />
              )}
            </TableHead>
            <TableHead className={pairDeltaHead}>
              <PrioColumnHeader
                label={vsPrevLabel}
                description={t("detail.prioritizedAccounts.colVsPrevDesc")}
                className="justify-end"
              />
            </TableHead>
            <TableHead className={pairValueHead}>
              {sortable ? (
                <SortablePrioColumnHeader
                  label={t("detail.prioritizedAccounts.colSurface")}
                  description={t("detail.prioritizedAccounts.colSurfaceDesc", { salon })}
                  className="justify-end"
                  sortField="SURFACE_STAND_NU"
                  sortDirection={sortDirectionForField(sort ?? null, "SURFACE_STAND_NU")}
                  onSortToggle={toggleSort}
                  sortAriaLabel={sortAria(
                    "SURFACE_STAND_NU",
                    t("detail.prioritizedAccounts.colSurface"),
                  )}
                  filterSlot={columnFilters.surfaceStandNu}
                />
              ) : (
                <PrioColumnHeader
                  label={t("detail.prioritizedAccounts.colSurface")}
                  description={t("detail.prioritizedAccounts.colSurfaceDesc", { salon })}
                  className="justify-end"
                  filterSlot={columnFilters.surfaceStandNu}
                />
              )}
            </TableHead>
            <TableHead className={pairDeltaHead}>
              <PrioColumnHeader
                label={vsPrevLabel}
                description={t("detail.prioritizedAccounts.colVsPrevDesc")}
                className="justify-end"
              />
            </TableHead>
            <TableHead className={centerHead}>
              <PrioColumnHeader
                label={t("detail.prioritizedAccounts.colFidelity")}
                description={t("detail.prioritizedAccounts.colFidelityDesc")}
                className="justify-center"
              />
            </TableHead>
            <TableHead
              className={cn(
                centerHead,
                "w-10 min-w-10 px-2",
                stickyHeadRightAction(stickyHeader),
              )}
            />
          </TableRow>
        </TableHeader>
        <TableBody>
          {bodyLoading ? (
            <TableRow>
              <TableCell
                colSpan={COLUMN_COUNT}
                className="px-4 py-8 text-center text-muted-foreground text-sm"
              >
                {t("detail.prioritizedAccounts.loading")}
              </TableCell>
            </TableRow>
          ) : null}
          {!bodyLoading
            ? edges.map((edge, index) => {
                const ex = edge.node;
                const listRank = edge.rank ?? index + 1;
                // Real SF prospection data (both nullable → degrade gracefully).
                const prospectionState = ex.prospectionState ?? null;
                const isProspect =
                  prospectionState != null && isProspectState(prospectionState);
                const requestedSurface = ex.requestedSurfaceSqm ?? null;
                const path = exhibitorPath(ex.id);
                const linkState = exhibitorLinkState?.(ex.id);
                const goToExhibitor = () => {
                  void navigate(
                    path,
                    linkState != null ? { state: linkState } : undefined,
                  );
                };
                return (
                  <TableRow
                    key={ex.id}
                    className="group cursor-pointer"
                    tabIndex={0}
                    aria-label={`${ex.companyName}. ${t("detail.prioritizedAccounts.viewDetail")}`}
                    onClick={goToExhibitor}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        goToExhibitor();
                      }
                    }}
                  >
                    <TableCell
                      className={cn(
                        cellNowrap,
                        rankColClass,
                        rankColPadding,
                        "align-middle text-center",
                        stickyBodyLeftRank,
                      )}
                    >
                      <span
                        className={cn(
                          rankBadgeSpanClassName(listRank),
                          "mx-auto",
                        )}
                        title={t("detail.prioritizedAccounts.rankBadgeTitle")}
                      >
                        {listRank}
                      </span>
                    </TableCell>
                    <TableCell className={cn(nameCell, stickyBodyLeftName)}>
                      <TruncatedTextWithTooltip
                        text={ex.companyName}
                        className="text-primary"
                      />
                    </TableCell>
                    <TableCell className={cn(centerCell, "w-16 min-w-16")}>
                      <div className="flex justify-center">
                        <ExhibitorCountryFlag
                          country={ex.country}
                          affiliatedCountry={ex.affiliatedCountry}
                        />
                      </div>
                    </TableCell>
                    <TableCell className={cn(centerCell, "min-w-0")}>
                      <div className="flex justify-center">
                        <ExhibitorSfStatusBadge sfStatus={ex.sfStatus} />
                      </div>
                    </TableCell>
                    <TableCell className={cn(centerCell, "min-w-0")}>
                      <div className="flex justify-center">
                        <ProspectionStateBadge state={prospectionState} />
                      </div>
                    </TableCell>
                    <TableCell className={numCell}>
                      <PotentielVasCell
                        potentielVas={ex.potentielVas}
                        incrementVas={ex.incrementVas}
                        caVas={ex.caVas}
                        locale={locale}
                      />
                    </TableCell>
                    <TableCell className={numCell}>
                      {isProspect
                        ? t("detail.prioritizedAccounts.caHorsVasToConfirm")
                        : formatEuro(ex.caHorsVas, locale)}
                    </TableCell>
                    <TableCell className={pairValueCell}>
                      {formatEuro(ex.caVas, locale)}
                    </TableCell>
                    <TableCell className={pairDeltaCell}>
                      <DeltaEurCell
                        current={ex.caVas}
                        previous={ex.caVasPrec}
                        comparisonYear={ex.anneeParticipationPrec}
                        previousTooltipLabel={t(
                          "detail.prioritizedAccounts.tooltipCaVasPrecLabel",
                        )}
                        locale={locale}
                      />
                    </TableCell>
                    <TableCell className={pairValueCell}>
                      {isProspect ? (
                        requestedSurface != null ? (
                          <span className="inline-flex items-baseline justify-end gap-1">
                            {formatSurface(requestedSurface, locale)}
                            <span className="font-normal text-[0.625rem] text-muted-foreground/70">
                              {t(
                                "detail.prioritizedAccounts.surfaceRequestedSuffix",
                              )}
                            </span>
                          </span>
                        ) : (
                          "—"
                        )
                      ) : (
                        formatSurface(ex.surfaceStandNu, locale)
                      )}
                    </TableCell>
                    <TableCell className={pairDeltaCell}>
                      <DeltaSurfaceCell
                        surfaceDelta={
                          isProspect
                            ? computeAbsoluteDelta(
                                requestedSurface,
                                ex.surfaceStandNuPrec,
                              )
                            : ex.surfaceDelta
                        }
                        surfaceStandNuPrec={ex.surfaceStandNuPrec}
                        comparisonYear={ex.anneeParticipationPrec}
                        locale={locale}
                      />
                    </TableCell>
                    <TableCell className={centerCell}>
                      {ex.fidelity ? (
                        <FidelityBadge
                          fidelity={ex.fidelity}
                          nbEditions={ex.nbEditions}
                        />
                      ) : (
                        "—"
                      )}
                    </TableCell>
                    <TableCell
                      className={cn(
                        centerCell,
                        "w-10 min-w-10 px-2",
                        stickyBodyRightAction,
                      )}
                    >
                      <Link
                        to={path}
                        state={linkState}
                        tabIndex={-1}
                        onClick={(e) => e.stopPropagation()}
                        className="mx-auto inline-flex size-8 items-center justify-center rounded-md text-primary transition-colors hover:bg-primary/10 hover:text-primary"
                        aria-label={t("detail.prioritizedAccounts.viewDetail")}
                      >
                        <ChevronRightIcon className="size-4" aria-hidden />
                      </Link>
                    </TableCell>
                  </TableRow>
                );
              })
            : null}
        </TableBody>
      </table>
    </DataTable>
  );
}
