"use client";

import { useEffect, useMemo, useRef } from "react";
import type { Dispatch, SetStateAction } from "react";
import { NetworkStatus } from "@apollo/client";
import { useQuery } from "@apollo/client/react";
import { useTranslation } from "react-i18next";
import { SalespersonExhibitorsDocument } from "@comexposium_vas/graphql";
import { salespersonNavState } from "@/lib/nav-location-state";
import {
  PrioritizedAccountsTable,
  type PrioritizedAccountsEdge,
} from "@/components/exhibitors/prioritized-accounts-table";
import type { ExhibitorTableSortState } from "@/lib/exhibitor-table-sort";
import {
  toGraphqlFilter,
  type ExhibitorTableFilterState,
} from "@/lib/exhibitor-table-filter";
import type { ProspectFilter } from "@/lib/prospection-state";
import { activeSessionId } from "@/lib/edition-defaults";

const PAGE_SIZE = 20;

type SalespersonPrioritizedAccountsListProps = {
  salespersonId: string;
  search: string;
  sort: ExhibitorTableSortState;
  filter: ExhibitorTableFilterState;
  /** Tout / Prospects / Inscrits filter — applied server-side via `prospectScope`. */
  prospectFilter: ProspectFilter;
  onSortChange: Dispatch<SetStateAction<ExhibitorTableSortState>>;
  onFilterChange: Dispatch<SetStateAction<ExhibitorTableFilterState>>;
};

export function SalespersonPrioritizedAccountsList({
  salespersonId,
  search,
  sort,
  filter,
  prospectFilter,
  onSortChange,
  onFilterChange,
}: SalespersonPrioritizedAccountsListProps) {
  const { t } = useTranslation("salespeople");
  const { t: tEx } = useTranslation("exhibitors");
  const scrollRootRef = useRef<HTMLDivElement>(null);
  const sentinelRef = useRef<HTMLDivElement>(null);
  const fetchBlocked = useRef(false);
  const loadingMoreRef = useRef(false);

  const searchArg = search.trim() || null;
  const sortArg = sort;
  // Server-side prospect/inscrit scope; `ALL` → no filter (kept null).
  const filterArg = useMemo(
    () => ({
      ...toGraphqlFilter(filter),
      prospectScope: prospectFilter === "ALL" ? null : prospectFilter,
    }),
    [filter, prospectFilter],
  );
  const sessionId = activeSessionId();

  const { data, previousData, loading, error, fetchMore, networkStatus } =
    useQuery(SalespersonExhibitorsDocument, {
      variables: {
        sessionId,
        salespersonId,
        first: PAGE_SIZE,
        after: null as string | null,
        search: searchArg,
        sort: sortArg,
        filter: filterArg,
      },
      notifyOnNetworkStatusChange: true,
    });

  const loadingMore = networkStatus === NetworkStatus.fetchMore;
  // eslint-disable-next-line react-hooks/refs -- keeps ref synced with latest value for the observer callback
  loadingMoreRef.current = loadingMore;

  const conn = data?.salespersonExhibitors;
  const edges: PrioritizedAccountsEdge[] = (conn?.edges ?? []).flatMap(
    (edge) =>
      edge.exhibitor && edge.rank != null
        ? [{ rank: edge.rank, node: edge.exhibitor }]
        : [],
  );

  /** Données affichées au moins une fois (1ʳᵉ requête réussie). */
  const hasEverLoaded = data != null || previousData != null;
  /** Tri / recherche : nouvelle clé de cache, données non encore reçues. */
  const loadingRefresh = loading && !data && hasEverLoaded;
  /** Tout premier chargement : pas d'historique de données. */
  const loadingFirstPaint = loading && !hasEverLoaded;

  const connRef = useRef(conn);
  // eslint-disable-next-line react-hooks/refs -- keeps ref synced with latest value for the observer callback
  connRef.current = conn;

  const hasNextPage = conn?.pageInfo?.hasNextPage ?? false;

  useEffect(() => {
    const root = scrollRootRef.current;
    const el = sentinelRef.current;
    if (!el || !hasNextPage) {
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        const hit = entries[0]?.isIntersecting;
        if (!hit || loadingMoreRef.current || fetchBlocked.current) {
          return;
        }
        const cursor = connRef.current?.pageInfo?.endCursor;
        if (!cursor) {
          return;
        }
        fetchBlocked.current = true;
        void fetchMore({
          variables: {
            sessionId,
            salespersonId,
            first: PAGE_SIZE,
            after: cursor,
            search: searchArg,
            sort: sortArg,
            filter: filterArg,
          },
        }).finally(() => {
          fetchBlocked.current = false;
        });
      },
      { root: root ?? undefined, rootMargin: "240px" },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [
    hasNextPage,
    fetchMore,
    salespersonId,
    searchArg,
    sortArg,
    filterArg,
    sessionId,
  ]);

  if (error) {
    return (
      <p className="min-h-0 flex-1 px-4 py-3 text-destructive text-sm">
        {t("detail.prioritizedAccounts.error", { message: error.message })}
      </p>
    );
  }

  if (loadingFirstPaint) {
    return (
      <p className="min-h-0 flex-1 px-4 py-3 text-muted-foreground text-sm">
        {t("detail.prioritizedAccounts.loading")}
      </p>
    );
  }

  if (edges.length === 0 && !loadingRefresh) {
    // Server-filtered: an empty result under a prospect/inscrit tab gets its own message.
    const emptyMessage =
      prospectFilter !== "ALL"
        ? tEx("catalog.prospectionFilter.empty")
        : searchArg
          ? t("detail.assignedExhibitors.empty")
          : t("detail.prioritizedAccounts.empty");
    return (
      <p className="min-h-0 flex-1 px-4 py-3 text-muted-foreground text-sm">
        {emptyMessage}
      </p>
    );
  }

  return (
    <div
      ref={scrollRootRef}
      className="min-h-0 flex-1 overflow-auto overscroll-contain"
    >
      <PrioritizedAccountsTable
        edges={edges}
        exhibitorPath={(id) => `/exhibitors/${id}`}
        exhibitorLinkState={() => salespersonNavState(salespersonId)}
        stickyHeader
        sort={sort}
        onSortChange={onSortChange}
        filter={filter}
        onFilterChange={onFilterChange}
        filterContext={{ salespersonId }}
        bodyLoading={loadingRefresh}
      />
      {hasNextPage ? (
        <div
          ref={sentinelRef}
          className="flex h-8 items-center justify-center text-muted-foreground text-xs"
          aria-hidden
        >
          {loadingMore ? t("detail.prioritizedAccounts.loading") : null}
        </div>
      ) : null}
    </div>
  );
}
