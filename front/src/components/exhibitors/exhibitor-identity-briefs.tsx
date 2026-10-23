"use client";

import {
  createContext,
  useCallback,
  useContext,
  useState,
  type ReactNode,
} from "react";
import { useMutation, useQuery } from "@apollo/client/react";
import { RefreshCcwIcon, SparklesIcon, CircleHelpIcon, NewspaperIcon } from "lucide-react";
import { useTranslation } from "react-i18next";
import {
  EnsureExhibitorBrief1Document,
  EnsureExhibitorBrief2Document,
  ExhibitorBriefSetDocument,
} from "@comexposium_vas/graphql";
import { MarkdownLinksText } from "@/components/exhibitors/markdown-links-text";
import { AiSynthesisBadge } from "@/components/exhibitors/ai-synthesis-badge";
import { Button } from "@/components/ui/button";
import { DetailSectionCard } from "@/components/ui/detail-section-card";
import { Skeleton } from "@/components/ui/skeleton";
import {
  SALES_AID_NEWS_SECTION_KEY,
  SALES_AID_PRIORITY_SECTION_KEY,
  recommendationSectionDomId,
} from "@/lib/recommendation-section-meta";
import { activeSessionId } from "@/lib/edition-defaults";
import { useActiveSession } from "@/providers/session-context";

type ExhibitorIdentityBriefsProps = {
  exhibitorId: string;
  children: ReactNode;
};

type BriefSetContextValue = {
  briefSet:
    | {
        brief1: string;
        brief2: string;
      }
    | null
    | undefined;
  generatingBrief1: boolean;
  generatingBrief2: boolean;
  cacheLoading: boolean;
  brief1Error: Error | undefined;
  brief2Error: Error | undefined;
  handleBrief1: () => void;
  handleBrief2: () => void;
  brief1Open: boolean;
  brief2Open: boolean;
  setBrief1Open: (open: boolean) => void;
  setBrief2Open: (open: boolean) => void;
};

const BriefSetContext = createContext<BriefSetContextValue | null>(null);

function useBriefSetContext() {
  const value = useContext(BriefSetContext);
  if (!value) {
    throw new Error(
      "ExhibitorIdentityBriefs components must be used within ExhibitorIdentityBriefsProvider",
    );
  }
  return value;
}

function BriefCardHeaderActions({ briefNumber }: { briefNumber: 1 | 2 }) {
  const { t } = useTranslation("exhibitors");
  const {
    briefSet,
    generatingBrief1,
    generatingBrief2,
    cacheLoading,
    handleBrief1,
    handleBrief2,
  } = useBriefSetContext();
  const { activeSession } = useActiveSession();

  const hasContent =
    briefNumber === 1
      ? Boolean(briefSet?.brief1?.trim())
      : Boolean(briefSet?.brief2?.trim());
  const isGenerating =
    briefNumber === 1 ? generatingBrief1 : generatingBrief2;
  const onAction = briefNumber === 1 ? handleBrief1 : handleBrief2;
  // Brief 2 s'appuie sur le secteur du salon (découverte de sources, recherche
  // d'actus) : sans secteur renseigné, on bloque la génération.
  const brief2SectorMissing =
    briefNumber === 2 && activeSession != null && !activeSession.sector?.trim();

  return (
    <Button
      variant={hasContent ? "outline" : "default"}
      size="sm"
      onClick={onAction}
      disabled={isGenerating || cacheLoading || brief2SectorMissing}
      aria-label={
        hasContent
          ? t("detail.salesAid.regenerate")
          : t("detail.salesAid.generateBrief")
      }
      className="shrink-0"
    >
      {hasContent ? (
        <RefreshCcwIcon
          className={isGenerating ? "animate-spin" : undefined}
          aria-hidden
        />
      ) : (
        <SparklesIcon aria-hidden />
      )}
      {isGenerating
        ? t("detail.salesAid.generating")
        : hasContent
          ? t("detail.salesAid.regenerate")
          : t("detail.salesAid.generateBrief")}
    </Button>
  );
}

function BriefSectionBody({
  briefContent,
  skeleton,
  children,
  briefNumber,
}: {
  briefContent: string | null | undefined;
  skeleton: ReactNode;
  children: ReactNode;
  briefNumber: 1 | 2;
}) {
  const { t } = useTranslation("exhibitors");
  const {
    generatingBrief1,
    generatingBrief2,
    cacheLoading,
    brief1Error,
    brief2Error,
  } = useBriefSetContext();
  const { activeSession } = useActiveSession();
  const hasContent = Boolean(briefContent?.trim());
  const sectionGenerating =
    briefNumber === 1 ? generatingBrief1 : generatingBrief2;
  const sectionError = briefNumber === 1 ? brief1Error : brief2Error;

  if (sectionGenerating || (cacheLoading && !hasContent)) {
    return skeleton;
  }
  if (hasContent) {
    return children;
  }
  if (sectionError) {
    return (
      <p className="text-destructive text-sm">
        {t("detail.salesAid.error", { message: sectionError.message })}
      </p>
    );
  }
  if (
    briefNumber === 2 &&
    activeSession != null &&
    !activeSession.sector?.trim()
  ) {
    // Message porté par l'en-tête (headerFooter, toujours visible même carte
    // repliée) : on laisse le corps vide plutôt que d'afficher le placeholder
    // « cliquez sur Générer » qui serait trompeur (bouton désactivé).
    return null;
  }
  return (
    <p className="text-muted-foreground text-sm leading-relaxed">
      {t("detail.salesAid.placeholder")}
    </p>
  );
}

function BriefOneSkeleton() {
  return (
    <div className="flex flex-col gap-2">
      <Skeleton className="h-4 w-1/3" />
      <Skeleton className="h-3 w-full" />
      <Skeleton className="h-3 w-11/12" />
    </div>
  );
}

function BriefTwoSkeleton() {
  return (
    <div className="flex flex-col gap-2">
      <Skeleton className="h-4 w-2/5" />
      <Skeleton className="h-3 w-full" />
      <Skeleton className="h-3 w-10/12" />
      <Skeleton className="h-3 w-1/4" />
    </div>
  );
}

type BriefSetSnapshot = {
  brief1: string;
  brief2: string;
};

function mergeBriefSetFields(
  cached: BriefSetSnapshot | null | undefined,
  fromBrief1: BriefSetSnapshot | null | undefined,
  fromBrief2: BriefSetSnapshot | null | undefined,
): BriefSetSnapshot | null {
  if (!cached && !fromBrief1 && !fromBrief2) {
    return null;
  }
  return {
    brief1:
      fromBrief1?.brief1?.trim() ||
      fromBrief2?.brief1?.trim() ||
      cached?.brief1?.trim() ||
      "",
    brief2:
      fromBrief2?.brief2?.trim() ||
      fromBrief1?.brief2?.trim() ||
      cached?.brief2?.trim() ||
      "",
  };
}

export function ExhibitorIdentityBriefsProvider({
  exhibitorId,
  children,
}: ExhibitorIdentityBriefsProps) {
  const sessionId = activeSessionId();
  const refetchQueries = [
    { query: ExhibitorBriefSetDocument, variables: { sessionId, exhibitorId } },
  ];

  const { data: cachedData, loading: cacheLoading } = useQuery(
    ExhibitorBriefSetDocument,
    { variables: { sessionId, exhibitorId } },
  );

  const [brief1Open, setBrief1Open] = useState(false);
  const [brief2Open, setBrief2Open] = useState(false);

  const [
    ensureBrief1,
    { data: brief1MutationData, loading: generatingBrief1, error: brief1Error },
  ] = useMutation(EnsureExhibitorBrief1Document, { refetchQueries });

  const [
    ensureBrief2,
    { data: brief2MutationData, loading: generatingBrief2, error: brief2Error },
  ] = useMutation(EnsureExhibitorBrief2Document, { refetchQueries });

  const briefSet = mergeBriefSetFields(
    cachedData?.exhibitorBriefSet,
    brief1MutationData?.ensureExhibitorBrief1,
    brief2MutationData?.ensureExhibitorBrief2,
  );

  const handleBrief1 = useCallback(() => {
    setBrief1Open(true);
    void ensureBrief1({
      variables: {
        sessionId,
        exhibitorId,
        force: briefSet?.brief1?.trim() ? true : undefined,
      },
    });
  }, [ensureBrief1, exhibitorId, briefSet?.brief1, sessionId]);

  const handleBrief2 = useCallback(() => {
    setBrief2Open(true);
    void ensureBrief2({
      variables: {
        sessionId,
        exhibitorId,
        force: briefSet?.brief2?.trim() ? true : undefined,
      },
    });
  }, [ensureBrief2, exhibitorId, briefSet?.brief2, sessionId]);

  return (
    <BriefSetContext.Provider
      value={{
        briefSet,
        generatingBrief1,
        generatingBrief2,
        cacheLoading,
        brief1Error: brief1Error ?? undefined,
        brief2Error: brief2Error ?? undefined,
        handleBrief1,
        handleBrief2,
        brief1Open,
        brief2Open,
        setBrief1Open,
        setBrief2Open,
      }}
    >
      {children}
    </BriefSetContext.Provider>
  );
}

export function ExhibitorIdentityBrief1Card() {
  const { t } = useTranslation("exhibitors");
  const { briefSet, brief1Open, setBrief1Open } = useBriefSetContext();
  const hasBrief1 = Boolean(briefSet?.brief1?.trim());

  return (
    <DetailSectionCard
      icon={CircleHelpIcon}
      title={
        <span className="inline-flex flex-wrap items-center gap-2">
          {t("detail.salesAid.brief1Title")}
          <AiSynthesisBadge muted={!hasBrief1} />
        </span>
      }
      headerEnd={<BriefCardHeaderActions briefNumber={1} />}
      contentClassName="px-4 py-3"
      cardClassName="min-w-0"
      collapsible
      open={brief1Open}
      onOpenChange={setBrief1Open}
    >
      <div id={recommendationSectionDomId(SALES_AID_PRIORITY_SECTION_KEY)}>
        <BriefSectionBody
          briefContent={briefSet?.brief1}
          skeleton={<BriefOneSkeleton />}
          briefNumber={1}
        >
          <MarkdownLinksText content={briefSet?.brief1 ?? ""} />
        </BriefSectionBody>
      </div>
    </DetailSectionCard>
  );
}

export function ExhibitorIdentityBrief2Card() {
  const { t } = useTranslation("exhibitors");
  const { briefSet, brief2Open, setBrief2Open } = useBriefSetContext();
  const { activeSession } = useActiveSession();
  const hasBrief2 = Boolean(briefSet?.brief2?.trim());
  const sectorMissing = activeSession != null && !activeSession.sector?.trim();

  return (
    <DetailSectionCard
      icon={NewspaperIcon}
      title={
        <span className="inline-flex flex-wrap items-center gap-2">
          {t("detail.salesAid.brief2Title")}
          <AiSynthesisBadge muted={!hasBrief2} />
        </span>
      }
      headerEnd={<BriefCardHeaderActions briefNumber={2} />}
      headerFooter={
        sectorMissing ? (
          <p className="text-sm text-muted-foreground leading-relaxed">
            {t("detail.salesAid.brief2NeedsSector")}
          </p>
        ) : undefined
      }
      contentClassName="px-4 py-3"
      cardClassName="min-w-0"
      collapsible
      open={brief2Open}
      onOpenChange={setBrief2Open}
    >
      <div id={recommendationSectionDomId(SALES_AID_NEWS_SECTION_KEY)}>
        <BriefSectionBody
          briefContent={briefSet?.brief2}
          skeleton={<BriefTwoSkeleton />}
          briefNumber={2}
        >
          <MarkdownLinksText content={briefSet?.brief2 ?? ""} />
        </BriefSectionBody>
      </div>
    </DetailSectionCard>
  );
}

/** @deprecated Utiliser ExhibitorIdentityBrief1Card et ExhibitorIdentityBrief2Card. */
export function ExhibitorIdentityBriefsContent() {
  return (
    <>
      <ExhibitorIdentityBrief1Card />
      <ExhibitorIdentityBrief2Card />
    </>
  );
}
