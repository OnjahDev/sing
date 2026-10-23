"use client";

import { useEffect, useState } from "react";
import { useMutation } from "@apollo/client/react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import {
  RediscoverSectorSourcesDocument,
  UpdateExpoSessionDocument,
  type ExpoSessionFieldsFragment,
  type LlmModelTier,
} from "@comexposium_vas/graphql";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import { CheckIcon, CircleAlertIcon } from "lucide-react";
import { klipsoInstanceFromCalypsoUrl } from "@/lib/klipso-instance-from-url";

type Props = {
  /** Session à configurer (null = dialog fermé / pas de cible). */
  session: ExpoSessionFieldsFragment | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Appelé après un enregistrement réussi (ex. refetch des listes). */
  onSaved?: () => void;
};

/** Une entrée par ligne ↔ liste : trim + suppression des lignes vides et des doublons. */
function linesToList(text: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const line of text.split("\n")) {
    const value = line.trim();
    if (value.length > 0 && !seen.has(value)) {
      seen.add(value);
      out.push(value);
    }
  }
  return out;
}

/**
 * Placeholder volontairement distinctif (plus pâle + italique) pour qu'on comprenne au premier
 * coup d'œil qu'il s'agit d'un exemple de format, pas d'une valeur réellement enregistrée.
 */
type KlipsoBasicAuthMode = "credentials" | "token";

const PLACEHOLDER_HINT = "placeholder:text-muted-foreground/60 placeholder:italic";

const TEXTAREA_CLASS = `flex w-full rounded-md border border-input bg-transparent px-2.5 py-1.5 text-sm shadow-xs outline-none transition-[color,box-shadow] ${PLACEHOLDER_HINT} focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-input/30`;

/**
 * Édition PAR SALON de la config de recherche d'actualités du Brief 2 : presse pro
 * (allowlist), stopwords additionnels du salon, fraîcheur, nombre d'articles, seuil et
 * modèle. Les défauts GLOBAUX (mots-clés de la requête news, taxonomie de signaux, socle
 * de stopwords) ne sont pas ici : ils vivent dans `back/prompts/brief2-news-defaults.json`.
 */
export function SessionNewsConfigDialog({
  session,
  open,
  onOpenChange,
  onSaved,
}: Props) {
  const { t } = useTranslation("manageSessions");
  const [updateSession, { loading }] = useMutation(UpdateExpoSessionDocument);
  const [rediscoverSources, { loading: rediscovering }] = useMutation(
    RediscoverSectorSourcesDocument,
  );

  const [sector, setSector] = useState("");
  const [salonWebsiteUrl, setSalonWebsiteUrl] = useState("");
  const [calypsoBaseUrl, setCalypsoBaseUrl] = useState("");
  const [klipsoInstance, setKlipsoInstance] = useState("");
  const [gaiaEventId, setGaiaEventId] = useState("");
  const [klipsoBasicAuthMode, setKlipsoBasicAuthMode] =
    useState<KlipsoBasicAuthMode>("credentials");
  const [klipsoBasicLoginInput, setKlipsoBasicLoginInput] = useState("");
  const [klipsoBasicPasswordInput, setKlipsoBasicPasswordInput] = useState("");
  const [klipsoBasicTokenInput, setKlipsoBasicTokenInput] = useState("");
  const [clearKlipsoBasicToken, setClearKlipsoBasicToken] = useState(false);
  const [modelTier, setModelTier] = useState<LlmModelTier | "">("");
  const [domains, setDomains] = useState("");
  const [nameStopwords, setNameStopwords] = useState("");
  const [maxAgeDays, setMaxAgeDays] = useState("365");
  const [maxArticles, setMaxArticles] = useState("3");
  const [minConfidence, setMinConfidence] = useState("0.5");

  // Réhydrate le formulaire à chaque changement de session cible.
  useEffect(() => {
    if (session) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- rehydrates form fields from target session
      setSector(session.sector ?? "");
      setSalonWebsiteUrl(session.salonWebsiteUrl ?? "");
      setCalypsoBaseUrl(session.calypsoDossierBaseUrl ?? "");
      setKlipsoInstance(session.klipsoInstance ?? "");
      setGaiaEventId(session.gaiaEventId ?? "");
      setKlipsoBasicAuthMode("credentials");
      setKlipsoBasicLoginInput("");
      setKlipsoBasicPasswordInput("");
      setKlipsoBasicTokenInput("");
      setClearKlipsoBasicToken(false);
      setModelTier(session.newsModelTier ?? "");
      setDomains(session.newsSearchDomains.join("\n"));
      setNameStopwords(session.newsNameStopwords.join("\n"));
      setMaxAgeDays(String(session.newsMaxAgeDays));
      setMaxArticles(String(session.newsMaxArticles));
      setMinConfidence(String(session.newsMinConfidence));
    }
  }, [session]);

  // Persiste le formulaire courant (validation incluse) SANS notifier ni fermer le dialog.
  // Renvoie false si la validation échoue ou si la mutation jette. Réutilisé par
  // « Enregistrer » ET « Relancer la découverte » : ce dernier doit refléter les valeurs
  // à l'écran (le secteur notamment), car la découverte côté serveur lit le salon en base.
  const persistForm = async (): Promise<boolean> => {
    if (!session) {
      return false;
    }
    const parsedAgeDays = Number.parseInt(maxAgeDays, 10);
    const parsedArticles = Number.parseInt(maxArticles, 10);
    const parsedConfidence = Number.parseFloat(minConfidence);
    if (
      !Number.isFinite(parsedAgeDays) ||
      parsedAgeDays < 1 ||
      !Number.isFinite(parsedArticles) ||
      parsedArticles < 1
    ) {
      toast.error(t("newsConfig.invalidNumbers"));
      return false;
    }
    if (
      !Number.isFinite(parsedConfidence) ||
      parsedConfidence < 0 ||
      parsedConfidence > 1
    ) {
      toast.error(t("newsConfig.invalidConfidence"));
      return false;
    }
    try {
      let klipsoBasicLogin: string | undefined;
      let klipsoBasicPassword: string | undefined;
      let klipsoBasicToken: string | null | undefined;
      if (clearKlipsoBasicToken) {
        // Effacer prime sur tout le reste : les champs ont été vidés au clic, mais on ne
        // dépend pas de cet état pour ignorer une saisie résiduelle.
        klipsoBasicToken = null;
      } else if (klipsoBasicAuthMode === "credentials") {
        const login = klipsoBasicLoginInput.trim();
        const password = klipsoBasicPasswordInput;
        if ((login.length > 0) !== (password.length > 0)) {
          toast.error(t("newsConfig.klipsoBasicCredentialsIncomplete"));
          return false;
        }
        klipsoBasicLogin = login.length > 0 ? login : undefined;
        klipsoBasicPassword = password.length > 0 ? password : undefined;
      } else {
        const tokenInput = klipsoBasicTokenInput.trim();
        klipsoBasicToken = tokenInput.length > 0 ? tokenInput : undefined;
      }
      await updateSession({
        variables: {
          id: session.id,
          input: {
            sector: sector.trim() || null,
            salonWebsiteUrl: salonWebsiteUrl.trim() || null,
            calypsoDossierBaseUrl: calypsoBaseUrl.trim() || null,
            klipsoInstance: klipsoInstance.trim() || null,
            gaiaEventId: gaiaEventId.trim() || null,
            klipsoBasicLogin,
            klipsoBasicPassword,
            klipsoBasicToken,
            newsModelTier: modelTier || null,
            newsSearchDomains: linesToList(domains),
            newsNameStopwords: linesToList(nameStopwords),
            newsMaxAgeDays: parsedAgeDays,
            newsMaxArticles: parsedArticles,
            newsMinConfidence: parsedConfidence,
          },
        },
      });
      setKlipsoBasicAuthMode("credentials");
      setKlipsoBasicLoginInput("");
      setKlipsoBasicPasswordInput("");
      setKlipsoBasicTokenInput("");
      setClearKlipsoBasicToken(false);
      return true;
    } catch (err) {
      toast.error(
        t("error", {
          message: err instanceof Error ? err.message : String(err),
        }),
      );
      return false;
    }
  };

  const handleSave = async (): Promise<void> => {
    if (!(await persistForm())) {
      return;
    }
    toast.success(t("newsConfig.saved"));
    onSaved?.();
    onOpenChange(false);
  };

  // Relance la découverte auto des sources du secteur (opération longue). Enregistre
  // D'ABORD le formulaire (le secteur saisi notamment) pour que la découverte côté serveur,
  // qui lit le salon en base, reflète bien ce qui est à l'écran ; écrase ensuite l'allowlist
  // côté serveur puis reflète le résultat dans le textarea.
  const handleRediscover = async (): Promise<void> => {
    if (!session) {
      return;
    }
    if (!(await persistForm())) {
      return;
    }
    try {
      const { data } = await rediscoverSources({
        variables: { sessionId: session.id },
      });
      const updated = data?.rediscoverSectorSources;
      if (updated) {
        setDomains(updated.newsSearchDomains.join("\n"));
      }
      toast.success(
        t("newsConfig.rediscoverDone", {
          count: updated?.newsSearchDomains.length ?? 0,
        }),
      );
      onSaved?.();
    } catch (err) {
      toast.error(
        t("error", {
          message: err instanceof Error ? err.message : String(err),
        }),
      );
    }
  };

  const busy = loading || rediscovering;

  const handleCalypsoBaseUrlChange = (value: string): void => {
    setCalypsoBaseUrl(value);
    if (!klipsoInstance.trim()) {
      const derived = klipsoInstanceFromCalypsoUrl(value);
      if (derived) {
        setKlipsoInstance(derived);
      }
    }
  };

  const klipsoTokenConfigured =
    Boolean(session?.klipsoBasicTokenConfigured) && !clearKlipsoBasicToken;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[85vh] max-w-lg flex-col gap-4 overflow-y-auto">
        <DialogHeader>
          <DialogTitle>
            {t("newsConfig.title", { name: session?.displayName ?? "" })}
          </DialogTitle>
        </DialogHeader>

        <p className="text-sm text-muted-foreground">{t("newsConfig.hint")}</p>

        <div className="space-y-1.5">
          <Label htmlFor="salon-sector">{t("newsConfig.sectorLabel")}</Label>
          <Input
            id="salon-sector"
            value={sector}
            onChange={(e) => setSector(e.target.value)}
            placeholder={t("newsConfig.sectorPlaceholder")}
            className={PLACEHOLDER_HINT}
            disabled={loading}
          />
          <p className="text-xs text-muted-foreground">
            {t("newsConfig.sectorHelp")}
          </p>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="salon-website">
            {t("newsConfig.salonWebsiteLabel")}
          </Label>
          <Input
            id="salon-website"
            value={salonWebsiteUrl}
            onChange={(e) => setSalonWebsiteUrl(e.target.value)}
            placeholder={t("newsConfig.salonWebsitePlaceholder")}
            className={PLACEHOLDER_HINT}
            disabled={loading}
          />
          <p className="text-xs text-muted-foreground">
            {t("newsConfig.salonWebsiteHelp")}
          </p>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="calypso-base-url">
            {t("newsConfig.calypsoBaseUrlLabel")}
          </Label>
          <Input
            id="calypso-base-url"
            value={calypsoBaseUrl}
            onChange={(e) => handleCalypsoBaseUrlChange(e.target.value)}
            placeholder={t("newsConfig.calypsoBaseUrlPlaceholder")}
            className={PLACEHOLDER_HINT}
            disabled={loading}
          />
          <p className="text-xs text-muted-foreground">
            {t("newsConfig.calypsoBaseUrlHelp")}
          </p>
        </div>

        <div className="space-y-3 rounded-md border border-border p-3">
          <p className="text-sm font-medium">{t("newsConfig.klipsoSectionTitle")}</p>
          <p className="text-xs text-muted-foreground">
            {t("newsConfig.klipsoSectionHelp")}
          </p>

          {klipsoTokenConfigured ? (
            <p className="flex items-start gap-1.5 text-xs text-emerald-700 dark:text-emerald-400">
              <CheckIcon className="mt-0.5 size-3.5 shrink-0" />
              {t("newsConfig.klipsoAccountConfiguredStatus")}
            </p>
          ) : (
            <p className="flex items-start gap-1.5 text-xs text-muted-foreground">
              <CircleAlertIcon className="mt-0.5 size-3.5 shrink-0" />
              {t("newsConfig.klipsoAccountNotConfiguredStatus")}
            </p>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="klipso-instance">
              {t("newsConfig.klipsoInstanceLabel")}
            </Label>
            <Input
              id="klipso-instance"
              value={klipsoInstance}
              onChange={(e) => setKlipsoInstance(e.target.value)}
              placeholder={t("newsConfig.klipsoInstancePlaceholder")}
              className={PLACEHOLDER_HINT}
              disabled={loading}
            />
            <p className="text-xs text-muted-foreground">
              {t("newsConfig.klipsoInstanceHelp")}
            </p>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="gaia-event-id">
              {t("newsConfig.gaiaEventIdLabel")}
            </Label>
            <Input
              id="gaia-event-id"
              value={gaiaEventId}
              onChange={(e) => setGaiaEventId(e.target.value)}
              placeholder={t("newsConfig.gaiaEventIdPlaceholder")}
              className={cn(PLACEHOLDER_HINT, "font-mono text-xs")}
              disabled={loading}
            />
            <p className="text-xs text-muted-foreground">
              {t("newsConfig.gaiaEventIdHelp")}
            </p>
          </div>

          <div className="flex items-center gap-3">
            <Label htmlFor="klipso-basic-auth-mode" className="shrink-0">
              {t("newsConfig.klipsoBasicAuthModeLabel")}
            </Label>
            <select
              id="klipso-basic-auth-mode"
              value={klipsoBasicAuthMode}
              onChange={(e) => {
                const next = e.target.value as KlipsoBasicAuthMode;
                setKlipsoBasicAuthMode(next);
                setClearKlipsoBasicToken(false);
                if (next === "credentials") {
                  setKlipsoBasicTokenInput("");
                } else {
                  setKlipsoBasicLoginInput("");
                  setKlipsoBasicPasswordInput("");
                }
              }}
              className={cn(TEXTAREA_CLASS, "min-w-0 flex-1")}
              disabled={loading}
            >
              <option value="credentials">
                {t("newsConfig.klipsoBasicAuthModeCredentials")}
              </option>
              <option value="token">
                {t("newsConfig.klipsoBasicAuthModeToken")}
              </option>
            </select>
          </div>

          {klipsoBasicAuthMode === "credentials" ? (
            <>
              <div className="space-y-1.5">
                <Label htmlFor="klipso-basic-login">
                  {t("newsConfig.klipsoBasicLoginLabel")}
                </Label>
                <Input
                  id="klipso-basic-login"
                  type="text"
                  autoComplete="off"
                  value={klipsoBasicLoginInput}
                  onChange={(e) => {
                    setKlipsoBasicLoginInput(e.target.value);
                    if (e.target.value.trim().length > 0) {
                      setClearKlipsoBasicToken(false);
                    }
                  }}
                  placeholder={t("newsConfig.klipsoBasicLoginPlaceholder")}
                  className={PLACEHOLDER_HINT}
                  disabled={loading}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="klipso-basic-password">
                  {t("newsConfig.klipsoBasicPasswordLabel")}
                </Label>
                <Input
                  id="klipso-basic-password"
                  type="password"
                  autoComplete="new-password"
                  value={klipsoBasicPasswordInput}
                  onChange={(e) => {
                    setKlipsoBasicPasswordInput(e.target.value);
                    if (e.target.value.trim().length > 0) {
                      setClearKlipsoBasicToken(false);
                    }
                  }}
                  placeholder={t("newsConfig.klipsoBasicPasswordPlaceholder")}
                  className={PLACEHOLDER_HINT}
                  disabled={loading}
                />
                <p className="text-xs text-muted-foreground">
                  {t("newsConfig.klipsoBasicCredentialsHelp")}
                </p>
              </div>

              {klipsoTokenConfigured ||
              klipsoBasicLoginInput.length > 0 ||
              klipsoBasicPasswordInput.length > 0 ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setKlipsoBasicLoginInput("");
                    setKlipsoBasicPasswordInput("");
                    setClearKlipsoBasicToken(true);
                  }}
                  disabled={loading}
                >
                  {t("newsConfig.klipsoBasicTokenClear")}
                </Button>
              ) : null}
            </>
          ) : (
            <div className="space-y-1.5">
              <Label htmlFor="klipso-basic-token">
                {t("newsConfig.klipsoBasicTokenLabel")}
              </Label>
              <div className="flex gap-2">
                <Input
                  id="klipso-basic-token"
                  type="password"
                  value={klipsoBasicTokenInput}
                  onChange={(e) => {
                    setKlipsoBasicTokenInput(e.target.value);
                    if (e.target.value.trim().length > 0) {
                      setClearKlipsoBasicToken(false);
                    }
                  }}
                  placeholder={
                    klipsoTokenConfigured
                      ? t("newsConfig.klipsoBasicTokenConfiguredPlaceholder")
                      : t("newsConfig.klipsoBasicTokenPlaceholder")
                  }
                  className={PLACEHOLDER_HINT}
                  disabled={loading}
                />
                {klipsoTokenConfigured || klipsoBasicTokenInput.length > 0 ? (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="shrink-0"
                    onClick={() => {
                      setKlipsoBasicTokenInput("");
                      setClearKlipsoBasicToken(true);
                    }}
                    disabled={loading}
                  >
                    {t("newsConfig.klipsoBasicTokenClear")}
                  </Button>
                ) : null}
              </div>
              <p className="text-xs text-muted-foreground">
                {t("newsConfig.klipsoBasicTokenHelp")}
              </p>
            </div>
          )}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="news-domains">{t("newsConfig.domainsLabel")}</Label>
          <textarea
            id="news-domains"
            value={domains}
            onChange={(e) => setDomains(e.target.value)}
            rows={6}
            placeholder={t("newsConfig.domainsPlaceholder")}
            className={cn(TEXTAREA_CLASS, "font-mono")}
            disabled={busy}
          />
          <p className="text-xs text-muted-foreground">
            {t("newsConfig.domainsHelp")}
          </p>
          {/* Toujours visible : « Générer » tant qu'aucune découverte n'a eu lieu, « Relancer »
              ensuite. `rediscover` force la découverte dans les deux cas (cf. persistForm : le
              secteur saisi est enregistré avant de lancer la recherche). Désactivé tant que le
              secteur n'est pas renseigné : il conditionne trop la qualité de la découverte. */}
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void handleRediscover()}
            disabled={busy || sector.trim().length === 0}
          >
            {rediscovering
              ? t("newsConfig.rediscovering")
              : session?.sectorSourcesDiscoveredAt
                ? t("newsConfig.rediscover")
                : t("newsConfig.discover")}
          </Button>
          {sector.trim().length === 0 ? (
            <p className="text-xs text-muted-foreground">
              {t("newsConfig.discoverNeedsSector")}
            </p>
          ) : null}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="news-stopwords">
            {t("newsConfig.stopwordsLabel")}
          </Label>
          <textarea
            id="news-stopwords"
            value={nameStopwords}
            onChange={(e) => setNameStopwords(e.target.value)}
            rows={4}
            placeholder={t("newsConfig.stopwordsPlaceholder")}
            className={cn(TEXTAREA_CLASS, "font-mono")}
            disabled={loading}
          />
          <p className="text-xs text-muted-foreground">
            {t("newsConfig.stopwordsHelp")}
          </p>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="news-model-tier">
            {t("newsConfig.modelTierLabel")}
          </Label>
          <select
            id="news-model-tier"
            value={modelTier}
            onChange={(e) => setModelTier(e.target.value as LlmModelTier | "")}
            className={TEXTAREA_CLASS}
            disabled={loading}
          >
            <option value="">{t("newsConfig.modelTierDefault")}</option>
            <option value="SMALL">SMALL</option>
            <option value="MEDIUM">MEDIUM</option>
            <option value="LARGE">LARGE</option>
          </select>
          <p className="text-xs text-muted-foreground">
            {t("newsConfig.modelTierHelp")}
          </p>
        </div>

        <div className="grid grid-cols-3 gap-4">
          <div className="space-y-1.5">
            <Label htmlFor="news-max-age">
              {t("newsConfig.maxAgeDaysLabel")}
            </Label>
            <Input
              id="news-max-age"
              type="number"
              min={1}
              value={maxAgeDays}
              onChange={(e) => setMaxAgeDays(e.target.value)}
              disabled={loading}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="news-max-articles">
              {t("newsConfig.maxArticlesLabel")}
            </Label>
            <Input
              id="news-max-articles"
              type="number"
              min={1}
              value={maxArticles}
              onChange={(e) => setMaxArticles(e.target.value)}
              disabled={loading}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="news-min-confidence">
              {t("newsConfig.minConfidenceLabel")}
            </Label>
            <Input
              id="news-min-confidence"
              type="number"
              min={0}
              max={1}
              step={0.05}
              value={minConfidence}
              onChange={(e) => setMinConfidence(e.target.value)}
              disabled={loading}
            />
          </div>
        </div>

        <div className="flex justify-end gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={busy}
          >
            {t("newsConfig.cancel")}
          </Button>
          <Button
            type="button"
            onClick={() => void handleSave()}
            disabled={busy}
          >
            {t("newsConfig.save")}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
