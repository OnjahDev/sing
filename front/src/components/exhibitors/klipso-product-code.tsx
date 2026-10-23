import { cn } from "@/lib/utils";

type KlipsoProductCodeProps = {
  code?: string | null;
  className?: string;
};

/** Code produit Klipso (aligné sur les tableaux performance). */
export function KlipsoProductCode({ code, className }: KlipsoProductCodeProps) {
  const trimmed = code?.trim() ?? "";
  if (!trimmed) {
    return null;
  }

  return (
    <span
      className={cn(
        "truncate font-mono text-muted-foreground text-xs tabular-nums",
        className,
      )}
      title={trimmed}
    >
      {trimmed}
    </span>
  );
}
