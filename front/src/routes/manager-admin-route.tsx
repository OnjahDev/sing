"use client";

import { Navigate } from "react-router-dom";
import { useCurrentScope } from "@/lib/use-current-scope";

export function ManagerAdminRoute({ children }: { children: React.ReactNode }) {
  const result = useCurrentScope();

  if (result.state === "loading") {
    return (
      <div className="text-muted-foreground flex min-h-svh items-center justify-center p-8 text-sm">
        Chargement…
      </div>
    );
  }

  if (result.state !== "ready") {
    return <Navigate to="/" replace />;
  }

  if (result.scope.role !== "ADMIN" && result.scope.role !== "MANAGER") {
    return <Navigate to="/" replace />;
  }

  return <>{children}</>;
}
