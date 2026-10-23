"use client";

import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@apollo/client/react";
import { useTranslation } from "react-i18next";
import { SalesRepresentativeCard } from "@/components/salespeople/sales-representative-card";
import { Button } from "@/components/ui/button";
import { activeSessionId } from "@/lib/edition-defaults";
import { SessionSecondarySalespeopleDocument } from "@comexposium_vas/graphql";
import { selectSalesTeamMembers } from "@/lib/sales-team-display";

type SalespeopleCatalogListProps = {
  search: string;
};

export function SalespeopleCatalogList({ search }: SalespeopleCatalogListProps) {
  const { t } = useTranslation("salespeople");
  const [showAllSalespeople, setShowAllSalespeople] = useState(false);
  const sessionId = activeSessionId();

  const searchArg = search.trim() || null;
  const isSearchActive = searchArg != null;

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- resets show-all toggle when search or session changes
    setShowAllSalespeople(false);
  }, [searchArg, sessionId]);

  // Every list on this page comes from the active session (issue #33): the
  // global `salespeople` query leaked reps from other trade shows.
  const sessionQuery = useQuery(SessionSecondarySalespeopleDocument, {
    variables: { sessionId },
  });

  const sessionSalespeople = useMemo(
    () => sessionQuery.data?.sessionSecondarySalespeople ?? [],
    [sessionQuery.data?.sessionSecondarySalespeople],
  );

  const displayNodes = useMemo(
    () =>
      selectSalesTeamMembers(sessionSalespeople, {
        search: searchArg,
        showAll: showAllSalespeople,
      }),
    [sessionSalespeople, searchArg, showAllSalespeople],
  );

  const hasMoreBeyondDefault =
    !isSearchActive &&
    !showAllSalespeople &&
    displayNodes.length < sessionSalespeople.length;

  const error = sessionQuery.error;
  if (error) {
    return (
      <p className="text-destructive text-sm">
        {t("catalog.error", { message: error.message })}
      </p>
    );
  }

  if (sessionQuery.loading) {
    return (
      <p className="text-muted-foreground text-sm">{t("catalog.loading")}</p>
    );
  }

  return (
    <div className="flex w-full flex-col gap-4">
      {displayNodes.length === 0 ? (
        <p className="text-muted-foreground text-sm">{t("catalog.empty")}</p>
      ) : (
        <div className="mx-auto w-full max-w-6xl">
          <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {displayNodes.map((node) => (
              <li key={node.id} className="min-w-0">
                <SalesRepresentativeCard salesperson={node} />
              </li>
            ))}
          </ul>
        </div>
      )}
      {hasMoreBeyondDefault ? (
        <div className="flex justify-center px-1">
          <Button
            type="button"
            variant="secondary"
            className="px-8"
            onClick={() => setShowAllSalespeople(true)}
          >
            {t("catalog.showMore")}
          </Button>
        </div>
      ) : null}
    </div>
  );
}
