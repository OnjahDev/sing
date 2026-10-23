"use client";

import { useParams } from "react-router-dom";
import { useQuery } from "@apollo/client/react";
import { useTranslation } from "react-i18next";
import { VasProductDetailView } from "@/components/vas/vas-product-detail-view";
import { VasProductDocument } from "@comexposium_vas/graphql";
import { activeSessionId } from "@/lib/edition-defaults";
export function VasProductDetailPage() {
  const { productId } = useParams<{ productId: string }>();
  const { t } = useTranslation("vas");

  const { data, loading, error } = useQuery(VasProductDocument, {
    variables: { sessionId: activeSessionId(), id: productId ?? "" },
    skip: !productId,
  });

  if (!productId) {
    return null;
  }

  if (loading && !data?.product) {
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

  const product = data?.product;
  if (!product) {
    return (
      <p className="text-muted-foreground text-sm">{t("detail.notFound")}</p>
    );
  }

  return <VasProductDetailView product={product} />;
}
