"use client";

import { useParams } from "react-router-dom";
import { useQuery } from "@apollo/client/react";
import { useTranslation } from "react-i18next";
import { ExhibitorDetailView } from "@/components/exhibitors/exhibitor-detail-view";
import { VasExhibitorDocument } from "@comexposium_vas/graphql";
import { activeSessionId } from "@/lib/edition-defaults";

export function ExhibitorDetailPage() {
  const { exhibitorId } = useParams<{ exhibitorId: string }>();
  const { t } = useTranslation("exhibitors");

  const { data, loading, error } = useQuery(VasExhibitorDocument, {
    variables: { sessionId: activeSessionId(), id: exhibitorId ?? "" },
    skip: !exhibitorId,
  });

  if (!exhibitorId) {
    return null;
  }

  if (loading && !data?.exhibitor) {
    return (
      <p className="text-muted-foreground text-sm">{t("catalog.loading")}</p>
    );
  }

  if (error) {
    return (
      <p className="text-destructive text-sm">
        {t("catalog.error", { message: error.message })}
      </p>
    );
  }

  const exhibitor = data?.exhibitor;
  if (!exhibitor) {
    return (
      <p className="text-muted-foreground text-sm">{t("detail.notFound")}</p>
    );
  }

  return (
    <div className="-mr-4 flex min-h-0 flex-1 flex-col overflow-hidden">
      <ExhibitorDetailView exhibitor={exhibitor} />
    </div>
  );
}
