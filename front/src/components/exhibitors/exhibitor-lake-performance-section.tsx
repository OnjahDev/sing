"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { NetworkStatus } from "@apollo/client";
import { useQuery } from "@apollo/client/react";
import { useTranslation } from "react-i18next";
import { DetailSectionCard } from "@/components/ui/detail-section-card";
import { MoneyAmount } from "@/components/ui/money-amount";
import { SortableTableColumnHeader } from "@/components/ui/sortable-table-column-header";
import {
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/data-table";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { BudgetTierBadge } from "@/components/exhibitors/budget-tier-badge";
import { ExhibitorSessionLineItemsDialog } from "@/components/exhibitors/exhibitor-session-line-items-dialog";
import { ExhibitorSessionRevenueChart } from "@/components/exhibitors/exhibitor-session-revenue-chart";
import {
  ExhibitorFinancialProfileDocument,
  ExhibitorSessionPurchaseRollupsDocument,
} from "@comexposium_vas/graphql";
import { useActiveSession } from "@/providers/session-context";
import { activeSessionId } from "@/lib/edition-defaults";
import { cn } from "@/lib/utils";
import {
  cycleSessionHistoryTableSort,
  sortDirectionForSessionHistoryField,
  sortSessionHistoryEdges,
  type SessionHistorySortField,
  type SessionHistorySortState,
} from "@/lib/session-history-table-sort";
import { BarChart3Icon, HistoryIcon } from "lucide-react";
import { formatSessionYearLabel } from "@/lib/session-year";
import { formatSurfaceM2 } from "@/lib/kpi-delta";
import { useAppLocale } from "@/providers/locale-context";
import {
  performanceHistoryChartColors,
  performanceHistoryIconClassName,
  performanceHistoryTabsListClassName,
  performanceHistoryTabTriggerClassName,
  performanceHistoryTagClassName,
} from "@/lib/performance-history-theme";

const ROLLUP_PAGE = 50;

type ExhibitorLakePerformanceSectionProps = {
  exhibitorId: string;
  cardClassName?: string;
  /** Contenu seul, sans carte — pour la section parente Silmo Performance. */
  embedded?: boolean;
  subsectionTitle?: string;
  /** Masque le sous-titre « Historique des sessions » (titre porté par la carte parente). */
  hideHistorySubheader?: boolean;
};

function LakeSubsectionHeader({ title }: { title: string }) {
  return (
    <p className="border-border border-b px-4 py-3 font-medium text-foreground text-sm">
      {title}
    </p>
  );
}

export function ExhibitorLakePerformanceSection({
  exhibitorId,
  cardClassName,
  embedded = false,
  subsectionTitle,
  hideHistorySubheader = false,
}: ExhibitorLakePerformanceSectionProps) {
  const { t } = useTranslation("exhibitors");
  const { t: tSp } = useTranslation("salespeople");
  const { locale } = useAppLocale();
  const sessionId = activeSessionId();
  const { activeSession } = useActiveSession();
  const [dialogSession, setDialogSession] = useState<string | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [historyTab, setHistoryTab] = useState("chart");
  const [historySort, setHistorySort] = useState<SessionHistorySortState>(null);
  const sentinelRef = useRef<HTMLDivElement>(null);
  const fetchBlocked = useRef(false);
  const loadingAllRef = useRef(false);

  const profileQ = useQuery(ExhibitorFinancialProfileDocument, {
    variables: { sessionId, exhibitorId },
  });

  const rollupsQ = useQuery(ExhibitorSessionPurchaseRollupsDocument, {
    variables: { sessionId, exhibitorId, first: ROLLUP_PAGE, after: null as string | null },
    notifyOnNetworkStatusChange: true,
  });

  const conn = rollupsQ.data?.exhibitorSessionPurchaseRollups;
  const edges = useMemo(() => conn?.edges ?? [], [conn?.edges]);
  const currentLakeSession =
    activeSession?.dataLakeSessionLabel?.trim() || sessionId;
  const historyEdges = useMemo(
    () =>
      edges.filter(
        (e) => e.node?.session && e.node.session !== currentLakeSession,
      ),
    [edges, currentLakeSession],
  );
  const sortedHistoryEdges = useMemo(
    () => sortSessionHistoryEdges(historyEdges, historySort),
    [historyEdges, historySort],
  );
  const chartPoints = useMemo(
    () =>
      historyEdges.map((e) => ({
        session: e.node.session,
        vasRevenueHt: e.node.vasRevenueHt,
        nonVasRevenueHt: e.node.nonVasRevenueHt,
        standSurfaceSqm: e.node.standSurfaceSqm,
      })),
    [historyEdges],
  );

  const toggleHistorySort = useCallback((field: SessionHistorySortField) => {
    setHistorySort((current) => cycleSessionHistoryTableSort(current, field));
  }, []);

  const historySortAria = useCallback(
    (field: SessionHistorySortField, label: string) => {
      const dir = sortDirectionForSessionHistoryField(historySort, field);
      if (dir == null) {
        return tSp("detail.prioritizedAccounts.sortColumnInactive", {
          column: label,
        });
      }
      return dir === "ASC"
        ? tSp("detail.prioritizedAccounts.sortColumnAsc", { column: label })
        : tSp("detail.prioritizedAccounts.sortColumnDesc", { column: label });
    },
    [historySort, tSp],
  );
  const loadingMore =
    rollupsQ.networkStatus === NetworkStatus.fetchMore;
  const rollupsLoading =
    rollupsQ.loading &&
    rollupsQ.networkStatus !== NetworkStatus.fetchMore;

  useEffect(() => {
    if (!conn?.pageInfo.hasNextPage || loadingAllRef.current) {
      return;
    }

    let cancelled = false;
    loadingAllRef.current = true;

    const loadAllPages = async () => {
      try {
        let hasNext = conn.pageInfo.hasNextPage;
        let cursor = conn.pageInfo.endCursor ?? null;

        while (hasNext && cursor && !cancelled) {
          const result = await rollupsQ.fetchMore({
            variables: { after: cursor },
          });
          const nextConn = result.data?.exhibitorSessionPurchaseRollups;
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
  }, [conn?.pageInfo.hasNextPage, conn, rollupsQ]);

  useEffect(() => {
    const el = sentinelRef.current;
    if (!el || !conn?.pageInfo.hasNextPage || historyTab !== "table") {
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
        void rollupsQ
          .fetchMore({ variables: { after: cursor } })
          .finally(() => {
            fetchBlocked.current = false;
          });
      },
      { rootMargin: "200px" },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [conn, loadingMore, rollupsQ, historyTab]);

  const openLineItems = (session: string) => {
    setDialogSession(session);
    setDialogOpen(true);
  };

  if (profileQ.error) {
    const errorNode = (
      <p className="px-4 py-3 text-destructive text-sm">
        {t("detail.lake.profileError", { message: profileQ.error.message })}
      </p>
    );
    if (embedded) {
      return (
        <>
          {subsectionTitle ? (
            <LakeSubsectionHeader title={subsectionTitle} />
          ) : null}
          {errorNode}
        </>
      );
    }
    return errorNode;
  }

  const prof = profileQ.data?.exhibitorFinancialProfile;

  const historyEmpty =
    !rollupsQ.error && !rollupsLoading && historyEdges.length === 0;

  const historyContent = rollupsQ.error ? (
    <p className="px-4 py-2 text-destructive text-sm">{rollupsQ.error.message}</p>
  ) : historyEmpty ? (
    <p className="px-4 py-2 text-muted-foreground text-sm">
      {t("detail.lake.rollupsEmpty")}
    </p>
  ) : (
    <Tabs
      value={historyTab}
      onValueChange={setHistoryTab}
      className="gap-0"
    >
      <TabsList
        className={cn(
          "mx-4 mt-2 mb-0 h-9 w-auto",
          performanceHistoryTabsListClassName,
        )}
      >
        <TabsTrigger
          value="chart"
          className={performanceHistoryTabTriggerClassName}
        >
          {t("detail.lake.tabChart")}
        </TabsTrigger>
        <TabsTrigger
          value="table"
          className={performanceHistoryTabTriggerClassName}
        >
          {t("detail.lake.tabTable")}
        </TabsTrigger>
      </TabsList>
      <TabsContent value="chart" className="mt-0">
        <ExhibitorSessionRevenueChart
          points={chartPoints}
          loading={rollupsLoading || loadingMore}
          onBarClick={openLineItems}
          barColors={performanceHistoryChartColors}
        />
      </TabsContent>
      <TabsContent value="table" className="mt-0 min-w-0">
        <div className="w-full min-w-0">
          <table className="w-full text-sm">
            <TableHeader>
              <TableRow>
                <TableHead className="min-w-0 pl-4">
                  <SortableTableColumnHeader
                    label={t("detail.lake.colSession")}
                    sortDirection={sortDirectionForSessionHistoryField(
                      historySort,
                      "SESSION",
                    )}
                    onSortToggle={() => toggleHistorySort("SESSION")}
                    sortAriaLabel={historySortAria(
                      "SESSION",
                      t("detail.lake.colSession"),
                    )}
                  />
                </TableHead>
                <TableHead className="w-32 whitespace-nowrap text-right">
                  <SortableTableColumnHeader
                    label={t("detail.lake.chartNonVasSeries")}
                    sortDirection={sortDirectionForSessionHistoryField(
                      historySort,
                      "NON_VAS",
                    )}
                    onSortToggle={() => toggleHistorySort("NON_VAS")}
                    sortAriaLabel={historySortAria(
                      "NON_VAS",
                      t("detail.lake.chartNonVasSeries"),
                    )}
                    className="justify-end"
                  />
                </TableHead>
                <TableHead className="w-32 whitespace-nowrap text-right">
                  <SortableTableColumnHeader
                    label={t("detail.lake.chartVasSeries")}
                    sortDirection={sortDirectionForSessionHistoryField(
                      historySort,
                      "VAS",
                    )}
                    onSortToggle={() => toggleHistorySort("VAS")}
                    sortAriaLabel={historySortAria(
                      "VAS",
                      t("detail.lake.chartVasSeries"),
                    )}
                    className="justify-end"
                  />
                </TableHead>
                <TableHead className="w-28 whitespace-nowrap text-right">
                  {t("detail.lake.colSurface")}
                </TableHead>
                <TableHead className="whitespace-nowrap pr-4 text-right">
                  {t("detail.lake.colActions")}
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {sortedHistoryEdges.map((e) => (
                <TableRow key={e.cursor}>
                  <TableCell className="min-w-0 pl-4 font-medium">
                    <span
                      className="block truncate tabular-nums"
                      title={e.node.session}
                    >
                      {formatSessionYearLabel(e.node.session)}
                    </span>
                  </TableCell>
                  <TableCell className="w-32 whitespace-nowrap text-right">
                    <MoneyAmount value={e.node.nonVasRevenueHt} />
                  </TableCell>
                  <TableCell className="w-32 whitespace-nowrap text-right">
                    <MoneyAmount value={e.node.vasRevenueHt} />
                  </TableCell>
                  <TableCell className="w-28 whitespace-nowrap text-right tabular-nums">
                    {formatSurfaceM2(e.node.standSurfaceSqm, locale)}
                  </TableCell>
                  <TableCell className="whitespace-nowrap pr-4 text-right">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="max-w-full"
                      onClick={() => openLineItems(e.node.session)}
                    >
                      {t("detail.lake.viewProducts", {
                        count: e.node.lineCount,
                      })}
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </table>
        </div>
        {conn?.pageInfo.hasNextPage ? (
          <div
            ref={sentinelRef}
            className="mt-2 flex h-6 justify-center text-muted-foreground text-xs"
          >
            {loadingMore ? t("detail.lake.loadingMore") : null}
          </div>
        ) : null}
      </TabsContent>
    </Tabs>
  );

  const body = (
    <>
        <div className="px-4 py-3">
          {profileQ.loading && !prof ? (
            <p className="text-muted-foreground text-sm">
              {t("detail.lake.profileLoading")}
            </p>
          ) : prof ? (
            <div className="flex flex-wrap items-center gap-4">
              <div>
                <p className="text-muted-foreground text-xs uppercase">
                  {t("detail.lake.distinctSessionCountLabel")}
                </p>
                <p className="font-semibold text-lg tabular-nums">
                  {prof.distinctSessionCount}
                </p>
              </div>
              <div>
                <p className="text-muted-foreground text-xs uppercase">
                  {t("detail.lake.totalRevenue")}
                </p>
                <p className="font-semibold text-lg">
                  <MoneyAmount
                    value={prof.totalRevenueHt}
                    className="font-semibold text-lg"
                  />
                </p>
              </div>
              <BudgetTierBadge
                tier={prof.budgetTierCurrentEdition}
                className={performanceHistoryTagClassName}
              />
            </div>
          ) : null}
        </div>

        {prof ? (
          <>
            {!hideHistorySubheader ? (
              <>
                <Separator />
                <div className="flex items-center gap-2 px-4 py-3.5">
                  <HistoryIcon
                    className={cn("size-4 shrink-0", performanceHistoryIconClassName)}
                    aria-hidden
                  />
                  <p className="font-medium text-foreground text-sm">
                    {t("detail.lake.sessionHistoryAccordion")}
                  </p>
                </div>
              </>
            ) : (
              <Separator />
            )}
            {rollupsLoading && historyEdges.length === 0 ? (
              <p className="px-4 py-2 text-muted-foreground text-sm">
                {t("detail.lake.rollupsLoading")}
              </p>
            ) : (
              historyContent
            )}
          </>
        ) : null}
    </>
  );

  const dialog = (
      <ExhibitorSessionLineItemsDialog
        exhibitorId={exhibitorId}
        session={dialogSession}
        open={dialogOpen}
        onOpenChange={(o) => {
          setDialogOpen(o);
          if (!o) {
            setDialogSession(null);
          }
        }}
        vasFilter="ALL"
      />
  );

  if (embedded) {
    return (
      <>
        {subsectionTitle ? (
          <LakeSubsectionHeader title={subsectionTitle} />
        ) : null}
        {body}
        {dialog}
      </>
    );
  }

  return (
    <>
      <DetailSectionCard
        icon={BarChart3Icon}
        title={t("detail.lake.performanceTitle")}
        iconClassName={performanceHistoryIconClassName}
        contentClassName="flex flex-col gap-0 p-0"
        cardClassName={cardClassName}
      >
        {body}
      </DetailSectionCard>
      {dialog}
    </>
  );
}
