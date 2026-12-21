import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/recadastro/pastoral/declarations/$declarationId/state")({
  server: {
    handlers: {
      ANY: async ({ request, params }) => {
        const { getAdultRecadastroService } =
          await import("@/features/adult-recadastro/runtime.server");
        return getAdultRecadastroService().handleConferenceState(request, params.declarationId);
      },
    },
  },
});
