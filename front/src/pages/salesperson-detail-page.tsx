"use client";

import { useParams } from "react-router-dom";
import { useQuery } from "@apollo/client/react";
import { useTranslation } from "react-i18next";
import { SalespersonDetailView } from "@/components/salespeople/salesperson-detail-view";
import { VasSalespersonDocument } from "@comexposium_vas/graphql";

export function SalespersonDetailPage() {
  const { salespersonId } = useParams<{ salespersonId: string }>();
  const { t } = useTranslation("salespeople");

  const { data, loading, error } = useQuery(VasSalespersonDocument, {
    variables: { id: salespersonId ?? "" },
    skip: !salespersonId,
  });

  if (!salespersonId) {
    return null;
  }

  if (loading && !data?.salesperson) {
    return (
      <p className="text-muted-foreground text-sm">{t("detail.loading")}</p>
    );
  }

  if (error) {
    return (
      <p className="text-destructive text-sm">
        {t("detail.error", { message: error.message })}
      </p>
    );
  }

  const salesperson = data?.salesperson;
  if (!salesperson) {
    return (
      <p className="text-muted-foreground text-sm">{t("detail.notFound")}</p>
    );
  }

  return <SalespersonDetailView salesperson={salesperson} />;
}
