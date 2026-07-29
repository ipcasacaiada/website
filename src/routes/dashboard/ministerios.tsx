import { createFileRoute } from "@tanstack/react-router";
import { DashboardPlaceholder } from "@/components/dashboard/DashboardPlaceholders";

export const Route = createFileRoute("/dashboard/ministerios")({
  component: () => (
    <DashboardPlaceholder
      title="Ministérios"
      description="Gestão dos ministérios da igreja, escalas de serviço e coordenação de líderes."
    />
  ),
});
