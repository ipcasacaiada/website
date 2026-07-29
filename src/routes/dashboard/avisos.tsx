import { createFileRoute, Outlet, useLocation } from "@tanstack/react-router";
import { DashboardPlaceholder } from "@/components/dashboard/DashboardPlaceholders";

export const Route = createFileRoute("/dashboard/avisos")({
  component: AvisosLayout,
});

function AvisosLayout() {
  const location = useLocation();
  const isExact = location.pathname === "/dashboard/avisos";

  if (isExact) {
    return (
      <DashboardPlaceholder
        title="Avisos Internos"
        description="Central de avisos e comunicações oficiais para membros e liderança."
      />
    );
  }

  return <Outlet />;
}
