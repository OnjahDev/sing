"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { NetworkStatus } from "@apollo/client";
import { useQuery } from "@apollo/client/react";
import { useTranslation } from "react-i18next";
import {
  DataTable,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/data-table";
import { ExhibitorSessionLineItemsDocument } from "@comexposium_vas/graphql";
import type { VasLineFilter } from "@comexposium_vas/graphql";
import { MoneyAmount } from "@/components/ui/money-amount";
import { SortableTableColumnHeader } from "@/components/ui/sortable-table-column-header";
import { TruncatedTextWithTooltip } from "@/components/ui/truncated-text-with-tooltip";
import {
  cycleSessionLineItemsTableSort,
  sortDirectionForSessionLineItemsField,
  sortSessionLineItemEdges,
  type SessionLineItemsSortField,
  type SessionLineItemsSortState,
} from "@/lib/session-line-items-table-sort";
import { cn } from "@/lib/utils";
import { CheckIcon } from "lucide-react";
import { activeSessionId } from "@/lib/edition-defaults";

const PAGE_SIZE = 30;

type ExhibitorSessionLineItemsTableProps = {
  exhibitorId: string;
  session: string | null;
  vasFilter: VasLineFilter;
  /** Si false, la requête n’est pas exécutée (ex. accordéon fermé). */
  enabled: boolean;
  /**
   * Sans bordure extérieure sur le conteneur table, colonne produit avec retrait gauche
   * (ex. accordéon carte exposant).
   */
  flush?: boolean;
};

export function ExhibitorSessionLineItemsTable({
  exhibitorId,
  session,
  vasFilter,
  enabled,
  flush = false,
}: ExhibitorSessionLineItemsTableProps) {
  const { t } = useTranslation("exhibitors");
  const { t: tSp } = useTranslation("salespeople");
  const [lineItemsSort, setLineItemsSort] =
    useState<SessionLineItemsSortState>(null);
  const sentinelRef = useRef<HTMLDivElement>(null);
  const fetchBlocked = useRef(false);
  const loadingAllRef = useRef(false);

  const { data, error, fetchMore, networkStatus } = useQuery(
    ExhibitorSessionLineItemsDocument,
    {
      variables: {
        sessionId: activeSessionId(),
        exhibitorId,
        session,
        vasFilter,
        first: PAGE_SIZE,
        after: null as string | null,
      },
      skip: !enabled || !session,
      notifyOnNetworkStatusChange: true,
    },
  );

  const loadingMore = networkStatus === NetworkStatus.fetchMore;
  const loadingInitial =
    enabled &&
    !!session &&
    networkStatus === NetworkStatus.loading &&
    !data;
  const conn = data?.exhibitorSessionLineItems;
  const edges = useMemo(() => conn?.edges ?? [], [conn?.edges]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- resets sort when exhibitor/session/filter changes
    setLineItemsSort(null);
  }, [exhibitorId, session, vasFilter]);

  const sortedEdges = useMemo(
    () => sortSessionLineItemEdges(edges, lineItemsSort),
    [edges, lineItemsSort],
  );

  const toggleLineItemsSort = useCallback((field: SessionLineItemsSortField) => {
    setLineItemsSort((current) =>
      cycleSessionLineItemsTableSort(current, field),
    );
  }, []);

  const lineItemsSortAria = useCallback(
    (field: SessionLineItemsSortField, label: string) => {
      const dir = sortDirectionForSessionLineItemsField(lineItemsSort, field);
      if (dir == null) {
        return tSp("detail.prioritizedAccounts.sortColumnInactive", {
          column: label,
        });
      }
      return dir === "ASC"
        ? tSp("detail.prioritizedAccounts.sortColumnAsc", { column: label })
        : tSp("detail.prioritizedAccounts.sortColumnDesc", { column: label });
    },
    [lineItemsSort, tSp],
  );

  useEffect(() => {
    if (!enabled || !session || !conn?.pageInfo.hasNextPage) {
      loadingAllRef.current = false;
      return;
    }
    if (loadingAllRef.current) {
      return;
    }

    let cancelled = false;
    loadingAllRef.current = true;

    const loadAllPages = async () => {
      try {
        let hasNext = conn.pageInfo.hasNextPage;
        let cursor = conn.pageInfo.endCursor ?? null;

        while (hasNext && cursor && !cancelled) {
          const result = await fetchMore({ variables: { after: cursor } });
          const nextConn = result.data?.exhibitorSessionLineItems;
          hasNext = nextConn?.pageInfo.hasNextPage ?? false;
          cursor = nextConn?.pageInfo.endCursor ?? null;
        }
      } finally {
        if (!cancelled) {
          loadingAllRef.current = false;
        }
      }
    };

    void loadAllPages();

    return () => {
      cancelled = true;
      loadingAllRef.current = false;
    };
  }, [enabled, session, conn?.pageInfo.hasNextPage, conn, fetchMore]);

  useEffect(() => {
    const el = sentinelRef.current;
    if (!el || !conn?.pageInfo.hasNextPage || !enabled) {
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        const hit = entries[0]?.isIntersecting;
        if (!hit || loadingMore || fetchBlocked.current) {
          return;
        }
        const cursor = conn.pageInfo.endCursor;
        if (!cursor) {
          return;
        }
        fetchBlocked.current = true;
        void fetchMore({ variables: { after: cursor } }).finally(() => {
          fetchBlocked.current = false;
        });
      },
      { rootMargin: "120px" },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [conn, enabled, fetchMore, loadingMore]);

  const msgPad = flush ? "px-4 py-2" : "";

  if (!session) {
    return (
      <p className={cn("text-muted-foreground text-sm", msgPad)}>
        {t("detail.lake.lineItemsNoSession")}
      </p>
    );
  }

  if (error) {
    return (
      <p className={cn("text-destructive text-sm", msgPad)}>{error.message}</p>
    );
  }

  if (loadingInitial) {
    return (
      <p className={cn("text-muted-foreground text-sm", msgPad)}>
        {t("detail.lake.rollupsLoading")}
      </p>
    );
  }

  if (edges.length === 0) {
    return (
      <p className={cn("text-muted-foreground text-sm", msgPad)}>
        {t("detail.lake.rollupsEmpty")}
      </p>
    );
  }

  const productCol = flush ? "pl-4" : "";

  return (
    <>
      <DataTable
        className={flush ? "rounded-none border-0" : undefined}
      >
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className={productCol}>
                <SortableTableColumnHeader
                  label={t("detail.lake.colProduct")}
                  sortDirection={sortDirectionForSessionLineItemsField(
                    lineItemsSort,
                    "PRODUCT",
                  )}
                  onSortToggle={() => toggleLineItemsSort("PRODUCT")}
                  sortAriaLabel={lineItemsSortAria(
                    "PRODUCT",
                    t("detail.lake.colProduct"),
                  )}
                />
              </TableHead>
              <TableHead className="w-14 text-center">
                {t("detail.lake.colVas")}
              </TableHead>
              <TableHead className="text-right tabular-nums">
                <SortableTableColumnHeader
                  label={t("detail.lake.colQuantity")}
                  sortDirection={sortDirectionForSessionLineItemsField(
                    lineItemsSort,
                    "QUANTITY",
                  )}
                  onSortToggle={() => toggleLineItemsSort("QUANTITY")}
                  sortAriaLabel={lineItemsSortAria(
                    "QUANTITY",
                    t("detail.lake.colQuantity"),
                  )}
                  className="justify-end"
                />
              </TableHead>
              <TableHead className="text-right">
                <SortableTableColumnHeader
                  label={t("detail.lake.colPrice")}
                  sortDirection={sortDirectionForSessionLineItemsField(
                    lineItemsSort,
                    "UNIT_PRICE",
                  )}
                  onSortToggle={() => toggleLineItemsSort("UNIT_PRICE")}
                  sortAriaLabel={lineItemsSortAria(
                    "UNIT_PRICE",
                    t("detail.lake.colPrice"),
                  )}
                  className="justify-end"
                />
              </TableHead>
              <TableHead>
                <SortableTableColumnHeader
                  label={t("detail.lake.colDate")}
                  sortDirection={sortDirectionForSessionLineItemsField(
                    lineItemsSort,
                    "ORDER_DATE",
                  )}
                  onSortToggle={() => toggleLineItemsSort("ORDER_DATE")}
                  sortAriaLabel={lineItemsSortAria(
                    "ORDER_DATE",
                    t("detail.lake.colDate"),
                  )}
                />
              </TableHead>
              <TableHead className="text-right tabular-nums">
                <SortableTableColumnHeader
                  label={t("detail.lake.colRevenue")}
                  sortDirection={sortDirectionForSessionLineItemsField(
                    lineItemsSort,
                    "REVENUE_HT",
                  )}
                  onSortToggle={() => toggleLineItemsSort("REVENUE_HT")}
                  sortAriaLabel={lineItemsSortAria(
                    "REVENUE_HT",
                    t("detail.lake.colRevenue"),
                  )}
                  className="justify-end"
                />
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {sortedEdges.map((e) => {
              const productName = e.node.productName.trim()
                ? e.node.productName
                : t("detail.lake.productNameUnknown");
              const klipsoCode = e.node.marketingCode?.trim() ?? "";

              return (
                <TableRow
                  key={e.cursor}
                  className={
                    flush
                      ? "hover:bg-teal-500/10 dark:hover:bg-teal-500/15"
                      : undefined
                  }
                >
                  <TableCell className={cn("max-w-[14rem]", productCol)}>
                    <div className="min-w-0">
                      <TruncatedTextWithTooltip
                        text={productName}
                        className="font-medium"
                      />
                      {klipsoCode ? (
                        <span
                          className="mt-0.5 block truncate font-mono text-muted-foreground text-xs tabular-nums"
                          title={klipsoCode}
                        >
                          {klipsoCode}
                        </span>
                      ) : null}
                    </div>
                  </TableCell>
                  <TableCell className="text-center">
                    {e.node.isVas ? (
                      <span
                        className="inline-flex justify-center"
                        title={t("detail.lake.yes")}
                      >
                        <CheckIcon
                          className="size-4 text-emerald-600"
                          aria-hidden
                        />
                        <span className="sr-only">{t("detail.lake.yes")}</span>
                      </span>
                    ) : (
                      <span className="sr-only">{t("detail.lake.no")}</span>
                    )}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {e.node.orderedQuantity}
                  </TableCell>
                  <TableCell className="text-right">
                    <MoneyAmount value={e.node.unitPrice} />
                  </TableCell>
                  <TableCell className="text-muted-foreground">
                    {e.node.orderDate ?? "—"}
                  </TableCell>
                  <TableCell className="text-right">
                    <MoneyAmount value={e.node.revenueHt} />
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </DataTable>
      {conn?.pageInfo.hasNextPage ? (
        <div
          ref={sentinelRef}
          className="flex h-6 justify-center text-muted-foreground text-xs"
          aria-hidden
        >
          {loadingMore ? t("detail.lake.loadingMore") : null}
        </div>
      ) : null}
    </>
  );
}
