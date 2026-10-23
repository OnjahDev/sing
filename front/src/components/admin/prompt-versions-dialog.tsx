"use client";

import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { DiffViewer } from "@/components/assistant-ui/diff-viewer";
import { PromptCodeView } from "@/components/admin/prompt-code-view";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  formatVersionLabel,
  getPromptVersionDate,
  listVersionsForSlot,
  type AppPromptNode,
  type PromptSlot,
} from "@/lib/prompt-slot-convention";
import { cn } from "@/lib/utils";

type PromptVersionsDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  slot: PromptSlot;
  prompts: AppPromptNode[];
  activeId: string;
  busy: boolean;
  onSetActive: (slot: PromptSlot, versionId: string) => void | Promise<void>;
};

function VersionListItem({
  active,
  isActiveVersion,
  label,
  name,
  activeBadgeLabel,
  onClick,
}: {
  active: boolean;
  isActiveVersion: boolean;
  label: string;
  name: string;
  activeBadgeLabel: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      data-active={active || undefined}
      className={cn(
        "flex w-full cursor-pointer flex-col gap-0.5 rounded-md px-2 py-2 text-left text-sm transition-colors",
        "hover:bg-muted hover:text-foreground",
        "data-active:bg-muted data-active:font-medium",
      )}
    >
      <span className="flex items-center gap-2">
        <span className="min-w-0 flex-1 truncate">{label}</span>
        {isActiveVersion ? (
          <Badge variant="default" className="shrink-0 px-1.5 py-0 text-[10px]">
            {activeBadgeLabel}
          </Badge>
        ) : null}
      </span>
      <span className="truncate text-muted-foreground text-xs">{name}</span>
    </button>
  );
}

export function PromptVersionsDialog({
  open,
  onOpenChange,
  slot,
  prompts,
  activeId,
  busy,
  onSetActive,
}: PromptVersionsDialogProps) {
  const { t, i18n } = useTranslation("admin");
  const locale = i18n.language.startsWith("en") ? "en-GB" : "fr-FR";

  const versions = useMemo(
    () => listVersionsForSlot(prompts, slot),
    [prompts, slot],
  );

  const [selectedId, setSelectedId] = useState(activeId);
  const [showDiff, setShowDiff] = useState(false);

  const isSelectedActive = selectedId === activeId;

  const selectVersion = (versionId: string) => {
    setSelectedId(versionId);
    setShowDiff(versionId !== activeId);
  };

  useEffect(() => {
    if (open) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- resets selection when dialog opens
      setSelectedId(activeId);
      setShowDiff(false);
    }
  }, [open, activeId]);

  useEffect(() => {
    if (isSelectedActive) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- hides diff when selected version is the active one
      setShowDiff(false);
    }
  }, [isSelectedActive]);

  const activeVersion = useMemo(
    () => versions.find((version) => version.id === activeId),
    [versions, activeId],
  );

  const selectedVersion = useMemo(
    () => versions.find((version) => version.id === selectedId),
    [versions, selectedId],
  );
  const slotLabel = t(`prompts.types.${slot}`);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="flex h-[80vh] max-h-[80vh] w-[calc(100%-2rem)] max-w-5xl flex-col gap-0 overflow-hidden p-0"
        aria-describedby={undefined}
      >
        <DialogTitle className="sr-only">
          {t("prompts.versions.title", { slot: slotLabel })}
        </DialogTitle>

        <div className="flex min-h-0 flex-1 overflow-hidden">
          <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
            <header className="flex shrink-0 flex-wrap items-center gap-2 border-b px-4 py-3">
              <h2 className="min-w-0 flex-1 truncate font-semibold text-base">
                {selectedVersion
                  ? formatVersionLabel(
                      getPromptVersionDate(selectedVersion),
                      locale,
                    )
                  : slotLabel}
              </h2>
              <Button
                type="button"
                size="sm"
                disabled={busy || isSelectedActive || !selectedVersion}
                onClick={() => {
                  if (!selectedVersion) return;
                  void onSetActive(slot, selectedVersion.id);
                }}
              >
                {t("prompts.versions.setActive")}
              </Button>
              <label
                htmlFor="prompt-version-show-diff"
                className={cn(
                  "flex shrink-0 cursor-pointer items-center gap-2 text-sm font-medium",
                  (isSelectedActive || !selectedVersion || !activeVersion) &&
                    "cursor-not-allowed opacity-50",
                )}
              >
                <Checkbox
                  id="prompt-version-show-diff"
                  checked={showDiff}
                  disabled={
                    isSelectedActive || !selectedVersion || !activeVersion
                  }
                  onCheckedChange={setShowDiff}
                />
                <span className="select-none">
                  {t("prompts.versions.showDiff")}
                </span>
              </label>
            </header>

            <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
              {!selectedVersion ? (
                <p className="p-4 text-muted-foreground text-sm">
                  {t("prompts.versions.empty")}
                </p>
              ) : showDiff && activeVersion && !isSelectedActive ? (
                <DiffViewer
                  viewMode="unified"
                  showLineNumbers
                  showStats
                  showIcon={false}
                  oldFile={{
                    content: selectedVersion.content,
                    name: selectedVersion.name,
                  }}
                  newFile={{
                    content: activeVersion.content,
                    name: activeVersion.name,
                  }}
                  className="h-full min-h-0 overflow-auto rounded-none border-0"
                />
              ) : (
                <PromptCodeView
                  content={selectedVersion.content}
                  className="min-h-0 flex-1 rounded-none border-0"
                />
              )}
            </div>
          </div>

          <aside className="flex w-72 shrink-0 flex-col border-l bg-muted/20">
            <div className="shrink-0 border-b px-4 py-3">
              <p className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">
                {t("prompts.versions.heading")}
              </p>
            </div>
            <nav className="min-h-0 flex-1 overflow-y-auto px-2 py-2">
              {versions.length === 0 ? (
                <p className="px-2 py-2 text-muted-foreground text-sm">
                  {t("prompts.versions.empty")}
                </p>
              ) : (
                <ul className="flex flex-col gap-1">
                  {versions.map((version) => (
                    <li key={version.id}>
                      <VersionListItem
                        active={version.id === selectedId}
                        isActiveVersion={version.id === activeId}
                        label={formatVersionLabel(
                          getPromptVersionDate(version),
                          locale,
                        )}
                        name={version.name}
                        activeBadgeLabel={t("prompts.versions.activeBadge")}
                        onClick={() => selectVersion(version.id)}
                      />
                    </li>
                  ))}
                </ul>
              )}
            </nav>
          </aside>
        </div>
      </DialogContent>
    </Dialog>
  );
}
