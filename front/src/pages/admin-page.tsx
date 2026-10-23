"use client";

import { useTranslation } from "react-i18next";
import { AdminCommercialObjectivesTab } from "@/components/admin/admin-commercial-objectives-tab";
import { AdminProductCatalogTab } from "@/components/admin/admin-product-catalog-tab";
import { AdminPromptsTab } from "@/components/admin/admin-prompts-tab";
import { RecoJobsPanel } from "@/components/product-score-generations/reco-jobs-panel";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

export function AdminPage() {
  const { t } = useTranslation("admin");

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-hidden pb-2">
      <header className="shrink-0 flex flex-col gap-2">
        <p className="text-xs font-semibold tracking-[0.18em] text-muted-foreground uppercase">
          {t("eyebrow")}
        </p>
      </header>

      <Tabs
        defaultValue="commercialObjectives"
        className="flex min-h-0 flex-1 flex-col overflow-hidden"
      >
        <TabsList className="w-fit shrink-0 self-start justify-start">
          <TabsTrigger value="commercialObjectives">
            {t("tabs.commercialObjectives")}
          </TabsTrigger>
          <TabsTrigger value="scoreGenerations">
            {t("tabs.scoreGenerations")}
          </TabsTrigger>
          <TabsTrigger value="productCatalog">
            {t("tabs.productCatalog")}
          </TabsTrigger>
          <TabsTrigger value="prompts">{t("tabs.prompts")}</TabsTrigger>
        </TabsList>
        <TabsContent
          value="commercialObjectives"
          className="mt-4 min-h-0 flex-1 overflow-auto px-1 data-[state=inactive]:hidden"
        >
          <AdminCommercialObjectivesTab />
        </TabsContent>
        <TabsContent
          value="scoreGenerations"
          className="mt-4 min-h-0 flex-1 overflow-auto data-[state=inactive]:hidden"
        >
          <RecoJobsPanel />
        </TabsContent>
        <TabsContent
          value="productCatalog"
          className="mt-4 flex min-h-0 flex-1 flex-col overflow-hidden data-[state=inactive]:hidden"
        >
          <AdminProductCatalogTab />
        </TabsContent>
        <TabsContent
          value="prompts"
          className="mt-4 flex min-h-0 flex-1 flex-col overflow-hidden data-[state=inactive]:hidden"
        >
          <AdminPromptsTab />
        </TabsContent>
      </Tabs>
    </div>
  );
}
