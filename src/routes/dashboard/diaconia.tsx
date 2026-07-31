import { createFileRoute } from "@tanstack/react-router";
import { DashboardPlaceholder } from "@/components/dashboard/DashboardPlaceholders";

export const Route = createFileRoute("/dashboard/diaconia")({
  component: () => (
    <DashboardPlaceholder
      title="Junta Diaconal"
      description="Gerenciamento de demandas de assistência social, manutenção do templo e serviço diaconal."
    />
  ),
});
