import { createFileRoute } from "@tanstack/react-router";
import { DashboardPlaceholder } from "@/components/dashboard/DashboardPlaceholders";

export const Route = createFileRoute("/dashboard/comunicacao")({
  component: () => (
    <DashboardPlaceholder
      title="Comunicação"
      description="Gestão de avisos, conteúdo do site, redes sociais e mensagens em massa."
    />
  ),
});
