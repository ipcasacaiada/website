import { createFileRoute } from "@tanstack/react-router";
import { DashboardPlaceholder } from "@/components/dashboard/DashboardPlaceholders";

export const Route = createFileRoute("/dashboard/relatorios")({
  component: () => (
    <DashboardPlaceholder
      title="Relatórios e Estatísticas"
      description="Visão analítica do crescimento da igreja, frequência e participações."
    />
  ),
});
