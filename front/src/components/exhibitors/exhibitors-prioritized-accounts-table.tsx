"use client";

import { useEffect, useMemo, useRef } from "react";
import type { Dispatch, SetStateAction } from "react";
import { NetworkStatus } from "@apollo/client";
import { useQuery } from "@apollo/client/react";
import { useTranslation } from "react-i18next";
import { VasExhibitorsDocument } from "@comexposium_vas/graphql";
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

type ExhibitorsPrioritizedAccountsTableProps = {
  search: string;
  sort: ExhibitorTableSortState;
  filter: ExhibitorTableFilterState;
  /** Tout / Prospects / Inscrits filter — applied server-side via `prospectScope`. */
  prospectFilter: ProspectFilter;
  onSortChange: Dispatch<SetStateAction<ExhibitorTableSortState>>;
  onFilterChange: Dispatch<SetStateAction<ExhibitorTableFilterState>>;
};

export function ExhibitorsPrioritizedAccountsTable({
  search,
  sort,
  filter,
  prospectFilter,
  onSortChange,
  onFilterChange,
}: ExhibitorsPrioritizedAccountsTableProps) {
  const { t: tSp } = useTranslation("salespeople");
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
    useQuery(VasExhibitorsDocument, {
      variables: {
        sessionId,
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

  const conn = data?.exhibitors;
  const edges: PrioritizedAccountsEdge[] = (conn?.edges ?? []).flatMap(
    (edge) =>
      edge.node && edge.rank != null
        ? [{ rank: edge.rank, node: edge.node }]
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
        const page = connRef.current?.pageInfo;
        const cursor = page?.endCursor;
        if (!cursor) {
          return;
        }
        fetchBlocked.current = true;
        void fetchMore({
          variables: {
            sessionId,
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
  }, [hasNextPage, fetchMore, searchArg, sortArg, filterArg, sessionId]);

  if (error) {
    return (
      <p className="px-4 py-3 text-destructive text-sm">
        {tEx("catalog.error", { message: error.message })}
      </p>
    );
  }

  if (loadingFirstPaint) {
    return (
      <p className="px-4 py-3 text-muted-foreground text-sm">
        {tSp("detail.prioritizedAccounts.loading")}
      </p>
    );
  }

  if (edges.length === 0 && !loadingRefresh) {
    // Server-filtered: an empty result under a prospect/inscrit tab gets its own message.
    return (
      <p className="px-4 py-3 text-muted-foreground text-sm">
        {prospectFilter === "ALL"
          ? tEx("catalog.empty")
          : tEx("catalog.prospectionFilter.empty")}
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
        stickyHeader
        sort={sort}
        onSortChange={onSortChange}
        filter={filter}
        onFilterChange={onFilterChange}
        bodyLoading={loadingRefresh}
      />
      {hasNextPage ? (
        <div
          ref={sentinelRef}
          className="flex h-8 items-center justify-center text-muted-foreground text-xs"
          aria-hidden
        >
          {loadingMore ? tSp("detail.prioritizedAccounts.loading") : null}
        </div>
      ) : null}
    </div>
  );
}
