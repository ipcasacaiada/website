import { createFileRoute } from "@tanstack/react-router";
import { MyOfficialDataPage } from "@/features/adult-recadastro/MyOfficialDataPage";

export const Route = createFileRoute("/dashboard/meus-dados")({
  component: MyOfficialDataPage,
});
