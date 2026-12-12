import { createFileRoute } from "@tanstack/react-router";
import { AdultRecadastroPage } from "@/features/adult-recadastro/AdultRecadastroPage";

export const Route = createFileRoute("/dashboard/recadastro")({
  component: AdultRecadastroPage,
});
