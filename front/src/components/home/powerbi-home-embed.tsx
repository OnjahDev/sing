"use client";

import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { models } from "powerbi-client";
import { PowerBIEmbed } from "powerbi-client-react";
import { Button } from "@/components/ui/button";
import { getApiBase } from "@/lib/api-base";
import { authClient } from "@/lib/auth-client";

type EmbedPayload = {
  accessToken: string;
  embedUrl: string;
  reportId: string;
  expiration?: string;
};

type ApiErrorBody = {
  message?: string | string[];
  code?: string;
  powerBi?: {
    step?: "getReport";
    status?: number;
    code?: string | null;
  };
};

type ErrorState = {
  status: "error";
  message: string;
  code?: string;
  powerBi?: ApiErrorBody["powerBi"];
};

const MICROSOFT_REQUIRED_CODES = new Set([
  "POWER_BI_MICROSOFT_REQUIRED",
  "POWER_BI_CONSENT_REQUIRED",
]);

export function PowerbiHomeEmbed() {
  const { t } = useTranslation("home");
  const [microsoftPending, setMicrosoftPending] = useState(false);
  const [state, setState] = useState<
    | { status: "idle" }
    | { status: "loading" }
    | ErrorState
    | { status: "ready"; payload: EmbedPayload }
  >({ status: "idle" });

  const load = useCallback(async () => {
    setState({ status: "loading" });
    try {
      const url = `${getApiBase()}/api/powerbi/vas/embed`;
      const res = await fetch(url, { credentials: "include" });
      const contentType = res.headers.get("content-type") ?? "";
      const text = await res.text();
      if (!res.ok) {
        // Cloudflare (ou nginx) intercepte les 5xx d'origine et renvoie une page
        // HTML : ne pas l'afficher brute, montrer un message explicite.
        if (contentType.includes("text/html") || res.status >= 500) {
          setState({
            status: "error",
            message: t("powerBiReport.errorServiceUnavailable"),
          });
          return;
        }
        let detail = text;
        let powerBi: ApiErrorBody["powerBi"] | undefined;
        let code: string | undefined;
        try {
          const j = JSON.parse(text) as ApiErrorBody & {
            message?: ApiErrorBody | string | string[];
          };
          const nested =
            j.message && typeof j.message === "object" && !Array.isArray(j.message)
              ? j.message
              : j;
          if (Array.isArray(nested.message)) {
            detail = nested.message.join(", ");
          } else if (typeof nested.message === "string") {
            detail = nested.message;
          }
          powerBi = nested.powerBi ?? j.powerBi;
          code = nested.code ?? j.code;
        } catch {
          /* keep raw */
        }
        const needsMicrosoft =
          res.status === 403 && code && MICROSOFT_REQUIRED_CODES.has(code);
        setState({
          status: "error",
          message: needsMicrosoft
            ? detail || t("powerBiReport.errorMicrosoftRequired")
            : res.status === 401 && !powerBi
              ? t("powerBiReport.errorUnauthorized")
              : detail || t("powerBiReport.errorGeneric"),
          code,
          powerBi,
        });
        return;
      }
      const payload = JSON.parse(text) as EmbedPayload;
      if (!payload.accessToken || !payload.embedUrl || !payload.reportId) {
        setState({ status: "error", message: t("powerBiReport.errorGeneric") });
        return;
      }
      setState({ status: "ready", payload });
    } catch {
      setState({ status: "error", message: t("powerBiReport.errorGeneric") });
    }
  }, [t]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- triggers async load that sets state from the result
    void load();
  }, [load]);

  const handleMicrosoftSignIn = async () => {
    setMicrosoftPending(true);
    try {
      const { error } = await authClient.signIn.social({
        provider: "microsoft",
        callbackURL: "/",
      });
      if (error) {
        setState({
          status: "error",
          message:
            error.message ?? t("powerBiReport.errorMicrosoftSignInFailed"),
          code: "POWER_BI_MICROSOFT_REQUIRED",
        });
      }
    } catch (e) {
      const message =
        e instanceof Error
          ? e.message
          : t("powerBiReport.errorMicrosoftSignInFailed");
      setState({
        status: "error",
        message,
        code: "POWER_BI_MICROSOFT_REQUIRED",
      });
    } finally {
      setMicrosoftPending(false);
    }
  };

  if (state.status === "loading" || state.status === "idle") {
    return (
      <div className="bg-muted/40 flex min-h-[520px] items-center justify-center rounded-lg border text-sm text-muted-foreground">
        {t("powerBiReport.loading")}
      </div>
    );
  }

  if (state.status === "error") {
    const pbi = state.powerBi;
    // Le bouton « Se connecter avec Microsoft » est utile aussi quand l'API
    // Power BI renvoie 401/403 : reconsentir rafraîchit les scopes PBI du
    // refresh token, ce qui résout le cas le plus fréquent.
    const showMicrosoftCta =
      Boolean(state.code && MICROSOFT_REQUIRED_CODES.has(state.code)) ||
      pbi?.status === 401 ||
      pbi?.status === 403;
    return (
      <div className="bg-muted/40 flex min-h-[520px] flex-col items-center justify-center gap-4 rounded-lg border p-6 text-center">
        <p className="font-heading text-base font-semibold">
          {t("powerBiReport.errorTitle")}
        </p>
        <p className="max-w-2xl text-sm text-muted-foreground whitespace-pre-line">
          {state.message}
        </p>
        {pbi ? (
          <p className="text-muted-foreground/80 max-w-2xl text-xs">
            <span className="font-mono">
              {t("powerBiReport.errorMeta", {
                step: pbi.step ?? "?",
                status: pbi.status ?? "?",
                code: pbi.code ?? "—",
              })}
            </span>
          </p>
        ) : null}
        <div className="flex flex-wrap items-center justify-center gap-2">
          {showMicrosoftCta ? (
            <Button
              type="button"
              variant="default"
              size="sm"
              disabled={microsoftPending}
              onClick={() => void handleMicrosoftSignIn()}
            >
              {t("powerBiReport.signInMicrosoft")}
            </Button>
          ) : null}
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => void load()}
          >
            {t("powerBiReport.retry")}
          </Button>
        </div>
      </div>
    );
  }

  const { payload } = state;

  return (
    <div className="min-h-[520px] w-full overflow-hidden rounded-lg border bg-background">
      <PowerBIEmbed
        cssClassName="h-[min(70vh,720px)] w-full [&_iframe]:block [&_iframe]:min-h-[520px] [&_iframe]:w-full"
        embedConfig={{
          type: "report",
          id: payload.reportId,
          embedUrl: payload.embedUrl,
          accessToken: payload.accessToken,
          tokenType: models.TokenType.Aad,
        }}
      />
    </div>
  );
}
