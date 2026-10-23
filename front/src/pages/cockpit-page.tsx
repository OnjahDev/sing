"use client";

import { useTranslation } from "react-i18next";
import { SessionCommercialTargetSection } from "@/components/home/session-commercial-target-section";
import { PowerbiHomeEmbed } from "@/components/home/powerbi-home-embed";
import { useActiveSession } from "@/providers/session-context";
import { activeSessionId } from "@/lib/edition-defaults";

export function CockpitPage() {
  const { t } = useTranslation("home");
  const { activeSession } = useActiveSession();
  const salonName = activeSession?.displayName ?? activeSessionId();

  return (
    <div className="flex flex-col gap-10 pb-2">
      <header>
        <h1 className="font-heading text-2xl font-semibold tracking-tight md:text-3xl">
          {t("pageHeading", { salon: salonName })}
        </h1>
      </header>

      <SessionCommercialTargetSection />

      <section
        aria-label={t("powerBiReport.title")}
        className="flex flex-col gap-4"
      >
        <p className="text-xs font-semibold tracking-wide text-muted-foreground">
          {t("powerBiReport.eyebrow")}
        </p>
        <PowerbiHomeEmbed />
      </section>
    </div>
  );
}
