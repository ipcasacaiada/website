import { createFileRoute, Outlet, useNavigate, useRouterState } from "@tanstack/react-router";
import { useEffect } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { BulletinDashboardLink } from "@/features/bulletins/pages";
import { DevotionalDashboardLink } from "@/features/devotionals/editor-page";
import {
  DashboardHeader,
  DashboardTopArea,
  RoleBlocks,
  MyRequests,
  QuickAccess,
} from "@/components/dashboard/DashboardBlocks";

export const Route = createFileRoute("/dashboard")({
  component: DashboardPage,
});

function DashboardPage() {
  const { user, loading, isAuthenticated } = useAuth();
  const navigate = useNavigate();
  const pathname = useRouterState({ select: (state) => state.location.pathname });

  useEffect(() => {
    // Se não estiver carregando e não estiver autenticado, redireciona para login
    if (!loading && !isAuthenticated) {
      void navigate({ to: "/login" });
    }
  }, [loading, isAuthenticated, navigate]);

  if (loading) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-background p-4">
        <div className="text-center">
          <p className="font-serif text-muted-foreground animate-pulse">Carregando seu portal...</p>
          <p className="mt-2 text-xs text-muted-foreground/60">Verificando permissões e acessos</p>

          <button
            onClick={() => window.location.reload()}
            className="mt-8 text-xs font-bold uppercase tracking-widest text-accent hover:underline"
          >
            Recarregar página
          </button>
        </div>
      </div>
    );
  }

  if (!user) return null;

  if (pathname !== "/dashboard" && pathname !== "/dashboard/") {
    return <Outlet />;
  }

  return (
    <div className="min-h-screen bg-background">
      <SiteHeader />

      <main className="mx-auto max-w-7xl px-4 py-12 md:px-8">
        <DashboardHeader />

        <BulletinDashboardLink />

        <DevotionalDashboardLink />

        <DashboardTopArea />

        <RoleBlocks />

        <MyRequests />

        <QuickAccess />
      </main>

      <SiteFooter />
    </div>
  );
}
