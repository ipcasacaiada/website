import { createFileRoute } from "@tanstack/react-router";
import { DashboardPlaceholder } from "@/components/dashboard/DashboardPlaceholders";

export const Route = createFileRoute("/dashboard/missoes")({
  component: () => (
    <DashboardPlaceholder
      title="Missões"
      description="Painel de projetos missionários apoiados e campo missionário local."
    />
  ),
});
