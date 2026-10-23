"use client";

import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useMutation } from "@apollo/client/react";
import { toast } from "sonner";
import {
  CopyIcon,
  InfoIcon,
  Loader2Icon,
  MailIcon,
  SendIcon,
  TriangleAlertIcon,
} from "lucide-react";

import { GenerateRelanceEmailDocument } from "@comexposium_vas/graphql";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Input } from "@/components/ui/input";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  exhibitorContactDisplayName,
  type ExhibitorContactFields,
} from "@/lib/exhibitor-contact-display";

type CommercialActionPlanRelanceEmailDrawerProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Brief d'appel généré dont on dérive le mail (mêmes produits que le brief). */
  planId: string;
  /** Contact de la fiche exposant : destinataire + détection d'email manquant. */
  contact: ExhibitorContactFields;
};

function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/**
 * Panneau latéral de relecture du mail de relance : objet + corps générés par
 * l'IA (mutation `generateRelanceEmail`), éditables, puis ouverture dans la
 * messagerie via `mailto:`. Monté à la demande : un brouillon frais est généré
 * à chaque ouverture.
 */
export function CommercialActionPlanRelanceEmailDrawer({
  open,
  onOpenChange,
  planId,
  contact,
}: CommercialActionPlanRelanceEmailDrawerProps) {
  const { t } = useTranslation("exhibitors");
  const [generate, { loading, called }] = useMutation(
    GenerateRelanceEmailDocument,
  );

  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  // Garde : la mutation n'est déclenchée qu'une fois, même si l'effet est
  // ré-exécuté (changement de `t`, double-invocation StrictMode en dev).
  const requestedRef = useRef(false);

  const email = contact.contactEmail?.trim() ?? "";
  const hasEmail = email.length > 0;
  const recipientName = exhibitorContactDisplayName(contact);
  const generating = loading || !called;

  // Génère le brouillon une fois, au montage (le composant est monté à chaque
  // ouverture du panneau). `setState` n'est appelé que dans le `.then`.
  useEffect(() => {
    if (requestedRef.current) {
      return;
    }
    requestedRef.current = true;
    generate({ variables: { planId } })
      .then((result) => {
        const draft = result.data?.generateRelanceEmail;
        if (draft) {
          setSubject(draft.subject);
          setBody(draft.body);
        }
      })
      .catch((error: unknown) => {
        toast.error(
          t("detail.relanceEmail.generateError", {
            message: getErrorMessage(error),
          }),
        );
        onOpenChange(false);
      });
  }, [generate, planId, t, onOpenChange]);

  const canOpenMail = hasEmail && !generating && body.trim().length > 0;

  function handleOpenMail() {
    if (!canOpenMail) {
      return;
    }
    const mailto = `mailto:${email}?subject=${encodeURIComponent(
      subject,
    )}&body=${encodeURIComponent(body)}`;
    window.location.href = mailto;
  }

  async function handleCopy() {
    const full = `${t("detail.relanceEmail.subjectLabel")} : ${subject}\n\n${body}`;
    try {
      await navigator.clipboard.writeText(full);
      toast.success(t("detail.relanceEmail.copied"));
    } catch {
      toast.error(t("detail.relanceEmail.copyError"));
    }
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        className="gap-0 p-0 data-[side=right]:w-[94vw] data-[side=right]:sm:max-w-3xl"
      >
        <SheetHeader className="flex-row items-center gap-2 border-b border-border p-4">
          <MailIcon className="size-5 shrink-0 text-primary" aria-hidden />
          <SheetTitle className="text-base">
            {t("detail.relanceEmail.title")}
          </SheetTitle>
        </SheetHeader>

        <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-4">
          <div className="flex items-start gap-2 rounded-md bg-primary/5 p-3 text-xs text-muted-foreground">
            <InfoIcon className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
            <p>
              <span className="font-medium text-foreground">
                {t("detail.relanceEmail.bannerTitle")}
              </span>{" "}
              {t("detail.relanceEmail.banner")}
            </p>
          </div>

          <div className="flex items-center gap-3 border-b border-border pb-3">
            <span className="w-14 shrink-0 text-xs font-medium text-muted-foreground">
              {t("detail.relanceEmail.recipientLabel")}
            </span>
            {hasEmail ? (
              <span className="min-w-0 truncate text-sm">
                {recipientName ? `${recipientName} ` : ""}
                <span className="text-muted-foreground">&lt;{email}&gt;</span>
              </span>
            ) : (
              <span className="text-sm text-muted-foreground">
                {recipientName || "—"}
              </span>
            )}
          </div>

          {!hasEmail ? (
            <div className="flex items-center gap-2 rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-700 dark:border-amber-400/40 dark:bg-amber-400/10 dark:text-amber-300">
              <TriangleAlertIcon className="size-4 shrink-0" aria-hidden />
              {t("detail.relanceEmail.missingEmailWarning")}
            </div>
          ) : null}

          {generating ? (
            <div className="flex items-center gap-2 py-8 text-sm text-muted-foreground">
              <Loader2Icon className="size-4 animate-spin" aria-hidden />
              {t("detail.relanceEmail.generating")}
            </div>
          ) : (
            <>
              <div className="flex items-center gap-3">
                <label
                  htmlFor="relance-email-subject"
                  className="w-14 shrink-0 text-xs font-medium text-muted-foreground"
                >
                  {t("detail.relanceEmail.subjectLabel")}
                </label>
                <Input
                  id="relance-email-subject"
                  value={subject}
                  onChange={(event) => setSubject(event.target.value)}
                />
              </div>

              <div className="flex min-h-0 flex-1 flex-col gap-1.5">
                <label
                  htmlFor="relance-email-body"
                  className="text-xs font-medium text-muted-foreground"
                >
                  {t("detail.relanceEmail.bodyLabel")}
                </label>
                <textarea
                  id="relance-email-body"
                  value={body}
                  onChange={(event) => setBody(event.target.value)}
                  className="min-h-40 w-full flex-1 resize-none rounded-md border border-input bg-transparent px-2.5 py-2 text-sm leading-relaxed shadow-xs outline-none transition-[color,box-shadow] focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 dark:bg-input/30"
                />
              </div>
            </>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 border-t border-border p-4">
          <Button
            variant="outline"
            onClick={() => void handleCopy()}
            disabled={generating || body.length === 0}
          >
            <CopyIcon aria-hidden />
            {t("detail.relanceEmail.copy")}
          </Button>
          <div className="ms-auto flex items-center gap-2">
            <Button variant="ghost" onClick={() => onOpenChange(false)}>
              {t("detail.relanceEmail.cancel")}
            </Button>
            {hasEmail ? (
              <Button onClick={handleOpenMail} disabled={!canOpenMail}>
                <SendIcon aria-hidden />
                {t("detail.relanceEmail.open")}
              </Button>
            ) : (
              <Tooltip>
                <TooltipTrigger
                  render={<span className="inline-flex" tabIndex={0} />}
                >
                  <Button disabled aria-disabled>
                    <SendIcon aria-hidden />
                    {t("detail.relanceEmail.open")}
                  </Button>
                </TooltipTrigger>
                <TooltipContent side="top">
                  {t("detail.relanceEmail.missingEmailTooltip")}
                </TooltipContent>
              </Tooltip>
            )}
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}
