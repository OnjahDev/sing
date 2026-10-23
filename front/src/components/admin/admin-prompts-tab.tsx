"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type CSSProperties,
  type ReactNode,
} from "react";
import { useMutation, useQuery } from "@apollo/client/react";
import {
  BracesIcon,
  FileTextIcon,
  GalleryVerticalEndIcon,
  PaperclipIcon,
  PanelLeftIcon,
  PencilIcon,
  PlusIcon,
  SaveIcon,
  Settings2Icon,
  TriangleAlertIcon,
} from "lucide-react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import {
  AppPromptsDocument,
  CreateAppPromptDocument,
  DeleteLlmAttachmentDocument,
  LlmAttachmentsDocument,
  PromptPlaceholdersDocument,
  PromptPreviewVariablesDocument,
  SetActiveAppPromptDocument,
  SetLlmAttachmentEnabledDocument,
  SetLlmAttachmentLanguageDocument,
  SetLlmModelSettingsDocument,
} from "@comexposium_vas/graphql";
import { useAppLocale } from "@/providers/locale-context";
import { activeSessionId } from "@/lib/edition-defaults";
import {
  AdminPromptAttachmentsPanel,
  type PendingUpload,
} from "@/components/admin/admin-prompt-attachments-panel";
import { AdminLlmSettingsPanel } from "@/components/admin/admin-llm-settings-panel";
import {
  draftFromValue,
  draftToVariables,
  isDraftDirty,
  type LlmSettingsDraft,
  type LlmSettingsValue,
} from "@/components/admin/admin-llm-settings";
import { PromptCodeView } from "@/components/admin/prompt-code-view";
import { PromptCopyButton } from "@/components/admin/prompt-copy-button";
import {
  PromptSimulateButton,
  type SimulatedExhibitor,
} from "@/components/admin/prompt-simulate-button";
import { PromptVersionsDialog } from "@/components/admin/prompt-versions-dialog";
import { Button } from "@/components/ui/button";
import {
  DataTable,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/data-table";
import { Separator } from "@/components/ui/separator";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  buildVersionName,
  findActiveVersionForSlot,
  formatVersionShortDate,
  getActiveIdForSlot,
  getPromptVersionDate,
  PROMPT_SLOTS,
  type PromptSlot,
} from "@/lib/prompt-slot-convention";
import {
  appLocaleToAttachmentLanguage,
  attachmentIconKind,
  uploadLlmAttachment,
  type AttachmentLanguage,
} from "@/lib/llm-attachments-api";
import { hasAdminRights, useCurrentScope } from "@/lib/use-current-scope";
import { cn } from "@/lib/utils";

type Selection =
  | { kind: "SLOT"; slot: PromptSlot }
  | { kind: "PLACEHOLDERS" }
  | { kind: "ATTACHMENTS" }
  | { kind: "LLM_SETTINGS" };

const PLACEHOLDER_CATEGORY_ORDER = [
  "salon",
  "exposant",
  "algo",
  "sales",
  "briefs",
  "catalogue",
  "sortie",
] as const;

const TAB_NAV_WIDTH = "18rem";

function NavItemButton({
  active,
  onClick,
  className,
  children,
}: {
  active: boolean;
  onClick: () => void;
  className?: string;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      data-active={active || undefined}
      className={cn(
        "flex w-full cursor-pointer items-center gap-2 overflow-hidden rounded-md px-2 py-2 text-left text-sm transition-colors",
        "hover:bg-muted hover:text-foreground",
        "data-active:bg-muted data-active:font-medium",
        className,
      )}
    >
      {children}
    </button>
  );
}

function SlotNavRow({
  slot,
  active,
  onSelect,
  onOpenVersions,
  label,
  versionsTooltip,
}: {
  slot: PromptSlot;
  active: boolean;
  onSelect: () => void;
  onOpenVersions: (slot: PromptSlot) => void;
  label: string;
  versionsTooltip: string;
}) {
  return (
    <li className="flex items-stretch gap-0.5">
      <NavItemButton active={active} onClick={onSelect} className="min-w-0 flex-1">
        <FileTextIcon className="size-4 shrink-0" aria-hidden />
        <span className="min-w-0 truncate">{label}</span>
      </NavItemButton>
      <Tooltip>
        <TooltipTrigger
          type="button"
          className="inline-flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          aria-label={versionsTooltip}
          onClick={(event) => {
            event.stopPropagation();
            onOpenVersions(slot);
          }}
        >
          <GalleryVerticalEndIcon className="size-4" aria-hidden />
        </TooltipTrigger>
        <TooltipContent side="right">{versionsTooltip}</TooltipContent>
      </Tooltip>
    </li>
  );
}

export function AdminPromptsTab() {
  const { t, i18n } = useTranslation("admin");
  const { locale: appLocale } = useAppLocale();
  const locale = i18n.language.startsWith("en") ? "en-GB" : "fr-FR";
  const defaultAttachmentLanguage = appLocaleToAttachmentLanguage(appLocale);

  const scopeResult = useCurrentScope();
  const role =
    scopeResult.state === "ready" ? scopeResult.scope.role : null;
  const canEditPrompts = role === "ADMIN" || role === "MANAGER";
  const isAdmin = hasAdminRights(scopeResult);

  const sessionId = activeSessionId();

  const {
    data: promptsData,
    loading: promptsLoading,
    error: promptsError,
    refetch: refetchPrompts,
  } = useQuery(AppPromptsDocument, {
    variables: { sessionId },
  });

  const { data: placeholdersData, loading: placeholdersLoading } = useQuery(
    PromptPlaceholdersDocument,
  );

  const {
    data: attachmentsData,
    loading: attachmentsLoading,
    refetch: refetchAttachments,
  } = useQuery(LlmAttachmentsDocument, {
    variables: { sessionId },
  });

  const [createPrompt] = useMutation(CreateAppPromptDocument);
  const [setActivePrompt] = useMutation(SetActiveAppPromptDocument);
  const [setLlmModelSettings] = useMutation(SetLlmModelSettingsDocument);
  const [setAttachmentEnabled] = useMutation(SetLlmAttachmentEnabledDocument);
  const [setAttachmentLanguage] = useMutation(SetLlmAttachmentLanguageDocument);
  const [deleteAttachment] = useMutation(DeleteLlmAttachmentDocument);

  const prompts = useMemo(
    () => promptsData?.appPrompts ?? [],
    [promptsData?.appPrompts],
  );
  const settings = promptsData?.appSettings;
  const llmSettingsValue: LlmSettingsValue | null = useMemo(
    () =>
      settings
        ? {
            modelTier: settings.modelTier,
            modelTemperature: settings.modelTemperature ?? null,
            searchTemperature: settings.searchTemperature,
          }
        : null,
    [settings],
  );
  const placeholders = useMemo(
    () => placeholdersData?.promptPlaceholders ?? [],
    [placeholdersData?.promptPlaceholders],
  );
  const attachments = attachmentsData?.llmAttachments ?? [];

  const [navOpen, setNavOpen] = useState(true);
  const [llmDraft, setLlmDraft] = useState<LlmSettingsDraft | null>(null);
  const [llmSaving, setLlmSaving] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [pendingUploads, setPendingUploads] = useState<PendingUpload[]>([]);
  const [attachmentUpdatingId, setAttachmentUpdatingId] = useState<
    string | null
  >(null);
  const [selected, setSelected] = useState<Selection | null>(null);
  const [editing, setEditing] = useState(false);
  const [editContent, setEditContent] = useState("");
  const [versionsModalSlot, setVersionsModalSlot] = useState<PromptSlot | null>(
    null,
  );
  const [mutationBusy, setMutationBusy] = useState(false);
  const [simExhibitor, setSimExhibitor] = useState<SimulatedExhibitor | null>(
    null,
  );

  const { data: previewData, error: previewError } = useQuery(
    PromptPreviewVariablesDocument,
    {
      variables: { exhibitorId: simExhibitor?.id ?? "" },
      skip: !simExhibitor,
    },
  );

  const simulation = useMemo(() => {
    if (!simExhibitor || !previewData?.promptPreviewVariables) {
      return undefined;
    }
    return new Map(
      previewData.promptPreviewVariables.map((row) => [
        row.key,
        { value: row.value, resolved: row.resolved },
      ]),
    );
  }, [simExhibitor, previewData]);

  const simulationReady = simulation !== undefined;
  const previewBusy =
    !!simExhibitor && !simulationReady && !previewError;

  useEffect(() => {
    if (selected !== null || !settings) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- one-shot default selection once settings load
    setSelected({ kind: "SLOT", slot: "SYSTEM" });
  }, [selected, settings]);

  const selectedSlot =
    selected?.kind === "SLOT" ? selected.slot : null;

  const activeVersion = useMemo(() => {
    if (!selectedSlot || !settings) return undefined;
    return findActiveVersionForSlot(prompts, settings, selectedSlot);
  }, [prompts, settings, selectedSlot]);

  useEffect(() => {
    if (!activeVersion) return;
    if (!editing) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- loads editor content from active version when not editing
      setEditContent(activeVersion.content);
    }
  }, [activeVersion?.id, activeVersion?.content, activeVersion, editing]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- resets preview exhibitor when slot/version/editing changes
    setSimExhibitor(null);
  }, [selectedSlot, activeVersion?.id, editing]);

  const sortedPlaceholders = useMemo(() => {
    const order = new Map(
      PLACEHOLDER_CATEGORY_ORDER.map((c, i) => [c, i]),
    );
    return [...placeholders].sort((a, b) => {
      const ai =
        order.get(
          a.category as (typeof PLACEHOLDER_CATEGORY_ORDER)[number],
        ) ?? 99;
      const bi =
        order.get(
          b.category as (typeof PLACEHOLDER_CATEGORY_ORDER)[number],
        ) ?? 99;
      if (ai !== bi) return ai - bi;
      return a.key.localeCompare(b.key);
    });
  }, [placeholders]);

  const panelTitle =
    selected?.kind === "PLACEHOLDERS"
      ? t("prompts.sidebarPlaceholdersItem")
      : selected?.kind === "ATTACHMENTS"
        ? t("prompts.sidebarAttachmentsItem")
        : selected?.kind === "LLM_SETTINGS"
          ? t("prompts.llmSettings.title")
          : selectedSlot
            ? t(`prompts.types.${selectedSlot}`)
            : "";

  const handleSetActive = useCallback(
    async (slot: PromptSlot, versionId: string) => {
      setMutationBusy(true);
      try {
        await setActivePrompt({
          variables: { sessionId, type: slot, id: versionId },
        });
        await refetchPrompts();
        toast.success(t("prompts.toasts.activeUpdated"));
      } catch (err) {
        toast.error(
          err instanceof Error
            ? err.message
            : t("prompts.toasts.genericError"),
        );
      } finally {
        setMutationBusy(false);
      }
    },
    [setActivePrompt, refetchPrompts, t, sessionId],
  );

  const handleOpenLlmSettings = useCallback(() => {
    setSelected({ kind: "LLM_SETTINGS" });
    setEditing(false);
    if (llmSettingsValue) setLlmDraft(draftFromValue(llmSettingsValue));
  }, [llmSettingsValue]);

  const handleCancelLlm = useCallback(() => {
    if (llmSettingsValue) setLlmDraft(draftFromValue(llmSettingsValue));
  }, [llmSettingsValue]);

  const handleSaveLlm = useCallback(async () => {
    if (!llmDraft) return;
    setLlmSaving(true);
    try {
      await setLlmModelSettings({
        variables: { ...draftToVariables(llmDraft), sessionId },
      });
      await refetchPrompts();
      toast.success(t("prompts.toasts.llmSettingsSaved"));
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : t("prompts.toasts.genericError"),
      );
    } finally {
      setLlmSaving(false);
    }
  }, [llmDraft, setLlmModelSettings, refetchPrompts, t, sessionId]);

  const handleAttachmentUpload = useCallback(
    async (file: File) => {
      const clientId = crypto.randomUUID();
      const pending: PendingUpload = {
        clientId,
        filename: file.name,
        iconKind: attachmentIconKind(file.name, file.type),
        language: defaultAttachmentLanguage,
        startedAt: Date.now(),
      };
      setPendingUploads((prev) => [pending, ...prev]);

      const isSpreadsheet =
        file.type.includes("spreadsheet") ||
        file.name.toLowerCase().endsWith(".xlsx") ||
        file.name.toLowerCase().endsWith(".xls");
      if (isSpreadsheet) {
        toast.info(t("prompts.attachments.toasts.spreadsheetWarning"));
      }

      try {
        await uploadLlmAttachment(sessionId, file, defaultAttachmentLanguage);
        await refetchAttachments();
        toast.success(t("prompts.attachments.toasts.uploaded"));
      } catch (err) {
        toast.error(
          err instanceof Error
            ? err.message
            : t("prompts.toasts.genericError"),
        );
      } finally {
        setPendingUploads((prev) =>
          prev.filter((row) => row.clientId !== clientId),
        );
      }
    },
    [sessionId, defaultAttachmentLanguage, refetchAttachments, t],
  );

  const handleSetAttachmentLanguage = useCallback(
    async (id: string, language: AttachmentLanguage) => {
      setAttachmentUpdatingId(id);
      try {
        await setAttachmentLanguage({ variables: { sessionId, id, language } });
        await refetchAttachments();
        toast.success(t("prompts.attachments.toasts.languageUpdated"));
      } catch (err) {
        toast.error(
          err instanceof Error
            ? err.message
            : t("prompts.toasts.genericError"),
        );
      } finally {
        setAttachmentUpdatingId(null);
      }
    },
    [sessionId, setAttachmentLanguage, refetchAttachments, t],
  );

  const handleFileInputChange = useCallback(
    (event: ChangeEvent<HTMLInputElement>) => {
      const file = event.target.files?.[0];
      event.target.value = "";
      if (!file) return;
      void handleAttachmentUpload(file);
    },
    [handleAttachmentUpload],
  );

  const handleToggleAttachment = useCallback(
    async (id: string, enabled: boolean) => {
      setAttachmentUpdatingId(id);
      try {
        await setAttachmentEnabled({ variables: { sessionId, id, enabled } });
        await refetchAttachments();
        toast.success(t("prompts.attachments.toasts.enabledUpdated"));
      } catch (err) {
        toast.error(
          err instanceof Error
            ? err.message
            : t("prompts.toasts.genericError"),
        );
      } finally {
        setAttachmentUpdatingId(null);
      }
    },
    [sessionId, setAttachmentEnabled, refetchAttachments, t],
  );

  const handleDeleteAttachment = useCallback(
    async (id: string) => {
      setAttachmentUpdatingId(id);
      try {
        await deleteAttachment({ variables: { sessionId, id } });
        await refetchAttachments();
      } catch (err) {
        toast.error(
          err instanceof Error
            ? err.message
            : t("prompts.toasts.genericError"),
        );
        throw err;
      } finally {
        setAttachmentUpdatingId(null);
      }
    },
    [sessionId, deleteAttachment, refetchAttachments, t],
  );

  const handleSaveVersion = useCallback(async () => {
    if (!selectedSlot || !activeVersion) return;
    const trimmed = editContent.trim();
    if (trimmed.length === 0) return;
    if (trimmed === activeVersion.content) return;

    setMutationBusy(true);
    try {
      const name = buildVersionName(selectedSlot, new Date());
      const result = await createPrompt({
        variables: {
          sessionId,
          type: selectedSlot,
          name,
          description: null,
          content: trimmed,
        },
      });
      const newId = result.data?.createAppPrompt?.id;
      if (!newId) {
        throw new Error("Création de version sans identifiant");
      }
      await setActivePrompt({
        variables: { sessionId, type: selectedSlot, id: newId },
      });
      await refetchPrompts();
      setEditing(false);
      toast.success(t("prompts.toasts.versionCreated"));
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : t("prompts.toasts.genericError"),
      );
    } finally {
      setMutationBusy(false);
    }
  }, [
    selectedSlot,
    activeVersion,
    editContent,
    createPrompt,
    setActivePrompt,
    refetchPrompts,
    t,
    sessionId,
  ]);

  const loading = promptsLoading || placeholdersLoading;

  if (loading && !promptsData) {
    return (
      <p className="text-sm text-muted-foreground">{t("prompts.loading")}</p>
    );
  }

  if (promptsError) {
    return (
      <p className="text-destructive text-sm">
        {t("prompts.error", { message: promptsError.message })}
      </p>
    );
  }

  if (!settings) {
    return (
      <p className="text-sm text-muted-foreground">{t("prompts.loading")}</p>
    );
  }

  const canSave =
    canEditPrompts &&
    !mutationBusy &&
    editContent.trim().length > 0 &&
    activeVersion != null &&
    editContent.trim() !== activeVersion.content;

  const llmDirty =
    llmDraft != null &&
    llmSettingsValue != null &&
    isDraftDirty(llmDraft, llmSettingsValue);

  const versionsDialogSlot = versionsModalSlot;
  const versionsDialogActiveId =
    versionsDialogSlot != null
      ? getActiveIdForSlot(settings, versionsDialogSlot)
      : "";

  return (
    <>
      <div className="flex h-full min-h-0 w-full overflow-hidden rounded-md border">
        <aside
          aria-label={t("prompts.sidebarPromptsHeader")}
          className={cn(
            "flex shrink-0 flex-col overflow-hidden border-r border-border bg-muted/30 transition-[width] duration-200 ease-linear",
            navOpen ? "w-[var(--tab-nav-width)]" : "w-0 border-r-0",
          )}
          style={{ "--tab-nav-width": TAB_NAV_WIDTH } as CSSProperties}
        >
          <div
            className={cn(
              "flex h-full w-[var(--tab-nav-width)] flex-col",
              !navOpen && "invisible",
            )}
          >
            <div className="shrink-0 border-b border-border px-4 py-3">
              <p className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">
                {t("prompts.sidebarPromptsHeader")}
              </p>
            </div>
            <nav className="min-h-0 flex-1 overflow-y-auto px-2 py-2">
              <ul className="flex flex-col gap-1">
                {PROMPT_SLOTS.map((slot) => (
                  <SlotNavRow
                    key={slot}
                    slot={slot}
                    active={
                      selected?.kind === "SLOT" && selected.slot === slot
                    }
                    label={t(`prompts.types.${slot}`)}
                    versionsTooltip={t("prompts.manageVersions")}
                    onSelect={() => {
                      setSelected({ kind: "SLOT", slot });
                      setEditing(false);
                    }}
                    onOpenVersions={setVersionsModalSlot}
                  />
                ))}
              </ul>
              <Separator className="my-2" />
              <ul className="flex flex-col gap-1">
                <li>
                  <NavItemButton
                    active={selected?.kind === "PLACEHOLDERS"}
                    onClick={() => {
                      setSelected({ kind: "PLACEHOLDERS" });
                      setEditing(false);
                    }}
                  >
                    <BracesIcon className="size-4 shrink-0" aria-hidden />
                    <span className="min-w-0 truncate">
                      {t("prompts.sidebarPlaceholdersItem")}
                    </span>
                  </NavItemButton>
                </li>
                <li>
                  <NavItemButton
                    active={selected?.kind === "ATTACHMENTS"}
                    onClick={() => {
                      setSelected({ kind: "ATTACHMENTS" });
                      setEditing(false);
                    }}
                  >
                    <PaperclipIcon className="size-4 shrink-0" aria-hidden />
                    <span className="min-w-0 truncate">
                      {t("prompts.sidebarAttachmentsItem")}
                    </span>
                  </NavItemButton>
                </li>
                {isAdmin ? (
                  <li>
                    <NavItemButton
                      active={selected?.kind === "LLM_SETTINGS"}
                      onClick={handleOpenLlmSettings}
                    >
                      <Settings2Icon
                        className="size-4 shrink-0"
                        aria-hidden
                      />
                      <span className="min-w-0 truncate">
                        {t("prompts.llmSettings.sidebarItem")}
                      </span>
                    </NavItemButton>
                  </li>
                ) : null}
              </ul>
            </nav>
          </div>
        </aside>

        <div className="flex min-w-0 flex-1 flex-col bg-background">
          <header className="flex shrink-0 items-center gap-2 border-b px-4 py-3">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="size-8 shrink-0"
              onClick={() => setNavOpen((open) => !open)}
              aria-label={t("prompts.toggleNav")}
              aria-expanded={navOpen}
            >
              <PanelLeftIcon className="size-4" aria-hidden />
            </Button>
            <div className="min-w-0 flex-1">
              <h2 className="truncate font-semibold text-base">{panelTitle}</h2>
              {activeVersion && selectedSlot ? (
                <p className="truncate text-muted-foreground text-xs">
                  {activeVersion.name}
                  {" · "}
                  {formatVersionShortDate(
                    getPromptVersionDate(activeVersion),
                    locale,
                  )}
                </p>
              ) : null}
            </div>
            {selected?.kind === "LLM_SETTINGS" ? (
              isAdmin ? (
                <div className="flex shrink-0 items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={!llmDirty || llmSaving}
                    onClick={handleCancelLlm}
                  >
                    {t("prompts.actions.cancel")}
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    disabled={!llmDirty || llmSaving}
                    onClick={() => void handleSaveLlm()}
                  >
                    <SaveIcon className="size-4" aria-hidden />
                    {t("prompts.actions.save")}
                  </Button>
                </div>
              ) : null
            ) : selected?.kind === "PLACEHOLDERS" ? (
              <div className="flex shrink-0 items-center gap-2">
                <PromptSimulateButton
                  selected={simExhibitor}
                  loading={previewBusy}
                  onSelect={setSimExhibitor}
                  onClear={() => setSimExhibitor(null)}
                />
              </div>
            ) : selected?.kind === "ATTACHMENTS" && canEditPrompts ? (
              <div className="flex shrink-0 items-center gap-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  className="hidden"
                  accept=".pdf,.txt,.md,.markdown,image/*,.doc,.docx"
                  onChange={handleFileInputChange}
                />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={pendingUploads.length > 0 || mutationBusy}
                  onClick={() => fileInputRef.current?.click()}
                >
                  <PlusIcon className="size-4" aria-hidden />
                  {t("prompts.attachments.actions.add")}
                </Button>
              </div>
            ) : activeVersion && selectedSlot ? (
              <div className="flex shrink-0 items-center gap-2">
                {!editing ? (
                  <>
                    <PromptSimulateButton
                      selected={simExhibitor}
                      loading={previewBusy}
                      onSelect={setSimExhibitor}
                      onClear={() => setSimExhibitor(null)}
                    />
                    <PromptCopyButton content={activeVersion.content} />
                    {canEditPrompts ? (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={mutationBusy}
                        onClick={() => {
                          setEditContent(activeVersion.content);
                          setEditing(true);
                        }}
                      >
                        <PencilIcon className="size-4" aria-hidden />
                        {t("prompts.actions.edit")}
                      </Button>
                    ) : null}
                  </>
                ) : canEditPrompts ? (
                  <>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={mutationBusy}
                      onClick={() => {
                        setEditing(false);
                        setEditContent(activeVersion.content);
                      }}
                    >
                      {t("prompts.actions.cancel")}
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      disabled={!canSave}
                      onClick={() => void handleSaveVersion()}
                    >
                      <SaveIcon className="size-4" aria-hidden />
                      {t("prompts.actions.save")}
                    </Button>
                  </>
                ) : null}
              </div>
            ) : null}
          </header>

          <div
            className={cn(
              "min-h-0 flex-1",
              selected?.kind === "PLACEHOLDERS" ||
                selected?.kind === "ATTACHMENTS" ||
                selected?.kind === "LLM_SETTINGS"
                ? "overflow-auto"
                : "flex flex-col overflow-hidden",
            )}
          >
            {selected?.kind === "LLM_SETTINGS" ? (
              isAdmin && llmDraft ? (
                <AdminLlmSettingsPanel
                  draft={llmDraft}
                  disabled={llmSaving}
                  onChange={(patch) =>
                    setLlmDraft((prev) => (prev ? { ...prev, ...patch } : prev))
                  }
                />
              ) : null
            ) : selected?.kind === "ATTACHMENTS" ? (
              <AdminPromptAttachmentsPanel
                sessionId={sessionId}
                attachments={attachments}
                pendingUploads={pendingUploads}
                loading={attachmentsLoading}
                canEdit={canEditPrompts}
                updatingId={attachmentUpdatingId}
                onToggleEnabled={handleToggleAttachment}
                onSetLanguage={handleSetAttachmentLanguage}
                onDelete={handleDeleteAttachment}
              />
            ) : selected?.kind === "PLACEHOLDERS" ? (
              <DataTable className="rounded-none border-0">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>
                        {t("prompts.placeholdersTable.category")}
                      </TableHead>
                      <TableHead>{t("prompts.placeholdersTable.key")}</TableHead>
                      <TableHead>
                        {t("prompts.placeholdersTable.description")}
                      </TableHead>
                      <TableHead>
                        {t("prompts.placeholdersTable.simulatedValue")}
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {sortedPlaceholders.map((row) => {
                      const simEntry = simulation?.get(row.key);
                      return (
                        <TableRow key={row.key}>
                          <TableCell className="whitespace-nowrap align-top">
                            {t(`prompts.categories.${row.category}`, {
                              defaultValue: row.category,
                            })}
                          </TableCell>
                          <TableCell className="align-top">
                            <code
                              className={cn(
                                "rounded bg-primary/10 px-1.5 py-0.5 font-mono text-xs font-semibold text-primary",
                              )}
                            >
                              {`{${row.key}}`}
                            </code>
                          </TableCell>
                          <TableCell className="align-top text-muted-foreground text-sm">
                            {row.description}
                          </TableCell>
                          <TableCell className="max-w-md align-top text-sm">
                            {!simExhibitor ? (
                              <span className="text-muted-foreground">—</span>
                            ) : previewBusy ? (
                              <span className="text-muted-foreground">…</span>
                            ) : simEntry?.resolved ? (
                              <span className="block whitespace-pre-wrap break-words text-emerald-700 dark:text-emerald-400">
                                {simEntry.value}
                              </span>
                            ) : (
                              <span
                                className="inline-flex items-center gap-1 text-muted-foreground"
                                title={t("prompts.simulate.unresolved")}
                              >
                                <TriangleAlertIcon
                                  className="size-3.5 shrink-0 text-orange-600 dark:text-orange-400"
                                  aria-hidden
                                />
                                {t("prompts.simulate.unresolved")}
                              </span>
                            )}
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </DataTable>
            ) : activeVersion && selectedSlot ? (
              editing ? (
                <textarea
                  value={editContent}
                  onChange={(event) => setEditContent(event.target.value)}
                  disabled={mutationBusy}
                  className="min-h-0 flex-1 resize-none border-0 bg-muted/30 p-4 font-mono text-sm leading-relaxed outline-none focus-visible:ring-0 disabled:opacity-50"
                  spellCheck={false}
                />
              ) : (
                <PromptCodeView
                  content={activeVersion.content}
                  className="min-h-0 flex-1"
                  simulation={simulation}
                  unresolvedTitle={t("prompts.simulate.unresolved")}
                />
              )
            ) : selectedSlot ? (
              <p className="p-4 text-muted-foreground text-sm">
                {t("prompts.versions.empty")}
              </p>
            ) : null}
          </div>
        </div>
      </div>

      {versionsDialogSlot ? (
        <PromptVersionsDialog
          open={versionsModalSlot !== null}
          onOpenChange={(open) => {
            if (!open) setVersionsModalSlot(null);
          }}
          slot={versionsDialogSlot}
          prompts={prompts}
          activeId={versionsDialogActiveId}
          busy={mutationBusy}
          onSetActive={handleSetActive}
        />
      ) : null}
    </>
  );
}
