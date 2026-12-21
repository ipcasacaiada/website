import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/recadastro/pastoral/access")({
  server: {
    handlers: {
      ANY: async ({ request }) => {
        const { getAdultRecadastroService } =
          await import("@/features/adult-recadastro/runtime.server");
        return getAdultRecadastroService().handlePastoralAccess(request);
      },
    },
  },
});
