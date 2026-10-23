"use client";

import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

type CommercialActionPlanRenameDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialName: string;
  saving?: boolean;
  /**
   * Le name final est trim() côté composant. Vide => null (= libellé par défaut).
   * Le parent gère succès / erreur (toast) et fermeture sur succès.
   */
  onSubmit: (name: string | null) => void | Promise<void>;
};

export function CommercialActionPlanRenameDialog({
  open,
  onOpenChange,
  initialName,
  saving = false,
  onSubmit,
}: CommercialActionPlanRenameDialogProps) {
  const { t } = useTranslation("exhibitors");
  const [value, setValue] = useState(initialName);

  useEffect(() => {
    if (open) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- resets draft name when dialog opens
      setValue(initialName);
    }
  }, [open, initialName]);

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmed = value.trim();
    void onSubmit(trimmed.length > 0 ? trimmed : null);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <DialogHeader>
            <DialogTitle>{t("detail.plan.editNameDialogTitle")}</DialogTitle>
            <p className="text-muted-foreground text-sm">
              {t("detail.plan.editNameDialogDescription")}
            </p>
          </DialogHeader>
          <Input
            value={value}
            onChange={(event) => setValue(event.target.value)}
            placeholder={t("detail.plan.editNamePlaceholder")}
            autoFocus
            disabled={saving}
            maxLength={120}
          />
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={saving}
            >
              {t("detail.plan.editNameCancel")}
            </Button>
            <Button type="submit" disabled={saving}>
              {t("detail.plan.editNameSave")}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
