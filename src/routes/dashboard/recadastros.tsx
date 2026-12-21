import { createFileRoute } from "@tanstack/react-router";
import { PastoralRecadastroPage } from "@/features/adult-recadastro/PastoralRecadastroPage";

export const Route = createFileRoute("/dashboard/recadastros")({
  component: PastoralRecadastroPage,
});
