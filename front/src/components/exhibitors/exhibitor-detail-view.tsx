"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useMutation, useQuery } from "@apollo/client/react";
import { IdCardIcon, ExternalLinkIcon } from "lucide-react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import type { VasExhibitorQuery } from "@comexposium_vas/graphql";
import {
  CommercialActionPlansDocument,
  DeleteCommercialActionPlanDocument,
  GenerateCommercialActionPlanDocument,
  KlipsoBasketExportsDocument,
  RenameCommercialActionPlanDocument,
} from "@comexposium_vas/graphql";
import { useAppLocale } from "@/providers/locale-context";
import { useCurrentScope } from "@/lib/use-current-scope";
import { DetailSectionCard } from "@/components/ui/detail-section-card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { buttonVariants } from "@/components/ui/button";
import { SidebarProvider } from "@/components/ui/sidebar";
import { ExhibitorRecommendedItemsSection } from "./exhibitor-recommended-items-section";
import {
  ExhibitorIdentityBrief1Card,
  ExhibitorIdentityBrief2Card,
  ExhibitorIdentityBriefsProvider,
} from "@/components/exhibitors/exhibitor-identity-briefs";
import { ExhibitorIdentityGrid } from "@/components/exhibitors/exhibitor-identity-grid";
import { RecommendationSectionHeader } from "@/components/exhibitors/recommendation-section-header";
import { ExhibitorSilmoPerformanceSection } from "@/components/exhibitors/exhibitor-silmo-performance-section";
import {
  EXHIBITOR_ABOUT_SECTION_KEY,
  recommendationSectionDomId,
} from "@/lib/recommendation-section-meta";
import { RecommendationCartSidebar } from "./recommendation-cart-sidebar";
import { RecommendationCartToggle } from "./recommendation-cart-toggle";
import { WithdrawnProductsNotice } from "./withdrawn-products-notice";
import { ExhibitorKlipsoBasketsTab } from "./exhibitor-klipso-baskets-tab";
import { CommercialActionPlanTabContent } from "./commercial-action-plan-tab-content";
import { CommercialActionPlanRenameDialog } from "./commercial-action-plan-rename-dialog";
import { useRecommendationCart } from "@/hooks/use-recommendation-cart";
import { useExhibitorScrollRestore } from "@/hooks/use-exhibitor-scroll-restore";
import { useExhibitorDetailScroll } from "@/providers/exhibitor-detail-scroll-provider";
import { planTabLabel } from "@/lib/build-commercial-action-plan-content";
import { exhibitorPlanPath } from "@/lib/commercial-action-plan-content.adapter";
import { activeSessionId } from "@/lib/edition-defaults";
import { calypsoDossierUrlFromId } from "@/lib/calypso-dossier-url";
import { useActiveSession } from "@/providers/session-context";
import { cn } from "@/lib/utils";

type ExhibitorDetailViewProps = {
  exhibitor: NonNullable<VasExhibitorQuery["exhibitor"]>;
};

const ANALYSE_TAB = "analyse";
const KLIPSO_BASKETS_TAB = "klipso-baskets";

function ExhibitorAnalyseContent({
  exhibitor,
}: {
  exhibitor: NonNullable<VasExhibitorQuery["exhibitor"]>;
}) {
  const { t } = useTranslation("exhibitors");

  return (
    <div className="flex flex-col gap-6">
      <div
        id={recommendationSectionDomId(EXHIBITOR_ABOUT_SECTION_KEY)}
        className="flex min-w-0 max-w-full flex-col scroll-mt-4"
      >
        <RecommendationSectionHeader
          sectionKey={EXHIBITOR_ABOUT_SECTION_KEY}
          title={t("detail.aboutExhibitor.sectionTitle")}
          size="section"
          className="mt-0 mb-0 [&_h3]:text-xl md:[&_h3]:text-2xl"
        />

        <ExhibitorIdentityBriefsProvider exhibitorId={exhibitor.id}>
          <div className="mt-5 flex flex-col gap-4">
            <DetailSectionCard
              icon={IdCardIcon}
              title={t("detail.sectionIdentityCard")}
              contentClassName="flex min-w-0 flex-col gap-0 p-0"
              cardClassName="min-w-0"
            >
              <ExhibitorIdentityGrid exhibitor={exhibitor} />
            </DetailSectionCard>

            <ExhibitorIdentityBrief1Card />
            <ExhibitorIdentityBrief2Card />
          </div>
        </ExhibitorIdentityBriefsProvider>
      </div>

      <ExhibitorSilmoPerformanceSection
        exhibitorId={exhibitor.id}
        exhibitor={exhibitor}
      />
    </div>
  );
}

export function ExhibitorDetailView({ exhibitor }: ExhibitorDetailViewProps) {
  const navigate = useNavigate();
  const { planId: planIdFromUrl } = useParams<{ planId?: string }>();
  const { t } = useTranslation("exhibitors");
  const { locale } = useAppLocale();
  const scopeResult = useCurrentScope();

  const tabFromUrl = planIdFromUrl ? `plan-${planIdFromUrl}` : ANALYSE_TAB;
  const [activeTab, setActiveTab] = useState(tabFromUrl);
  const [cartOpen, setCartOpen] = useState(false);
  const [renamePlanId, setRenamePlanId] = useState<string | null>(null);
  const prevCartCountRef = useRef<number | null>(null);

  const sessionId = activeSessionId();
  const { activeSession } = useActiveSession();
  const calypsoDossierUrl = calypsoDossierUrlFromId(
    activeSession?.calypsoDossierBaseUrl,
    exhibitor.calypsoDossierId,
  );
  const cart = useRecommendationCart(exhibitor.id);
  const hasCartItems = cart.cartItems.length > 0;
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const { setScrollRoot, setActiveRecommendationSection } = useExhibitorDetailScroll();
  const scrollRestore = useExhibitorScrollRestore(
    exhibitor.id,
    scrollContainerRef,
  );

  useEffect(() => {
    setScrollRoot(scrollContainerRef.current);
    return () => setScrollRoot(null);
  }, [setScrollRoot]);

  useEffect(() => {
    if (activeTab !== ANALYSE_TAB) {
      setActiveRecommendationSection(null);
    }
  }, [activeTab, setActiveRecommendationSection]);

  useEffect(() => {
    if (cart.loading) {
      return;
    }
    const count = cart.cartItems.length;
    const prev = prevCartCountRef.current;
    if (prev === null) {
      setCartOpen(count > 0);
    } else if (count > prev) {
      setCartOpen(true);
    } else if (count === 0) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- opens/closes cart panel from async cart item count
      setCartOpen(false);
    }
    prevCartCountRef.current = count;
  }, [cart.cartItems.length, cart.loading]);

  const { data: plansData, refetch: refetchPlans } = useQuery(
    CommercialActionPlansDocument,
    {
      variables: { sessionId, exhibitorId: exhibitor.id },
    },
  );

  const plans = plansData?.commercialActionPlans ?? [];

  const { data: klipsoBasketsData, loading: klipsoBasketsLoading, refetch: refetchKlipsoBaskets } = useQuery(
    KlipsoBasketExportsDocument,
    {
      variables: { sessionId, exhibitorId: exhibitor.id },
    },
  );
  const hasKlipsoBaskets =
    !klipsoBasketsLoading &&
    (klipsoBasketsData?.klipsoBasketExports.length ?? 0) > 0;

  const [generatePlan, { loading: creatingPlan }] = useMutation(
    GenerateCommercialActionPlanDocument,
  );
  const [deletePlan] = useMutation(DeleteCommercialActionPlanDocument);
  const [renamePlan, { loading: renamingPlan }] = useMutation(
    RenameCommercialActionPlanDocument,
  );

  const handleRenamePlan = useCallback(
    async (planId: string, name: string | null): Promise<boolean> => {
      try {
        await renamePlan({ variables: { sessionId, id: planId, name } });
        await refetchPlans();
        toast.success(t("detail.plan.renameSuccess"));
        return true;
      } catch (err) {
        toast.error(
          t("detail.plan.renameError", {
            message: err instanceof Error ? err.message : String(err),
          }),
        );
        return false;
      }
    },
    [renamePlan, refetchPlans, t, sessionId],
  );

  const handleRenamePlanSubmit = useCallback(
    async (name: string | null) => {
      if (!renamePlanId) return;
      const ok = await handleRenamePlan(renamePlanId, name);
      if (ok) {
        setRenamePlanId(null);
      }
    },
    [handleRenamePlan, renamePlanId],
  );

  const planBeingRenamed = plans.find((plan) => plan.id === renamePlanId);

  const cartDisabled =
    cart.loading ||
    Boolean(cart.error) ||
    (scopeResult.state === "ready" &&
      !scopeResult.scope.salespersonId &&
      !exhibitor.salespersonId);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- syncs active tab from URL param
    setActiveTab(tabFromUrl);
  }, [tabFromUrl]);

  // L'onglet "Paniers Klipso" n'existe que si des paniers sont présents ;
  // on retombe sur l'analyse sans muter l'état (évite un setState en effet).
  const resolvedActiveTab =
    !hasKlipsoBaskets && activeTab === KLIPSO_BASKETS_TAB
      ? ANALYSE_TAB
      : activeTab;

  const navigateToTab = useCallback(
    (tab: string) => {
      if (tab === ANALYSE_TAB) {
        navigate(`/exhibitors/${exhibitor.id}`, { replace: true });
        return;
      }
      const match = /^plan-(.+)$/.exec(tab);
      if (match) {
        navigate(exhibitorPlanPath(exhibitor.id, match[1]), { replace: true });
      }
    },
    [exhibitor.id, navigate],
  );

  const handleCreatePlan = useCallback(async () => {
    if (cart.cartItems.length === 0 || !cart.cartId) {
      return;
    }

    try {
      const result = await generatePlan({
        variables: { sessionId, cartId: cart.cartId },
      });
      const planId = result.data?.generateCommercialActionPlan?.id;
      await refetchPlans();
      if (planId) {
        const planUrl = exhibitorPlanPath(exhibitor.id, planId);
        setActiveTab(`plan-${planId}`);
        navigate(planUrl, { replace: true });
        toast.success(t("detail.cart.planReady"), {
          action: {
            label: t("detail.cart.viewPlan"),
            onClick: () => navigate(planUrl),
          },
        });
      }
    } catch (err) {
      toast.error(
        t("detail.cart.planCreateError", {
          message: err instanceof Error ? err.message : String(err),
        }),
      );
    }
  }, [
    cart.cartId,
    cart.cartItems.length,
    exhibitor.id,
    generatePlan,
    navigate,
    refetchPlans,
    t,
    sessionId,
  ]);

  const handleDeletePlan = useCallback(
    async (planId: string) => {
      try {
        await deletePlan({ variables: { sessionId, id: planId } });
        await refetchPlans();
        if (activeTab === `plan-${planId}`) {
          setActiveTab(ANALYSE_TAB);
          navigate(`/exhibitors/${exhibitor.id}`, { replace: true });
        }
        toast.success(t("detail.tabs.planDeleted"));
      } catch (err) {
        toast.error(
          t("detail.tabs.planDeleteError", {
            message: err instanceof Error ? err.message : String(err),
          }),
        );
      }
    },
    [activeTab, deletePlan, exhibitor.id, navigate, refetchPlans, t, sessionId],
  );

  const cartSidebarWidth = "28rem";

  return (
    <SidebarProvider
      open={hasCartItems && cartOpen}
      onOpenChange={(open) => {
        if (hasCartItems) {
          setCartOpen(open);
        }
      }}
      className="flex min-h-0 min-w-0 w-full flex-1 overflow-hidden"
      style={
        {
          "--sidebar-width": cartSidebarWidth,
        } as CSSProperties
      }
    >
      <div
        ref={scrollContainerRef}
        className="@container/exhibitor-main flex min-h-0 min-w-0 max-w-full flex-1 flex-col overflow-x-hidden overflow-y-auto"
      >
        <div className="flex flex-col gap-6 pr-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-2">
              <h1 className="font-semibold text-2xl text-foreground tracking-tight md:text-3xl">
                {exhibitor.companyName}
              </h1>
              {calypsoDossierUrl ? (
                <a
                  href={calypsoDossierUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={t("detail.plan.openCalypsoAria")}
                  className={cn(
                    buttonVariants({ variant: "outline", size: "sm" }),
                    "shrink-0",
                  )}
                >
                  {t("detail.plan.calypsoCta")}
                  <ExternalLinkIcon data-icon="inline-end" aria-hidden />
                </a>
              ) : null}
            </div>
            {hasCartItems && !cartDisabled ? (
              <RecommendationCartToggle
                open={cartOpen}
                onOpenChange={setCartOpen}
                itemCount={cart.cartItems.length}
              />
            ) : null}
          </div>

          {cartDisabled && !cart.loading ? (
            <p className="text-muted-foreground text-sm">
              {t("detail.cart.noSalesperson")}
            </p>
          ) : null}

          <WithdrawnProductsNotice
            products={cart.withdrawnProducts}
            onDismiss={() => void cart.dismissWithdrawnProducts()}
            dismissing={cart.dismissingWithdrawn}
          />

          <Tabs
            value={resolvedActiveTab}
            onValueChange={(tab) => {
              setActiveTab(tab);
              navigateToTab(tab);
            }}
            className="min-w-0 w-full max-w-full"
          >
            <TabsList className="h-auto flex-wrap justify-start gap-1">
              <TabsTrigger value={ANALYSE_TAB}>
                {t("detail.tabs.analyse")}
              </TabsTrigger>
              {hasKlipsoBaskets ? (
                <TabsTrigger value={KLIPSO_BASKETS_TAB}>
                  {t("detail.klipsoBaskets.tab")}
                </TabsTrigger>
              ) : null}
              {plans.map((plan) => {
                const tabId = `plan-${plan.id}`;
                const defaultLabel = t("detail.tabs.defaultPlanLabel", {
                  date: planTabLabel(plan.createdAt, locale),
                  interpolation: { escapeValue: false },
                });
                const label =
                  plan.name?.trim() && plan.name.trim().length > 0
                    ? plan.name.trim()
                    : defaultLabel;
                return (
                  <TabsTrigger key={plan.id} value={tabId}>
                    {label}
                  </TabsTrigger>
                );
              })}
            </TabsList>

            <TabsContent
              value={ANALYSE_TAB}
              className="mt-6 flex min-w-0 w-full max-w-full flex-col gap-6"
            >
              <ExhibitorAnalyseContent exhibitor={exhibitor} />
              <ExhibitorRecommendedItemsSection
                exhibitorId={exhibitor.id}
                productIdSet={cart.productIdSet}
                onToggleProduct={cart.toggleProduct}
                scrollSpyEnabled={resolvedActiveTab === ANALYSE_TAB}
                scrollRestore={scrollRestore}
              />
            </TabsContent>

            {hasKlipsoBaskets ? (
              <TabsContent
                value={KLIPSO_BASKETS_TAB}
                className="mt-6 min-w-0 w-full max-w-full"
              >
                <ExhibitorKlipsoBasketsTab
                  exhibitorId={exhibitor.id}
                  calypsoDossierId={exhibitor.calypsoDossierId}
                />
              </TabsContent>
            ) : null}

            {plans.map((plan) => {
              const defaultLabel = t("detail.tabs.defaultPlanLabel", {
                date: planTabLabel(plan.createdAt, locale),
                interpolation: { escapeValue: false },
              });
              return (
                <TabsContent
                  key={plan.id}
                  value={`plan-${plan.id}`}
                  className="mt-6 min-w-0 w-full max-w-full"
                >
                  <CommercialActionPlanTabContent
                    content={plan.content}
                    planId={plan.id}
                    name={plan.name ?? null}
                    defaultName={defaultLabel}
                    products={(plan.products ?? []).flatMap((p) =>
                      p.productId && p.code
                        ? [{ productId: p.productId, code: p.code }]
                        : [],
                    )}
                    exhibitorContact={{
                      contactFirstName: exhibitor.contactFirstName,
                      contactLastName: exhibitor.contactLastName,
                      contactJobTitle: exhibitor.contactJobTitle,
                      contactEmail: exhibitor.contactEmail,
                    }}
                    klipsoExport={plan.klipsoExport ?? null}
                    onPlanChanged={() => {
                      void refetchPlans();
                      void refetchKlipsoBaskets();
                    }}
                    onRename={() => setRenamePlanId(plan.id)}
                    onDelete={() => handleDeletePlan(plan.id)}
                  />
                </TabsContent>
              );
            })}
          </Tabs>

          {planBeingRenamed ? (
            <CommercialActionPlanRenameDialog
              open={renamePlanId !== null}
              onOpenChange={(open) => {
                if (!open) {
                  setRenamePlanId(null);
                }
              }}
              initialName={planBeingRenamed.name ?? ""}
              saving={renamingPlan}
              onSubmit={handleRenamePlanSubmit}
            />
          ) : null}
        </div>
      </div>

      {hasCartItems ? (
        <RecommendationCartSidebar
          cartItems={cart.cartItems}
          quantityByProductId={cart.quantityByProductId}
          scoredMetaByProductId={cart.scoredMetaByProductId}
          onRemove={cart.removeProduct}
          onSetQuantity={cart.setQuantity}
          onClear={cart.clearCart}
          onClose={() => setCartOpen(false)}
          onCreatePlan={() => void handleCreatePlan()}
          onExportToKlipso={(strategy) => void cart.exportToKlipso(strategy)}
          creatingPlan={creatingPlan}
          exportingToKlipso={cart.exportingToKlipso}
          klipsoExportState={cart.klipsoExportState}
          lastKlipsoExport={cart.lastKlipsoExport}
          calypsoDossierId={exhibitor.calypsoDossierId}
          disabled={cartDisabled || !cart.cartId}
          klipsoConfigured={Boolean(activeSession?.klipsoBasicTokenConfigured)}
        />
      ) : null}
    </SidebarProvider>
  );
}
