import { useEffect, useMemo } from "react";
import { useSearchParams } from "react-router-dom";
import { useTheme } from "next-themes";
import { ComexposiumLogo } from "@/components/comexposium-logo";
import { LoginForm } from "@/components/login-form";
import { DotPattern } from "@/components/ui/dot-pattern";
import { COMEXPOSIUM_LOGO_BLUE_DARK_UI } from "@/lib/comexposium-logo-colors";
import { storePostLoginRedirect } from "@/lib/post-login-redirect";
import {
  VAS_PRODUCT_NAME,
  VAS_PRODUCT_NAME_ATTR,
} from "@/lib/vas-product-brand";

export function LoginPage() {
  const [searchParams] = useSearchParams();
  const { resolvedTheme } = useTheme();
  const isDark = useMemo(() => {
    if (resolvedTheme === "dark") return true;
    if (resolvedTheme === "light") return false;
    if (typeof document !== "undefined") {
      return document.documentElement.classList.contains("dark");
    }
    return false;
  }, [resolvedTheme]);

  useEffect(() => {
    const returnTo = searchParams.get("returnTo");
    if (returnTo) {
      storePostLoginRedirect(returnTo);
    }
  }, [searchParams]);

  return (
    <DotPattern
      gap={26}
      waveSpeed={0.35}
      proximity={100}
      glowColor={COMEXPOSIUM_LOGO_BLUE_DARK_UI}
    >
      <div className="text-foreground flex min-h-svh flex-col items-center justify-center gap-6 p-6 md:p-10">
        <div className="flex w-full max-w-sm flex-col gap-8">
          <header className="flex flex-col items-center gap-2 text-center">
            <ComexposiumLogo
              forDarkBackground={isDark}
              className="h-12 w-auto max-w-[min(100%,280px)] object-contain md:h-14"
            />
            <p
              {...VAS_PRODUCT_NAME_ATTR}
              className="text-foreground/65 text-sm"
            >
              {VAS_PRODUCT_NAME}
            </p>
          </header>
          <LoginForm />
        </div>
      </div>
    </DotPattern>
  );
}
