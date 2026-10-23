"use client";

import { useMemo } from "react";
import { cn } from "@/lib/utils";
import { getSalespersonAvatarDataUri } from "@/lib/salesperson-avatar-color";

type SalespersonAvatarProps = {
  salespersonId: string;
  email?: string | null;
  size?: "sm" | "md";
  className?: string;
};

const SIZE_CONFIG = {
  sm: { render: 48, display: 32 },
  md: { render: 112, display: 80 },
} as const;

export function SalespersonAvatar({
  salespersonId,
  email,
  size = "sm",
  className,
}: SalespersonAvatarProps) {
  const { render, display } = SIZE_CONFIG[size];
  const avatarSrc = useMemo(
    () => getSalespersonAvatarDataUri(salespersonId, render, email),
    [salespersonId, render, email],
  );

  return (
    <div
      className={cn(
        "flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-muted ring-1 ring-border",
        size === "sm" ? "size-8" : "size-20 p-1",
        className,
      )}
      aria-hidden
    >
      <img
        src={avatarSrc}
        alt=""
        width={display}
        height={display}
        className="size-full rounded-full object-cover"
      />
    </div>
  );
}
