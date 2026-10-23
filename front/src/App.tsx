import { Navigate, Route, Routes } from "react-router-dom";
import { AccessDenied } from "@/components/access-denied";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AdminPage } from "@/pages/admin-page";
import { AppLayout } from "@/pages/app-layout";
import { CockpitPage } from "@/pages/cockpit-page";
import { LoginPage } from "@/pages/login-page";
import { ManageSessionsPage } from "@/pages/manage-sessions-page";
import { ExhibitorDetailPage } from "@/pages/exhibitor-detail-page";
import { ExhibitorsCatalogPage } from "@/pages/exhibitors-catalog-page";
import { SalespeopleCatalogPage } from "@/pages/salespeople-catalog-page";
import { SalespersonDetailPage } from "@/pages/salesperson-detail-page";
import { SalesHomePage } from "@/pages/sales-home-page";
import { VasCatalogPage } from "@/pages/vas-catalog-page";
import { VasProductDetailPage } from "@/pages/vas-product-detail-page";
import { PostLoginRedirectHandler } from "@/components/post-login-redirect-handler";
import { ProtectedRoute } from "@/routes/protected-route";
import { ManagerAdminRoute } from "@/routes/manager-admin-route";
import { useCurrentScope } from "@/lib/use-current-scope";

function AppRoutes() {
  const result = useCurrentScope();

  if (result.state === "loading") {
    return (
      <div className="text-muted-foreground flex min-h-svh items-center justify-center p-8 text-sm">
        Chargement de la session…
      </div>
    );
  }

  // Authentifié (session Better Auth) mais hors whitelist : aucun rôle applicatif.
  if (result.state === "denied") {
    return <AccessDenied />;
  }

  const isSales = result.state === "ready" && result.scope.role === "SALES";

  if (isSales) {
    return (
      <Routes>
        <Route path="/" element={<AppLayout />}>
          <Route index element={<Navigate to="/exhibitors" replace />} />
          <Route path="cockpit" element={<Navigate to="/exhibitors" replace />} />
          <Route path="exhibitors" element={<SalesHomePage />} />
          <Route
            path="exhibitors/:exhibitorId"
            element={<ExhibitorDetailPage />}
          />
          <Route
            path="exhibitors/:exhibitorId/plans/:planId"
            element={<ExhibitorDetailPage />}
          />
          <Route path="vas" element={<VasCatalogPage />} />
          {/* Même lien que VasProductCard (`/vas/:id`) depuis la fiche exposant */}
          <Route path="vas/:productId" element={<VasProductDetailPage />} />
        </Route>
        <Route path="*" element={<Navigate to="/exhibitors" replace />} />
      </Routes>
    );
  }

  return (
    <Routes>
      <Route
        path="/manage-sessions"
        element={
          <ManagerAdminRoute>
            <ManageSessionsPage />
          </ManagerAdminRoute>
        }
      />
      <Route path="/" element={<AppLayout />}>
        <Route index element={<CockpitPage />} />
        <Route path="cockpit" element={<Navigate to="/" replace />} />
        <Route path="admin" element={<AdminPage />} />
        <Route path="vas" element={<VasCatalogPage />} />
        <Route path="vas/:productId" element={<VasProductDetailPage />} />
        <Route path="exhibitors" element={<ExhibitorsCatalogPage />} />
        <Route
          path="exhibitors/:exhibitorId"
          element={<ExhibitorDetailPage />}
        />
        <Route
          path="exhibitors/:exhibitorId/plans/:planId"
          element={<ExhibitorDetailPage />}
        />
        <Route
          path="sales-representatives"
          element={<SalespeopleCatalogPage />}
        />
        <Route
          path="sales-representatives/:salespersonId"
          element={<SalespersonDetailPage />}
        />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export default function App() {
  return (
    <TooltipProvider>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route
          path="/*"
          element={
            <ProtectedRoute>
              <PostLoginRedirectHandler />
              <AppRoutes />
            </ProtectedRoute>
          }
        />
      </Routes>
    </TooltipProvider>
  );
}
