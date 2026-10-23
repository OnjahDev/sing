import { type ComponentProps } from "react";
import { useTheme } from "next-themes";
import { cn } from "@/lib/utils";

const SRC_LIGHT = "/klipso-logo-light.png";
const SRC_DARK = "/klipso-logo-dark.png";

type KlipsoLogoProps = Omit<ComponentProps<"img">, "src" | "alt"> & {
  alt?: string;
};

export function KlipsoLogo({
  className,
  alt = "Klipso",
  ...props
}: KlipsoLogoProps) {
  const { resolvedTheme } = useTheme();
  const src = resolvedTheme === "dark" ? SRC_DARK : SRC_LIGHT;

  return (
    <img
      src={src}
      alt={alt}
      className={cn(className)}
      {...props}
    />
  );
}
