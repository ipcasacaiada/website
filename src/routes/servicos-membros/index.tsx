import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/servicos-membros/")({
  beforeLoad: () => {
    throw redirect({ to: "/dashboard", replace: true });
  },
});
