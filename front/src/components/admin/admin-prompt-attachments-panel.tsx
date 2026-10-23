"use client";

import { useCallback, useEffect, useState } from "react";
import {
  FileTextIcon,
  FileTypeIcon,
  Loader2Icon,
  MoreHorizontalIcon,
  ScrollTextIcon,
  Trash2Icon,
} from "lucide-react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  DataTable,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/data-table";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { AttachmentLanguagePicker } from "@/components/admin/attachment-language-picker";
import type { AttachmentLanguage } from "@/lib/llm-attachments-api";
import { PromptCopyButton } from "@/components/admin/prompt-copy-button";
import {
  attachmentIconKind,
  fetchLlmAttachmentOcr,
  type AttachmentIconKind,
  type LlmAttachmentRow,
} from "@/lib/llm-attachments-api";
import { cn } from "@/lib/utils";

export type PendingUpload = {
  clientId: string;
  filename: string;
  iconKind: AttachmentIconKind;
  language: AttachmentLanguage;
  startedAt: number;
};

function formatElapsedMs(startedAt: number, now: number): string {
  const sec = Math.floor((now - startedAt) / 1000);
  const minutes = Math.floor(sec / 60);
  const seconds = sec % 60;
  if (minutes > 0) {
    return `${minutes}:${String(seconds).padStart(2, "0")}`;
  }
  return `${seconds}s`;
}

function AttachmentTypeIcon({ kind }: { kind: AttachmentIconKind }) {
  if (kind === "pdf") {
    return (
      <FileTextIcon
        className="size-5 shrink-0 text-red-600 dark:text-red-400"
        aria-hidden
      />
    );
  }
  return (
    <FileTypeIcon
      className="size-5 shrink-0 text-muted-foreground"
      aria-hidden
    />
  );
}

type AdminPromptAttachmentsPanelProps = {
  sessionId: string;
  attachments: LlmAttachmentRow[];
  pendingUploads: PendingUpload[];
  loading: boolean;
  canEdit: boolean;
  updatingId: string | null;
  onToggleEnabled: (id: string, enabled: boolean) => Promise<void>;
  onSetLanguage: (id: string, language: AttachmentLanguage) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
};

export function AdminPromptAttachmentsPanel({
  sessionId,
  attachments,
  pendingUploads,
  loading,
  canEdit,
  updatingId,
  onToggleEnabled,
  onSetLanguage,
  onDelete,
}: AdminPromptAttachmentsPanelProps) {
  const { t } = useTranslation("admin");
  const [now, setNow] = useState(() => Date.now());
  const [ocrLoadingId, setOcrLoadingId] = useState<string | null>(null);
  const [ocrDialog, setOcrDialog] = useState<{
    filename: string;
    content: string;
  } | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<LlmAttachmentRow | null>(
    null,
  );
  const [deleteBusy, setDeleteBusy] = useState(false);

  useEffect(() => {
    if (pendingUploads.length === 0) return;
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [pendingUploads.length]);

  const handleViewText = useCallback(
    async (row: LlmAttachmentRow) => {
      setOcrLoadingId(row.id);
      if (!row.hasOcrCache) {
        toast.info(t("prompts.attachments.ocr.loading"));
      }
      try {
        const markdown = await fetchLlmAttachmentOcr(sessionId, row.id);
        setOcrDialog({ filename: row.filename, content: markdown });
      } catch (err) {
        toast.error(
          err instanceof Error
            ? err.message
            : t("prompts.toasts.genericError"),
        );
      } finally {
        setOcrLoadingId(null);
      }
    },
    [sessionId, t],
  );

  const handleConfirmDelete = useCallback(async () => {
    if (!deleteTarget) return;
    setDeleteBusy(true);
    try {
      await onDelete(deleteTarget.id);
      setDeleteTarget(null);
      toast.success(t("prompts.attachments.toasts.deleted"));
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : t("prompts.toasts.genericError"),
      );
    } finally {
      setDeleteBusy(false);
    }
  }, [deleteTarget, onDelete, t]);

  if (loading && attachments.length === 0 && pendingUploads.length === 0) {
    return (
      <p className="p-4 text-muted-foreground text-sm">
        {t("prompts.attachments.loading")}
      </p>
    );
  }

  const isEmpty = attachments.length === 0 && pendingUploads.length === 0;

  return (
    <>
      <DataTable className="rounded-none border-0">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-12" />
              <TableHead>{t("prompts.attachments.table.name")}</TableHead>
              <TableHead className="w-20 text-center">
                {t("prompts.attachments.table.language")}
              </TableHead>
              <TableHead className="w-28 text-center">
                {t("prompts.attachments.table.attachedToLlm")}
              </TableHead>
              <TableHead className="w-12" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {pendingUploads.map((pending) => (
              <TableRow key={pending.clientId} className="opacity-80">
                <TableCell>
                  <AttachmentTypeIcon kind={pending.iconKind} />
                </TableCell>
                <TableCell>
                  <div className="flex min-w-0 items-center gap-2">
                    <span className="truncate font-medium">
                      {pending.filename}
                    </span>
                    <span className="flex shrink-0 items-center gap-1 text-muted-foreground text-xs tabular-nums">
                      <Loader2Icon
                        className="size-3.5 animate-spin"
                        aria-hidden
                      />
                      {formatElapsedMs(pending.startedAt, now)}
                    </span>
                  </div>
                </TableCell>
                <TableCell className="text-center">
                  <AttachmentLanguagePicker
                    value={pending.language}
                    disabled
                    onChange={() => {}}
                  />
                </TableCell>
                <TableCell />
                <TableCell />
              </TableRow>
            ))}
            {attachments.map((row) => {
              const iconKind = attachmentIconKind(row.filename, row.mimetype);
              const rowBusy =
                updatingId === row.id || ocrLoadingId === row.id;
              return (
                <TableRow key={row.id}>
                  <TableCell>
                    <AttachmentTypeIcon kind={iconKind} />
                  </TableCell>
                  <TableCell>
                    <span className="truncate font-medium">{row.filename}</span>
                  </TableCell>
                  <TableCell className="text-center">
                    <AttachmentLanguagePicker
                      value={row.language}
                      disabled={!canEdit || rowBusy}
                      onChange={(language) => {
                        void onSetLanguage(row.id, language);
                      }}
                    />
                  </TableCell>
                  <TableCell className="text-center">
                    <Checkbox
                      checked={row.enabled}
                      disabled={!canEdit || rowBusy}
                      aria-label={t(
                        "prompts.attachments.table.attachedToLlmAria",
                        { name: row.filename },
                      )}
                      onCheckedChange={(checked) => {
                        void onToggleEnabled(row.id, checked === true);
                      }}
                      className="mx-auto"
                    />
                  </TableCell>
                  <TableCell className="text-right">
                    <DropdownMenu>
                      <DropdownMenuTrigger
                        render={
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="size-8"
                            disabled={rowBusy || pendingUploads.length > 0}
                            aria-label={t(
                              "prompts.attachments.actions.menuAria",
                              { name: row.filename },
                            )}
                          >
                            {ocrLoadingId === row.id ? (
                              <Loader2Icon
                                className="size-4 animate-spin"
                                aria-hidden
                              />
                            ) : (
                              <MoreHorizontalIcon
                                className="size-4"
                                aria-hidden
                              />
                            )}
                          </Button>
                        }
                      />
                      <DropdownMenuContent
                        align="end"
                        className="min-w-52 w-auto"
                      >
                        <DropdownMenuItem
                          className="whitespace-nowrap"
                          onClick={() => void handleViewText(row)}
                        >
                          <ScrollTextIcon aria-hidden />
                          {t("prompts.attachments.actions.viewText")}
                        </DropdownMenuItem>
                        {canEdit ? (
                          <DropdownMenuItem
                            variant="destructive"
                            className="whitespace-nowrap"
                            onClick={() => setDeleteTarget(row)}
                          >
                            <Trash2Icon aria-hidden />
                            {t("prompts.attachments.actions.delete")}
                          </DropdownMenuItem>
                        ) : null}
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </TableCell>
                </TableRow>
              );
            })}
            {isEmpty ? (
              <TableRow>
                <TableCell
                  colSpan={5}
                  className="py-8 text-center text-muted-foreground text-sm"
                >
                  {t("prompts.attachments.empty")}
                </TableCell>
              </TableRow>
            ) : null}
          </TableBody>
        </Table>
      </DataTable>

      <Dialog
        open={ocrDialog !== null}
        onOpenChange={(open) => {
          if (!open) setOcrDialog(null);
        }}
      >
        <DialogContent className="flex max-h-[85vh] max-w-3xl flex-col gap-0 p-0 pb-6 sm:max-w-3xl">
          <DialogHeader className="border-b px-6 py-4 pr-12">
            <DialogTitle>
              {t("prompts.attachments.ocr.dialogTitle", {
                name: ocrDialog?.filename ?? "",
              })}
            </DialogTitle>
          </DialogHeader>
          <div className="relative">
            {ocrDialog ? (
              <div className="absolute top-3 right-3 z-10">
                <PromptCopyButton content={ocrDialog.content} />
              </div>
            ) : null}
            <pre
              className={cn(
                "max-h-[calc(85vh-7rem)] overflow-y-auto bg-muted/30 p-4 pr-14 font-mono text-xs leading-relaxed whitespace-pre-wrap",
              )}
            >
              {ocrDialog?.content}
            </pre>
          </div>
        </DialogContent>
      </Dialog>

      <AlertDialog
        open={deleteTarget !== null}
        onOpenChange={(open) => {
          if (!open && !deleteBusy) setDeleteTarget(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {t("prompts.attachments.deleteConfirm.title")}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {t("prompts.attachments.deleteConfirm.description", {
                name: deleteTarget?.filename ?? "",
              })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleteBusy}>
              {t("prompts.attachments.deleteConfirm.cancel")}
            </AlertDialogCancel>
            <AlertDialogAction
              disabled={deleteBusy}
              onClick={() => void handleConfirmDelete()}
            >
              {t("prompts.attachments.deleteConfirm.confirm")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
