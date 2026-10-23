import { Navigate, useLocation } from "react-router-dom";
import { authClient } from "@/lib/auth-client";
import { storePostLoginRedirect } from "@/lib/post-login-redirect";

export function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const location = useLocation();
  const { data: session, isPending } = authClient.useSession();

  if (isPending) {
    return (
      <div className="text-muted-foreground flex min-h-svh items-center justify-center p-8 text-sm">
        Chargement de la session…
      </div>
    );
  }

  if (!session) {
    const returnTo = `${location.pathname}${location.search}${location.hash}`;
    storePostLoginRedirect(returnTo);
    return (
      <Navigate
        to={`/login?returnTo=${encodeURIComponent(returnTo)}`}
        replace
      />
    );
  }

  return <>{children}</>;
}
