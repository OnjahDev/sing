import type { ApolloClient } from "@apollo/client";
import type { DocumentNode } from "graphql";
import type { TFunction } from "i18next";
import type { ExhibitorFidelity } from "@comexposium_vas/graphql";
import {
  fidelityLabel,
  prospectionStateLabel,
  sfStatusLabel,
} from "@/components/exhibitors/exhibitor-labels";
import { countryDisplayName } from "@/lib/country-display";
import {
  computeYoYRatio,
  coerceDecimal,
  formatDeltaPct,
} from "@/lib/kpi-delta";
import { formatMoney } from "@/lib/format-money";
import { formatSquareMetersFromDecimalString } from "@/lib/format-square-meters";
import type { PrioritizedAccountsEdge } from "@/components/exhibitors/prioritized-accounts-table";

const PAGE_SIZE = 100;

/**
 * Both prioritized-accounts connections page over the same `Exhibitor`, but expose it
 * under a different edge field: `exhibitors` uses `node`, `salespersonExhibitors` uses
 * `exhibitor`. Only one of the two is ever set.
 */
type ConnectionEdge = {
  rank: number;
  node?: PrioritizedAccountsEdge["node"] | null;
  exhibitor?: PrioritizedAccountsEdge["node"] | null;
};

type ConnectionShape = {
  edges: ConnectionEdge[];
  pageInfo: {
    hasNextPage: boolean;
    endCursor: string | null;
  };
};

function edgeExhibitor(edge: ConnectionEdge): PrioritizedAccountsEdge["node"] {
  const exhibitor = edge.node ?? edge.exhibitor;
  if (!exhibitor) {
    throw new Error(
      "Export CSV : arête sans exposant (champ `node` / `exhibitor` absent).",
    );
  }
  return exhibitor;
}

type ExportQueryData = {
  exhibitors?: ConnectionShape;
  salespersonExhibitors?: ConnectionShape;
};

function csvEscape(value: string): string {
  if (/[;"\n\r]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

function formatDeltaEurExport(
  current: string | null | undefined,
  previous: string | null | undefined,
  locale: "fr" | "en",
  t: TFunction<"salespeople">,
): string {
  const curr = coerceDecimal(current) ?? 0;
  const prev = coerceDecimal(previous);
  if (prev == null || prev === 0) {
    return curr > 0
      ? t("detail.prioritizedAccounts.deltaNew")
      : t("detail.prioritizedAccounts.deltaNone");
  }
  if (curr === prev) {
    return t("detail.prioritizedAccounts.deltaStable");
  }
  const delta = curr - prev;
  const formatted = formatMoney({
    value: String(Math.abs(delta)),
    variant: "integer",
    locale,
  });
  return delta > 0 ? `+${formatted}` : `-${formatted}`;
}

function formatDeltaPctExport(
  current: string | null | undefined,
  previous: string | null | undefined,
  t: TFunction<"salespeople">,
): string {
  const curr = coerceDecimal(current) ?? 0;
  const prev = coerceDecimal(previous);
  if (prev == null || prev === 0) {
    return curr > 0
      ? t("detail.prioritizedAccounts.deltaNew")
      : t("detail.prioritizedAccounts.deltaNone");
  }
  if (curr === 0) {
    return "-100 %";
  }
  const ratio = computeYoYRatio(current, previous);
  if (ratio == null || ratio === 0) {
    return t("detail.prioritizedAccounts.deltaStable");
  }
  const pct = formatDeltaPct(ratio);
  return ratio > 0 ? `+${pct} %` : `${pct} %`;
}

function formatSurfaceDeltaExport(
  surfaceDelta: string | null | undefined,
  locale: "fr" | "en",
  t: TFunction<"salespeople">,
): string {
  const delta = coerceDecimal(surfaceDelta);
  if (delta == null) {
    return t("detail.prioritizedAccounts.deltaNone");
  }
  if (delta === 0) {
    return t("detail.prioritizedAccounts.deltaSurfaceZero");
  }
  const abs = Math.abs(delta);
  const formatted = new Intl.NumberFormat(locale === "en" ? "en-GB" : "fr-FR", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 1,
  }).format(abs);
  return delta > 0 ? `+${formatted} m²` : `-${formatted} m²`;
}

function edgeToRow(
  edge: PrioritizedAccountsEdge,
  locale: "fr" | "en",
  tSp: TFunction<"salespeople">,
  tEx: TFunction<"exhibitors">,
): string[] {
  const ex = edge.node;
  const countryCode = ex.affiliatedCountry ?? ex.country ?? "";
  const country =
    countryCode !== ""
      ? (countryDisplayName(countryCode, locale) ?? countryCode)
      : "";
  const sfStatus =
    ex.sfStatus != null ? sfStatusLabel(tEx, ex.sfStatus) : "";
  const prospectionState =
    ex.prospectionState != null
      ? prospectionStateLabel(tEx, ex.prospectionState)
      : "";
  const fidelity =
    ex.fidelity != null
      ? fidelityLabel(tEx, ex.fidelity as ExhibitorFidelity)
      : "";

  return [
    String(edge.rank),
    ex.companyName,
    country,
    sfStatus,
    prospectionState,
    ex.potentielVas != null
      ? formatMoney({ value: ex.potentielVas, variant: "integer", locale })
      : "",
    ex.incrementVas != null
      ? formatMoney({ value: ex.incrementVas, variant: "integer", locale })
      : "",
    ex.caVas != null
      ? formatMoney({ value: ex.caVas, variant: "integer", locale })
      : "",
    formatDeltaEurExport(ex.caVas, ex.caVasPrec, locale, tSp),
    ex.caVasPrec != null
      ? formatMoney({ value: ex.caVasPrec, variant: "integer", locale })
      : "",
    ex.surfaceStandNu != null
      ? formatSquareMetersFromDecimalString(ex.surfaceStandNu, locale)
      : "",
    formatSurfaceDeltaExport(ex.surfaceDelta, locale, tSp),
    ex.surfaceStandNuPrec != null
      ? formatSquareMetersFromDecimalString(ex.surfaceStandNuPrec, locale)
      : "",
    ex.requestedSurfaceSqm != null
      ? formatSquareMetersFromDecimalString(ex.requestedSurfaceSqm, locale)
      : "",
    ex.caHorsVas != null
      ? formatMoney({ value: ex.caHorsVas, variant: "integer", locale })
      : "",
    formatDeltaPctExport(ex.caHorsVas, ex.caHorsVasPrec, tSp),
    ex.caHorsVasPrec != null
      ? formatMoney({ value: ex.caHorsVasPrec, variant: "integer", locale })
      : "",
    ex.anneeParticipationPrec != null ? String(ex.anneeParticipationPrec) : "",
    fidelity,
    ex.nbEditions != null ? String(ex.nbEditions) : "",
  ];
}

export type PrioritizedAccountsCsvExportParams = {
  client: ApolloClient;
  queryDocument: DocumentNode;
  variables: Record<string, unknown>;
  connectionKey: "exhibitors" | "salespersonExhibitors";
  locale: "fr" | "en";
  tSp: TFunction<"salespeople">;
  tEx: TFunction<"exhibitors">;
  filename: string;
};

export async function exportPrioritizedAccountsCsv({
  client,
  queryDocument,
  variables,
  connectionKey,
  locale,
  tSp,
  tEx,
  filename,
}: PrioritizedAccountsCsvExportParams): Promise<void> {
  const headers = [
    tSp("detail.prioritizedAccounts.colRank"),
    tSp("detail.prioritizedAccounts.colName"),
    tSp("detail.prioritizedAccounts.colCountry"),
    tSp("detail.prioritizedAccounts.colSfStatus"),
    tSp("detail.prioritizedAccounts.colProspectionState"),
    tSp("detail.prioritizedAccounts.colPotentielVas"),
    tSp("detail.prioritizedAccounts.colIncrementVas"),
    tSp("detail.prioritizedAccounts.colCaVas"),
    `${tSp("detail.prioritizedAccounts.colCaVas")} Δ`,
    `${tSp("detail.prioritizedAccounts.colCaVas")} (${tSp("detail.prioritizedAccounts.csvPrevSuffix")})`,
    tSp("detail.prioritizedAccounts.colSurface"),
    `${tSp("detail.prioritizedAccounts.colSurface")} Δ`,
    `${tSp("detail.prioritizedAccounts.colSurface")} (${tSp("detail.prioritizedAccounts.csvPrevSuffix")})`,
    tSp("detail.prioritizedAccounts.colRequestedSurface"),
    tSp("detail.prioritizedAccounts.colCaHorsVas"),
    `${tSp("detail.prioritizedAccounts.colCaHorsVas")} Δ %`,
    `${tSp("detail.prioritizedAccounts.colCaHorsVas")} (${tSp("detail.prioritizedAccounts.csvPrevSuffix")})`,
    tSp("detail.prioritizedAccounts.colAnneeParticipationPrec"),
    tSp("detail.prioritizedAccounts.colFidelity"),
    "Nb éditions",
  ];

  const rows: string[][] = [];
  let after: string | null = null;
  let hasNextPage = true;

  while (hasNextPage) {
    const result: { data?: ExportQueryData } = await client.query<ExportQueryData>({
      query: queryDocument,
      variables: {
        ...variables,
        first: PAGE_SIZE,
        after,
      },
      fetchPolicy: "no-cache",
    });

    const conn: ConnectionShape | undefined = result.data?.[connectionKey];
    if (!conn) {
      break;
    }

    for (const edge of conn.edges) {
      rows.push(
        edgeToRow(
          { rank: edge.rank, node: edgeExhibitor(edge) },
          locale,
          tSp,
          tEx,
        ),
      );
    }

    hasNextPage = conn.pageInfo.hasNextPage;
    after = conn.pageInfo.endCursor;
    if (!after) {
      break;
    }
  }

  const lines = [
    headers.map(csvEscape).join(";"),
    ...rows.map((row) => row.map(csvEscape).join(";")),
  ];
  const blob = new Blob(["\uFEFF" + lines.join("\n")], {
    type: "text/csv;charset=utf-8",
  });
  const url = URL.createObjectURL(blob);
  const anchor = window.document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}
