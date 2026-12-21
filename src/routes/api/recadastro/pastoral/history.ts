import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/recadastro/pastoral/history")({
  server: {
    handlers: {
      ANY: async ({ request }) => {
        const { getAdultRecadastroService } =
          await import("@/features/adult-recadastro/runtime.server");
        return getAdultRecadastroService().handleClosedHistory(request);
      },
    },
  },
});
