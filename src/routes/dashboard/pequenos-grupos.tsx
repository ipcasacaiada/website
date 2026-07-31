import { createFileRoute } from "@tanstack/react-router";
import { DashboardPlaceholder } from "@/components/dashboard/DashboardPlaceholders";

export const Route = createFileRoute("/dashboard/pequenos-grupos")({
  component: () => (
    <DashboardPlaceholder
      title="Pequenos Grupos"
      description="Acompanhamento dos PGs, relatórios de reuniões e novos participantes."
    />
  ),
});
