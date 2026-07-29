import { createFileRoute } from "@tanstack/react-router";
import { DashboardPlaceholder } from "@/components/dashboard/DashboardPlaceholders";

export const Route = createFileRoute("/dashboard/meus-dados")({
  component: () => (
    <DashboardPlaceholder
      title="Meus Dados"
      description="Atualize suas informações cadastrais, contatos e preferências."
    />
  ),
});
