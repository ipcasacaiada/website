import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/recadastro/me/official")({
  server: {
    handlers: {
      ANY: async ({ request }) => {
        const { getAdultRecadastroService } =
          await import("@/features/adult-recadastro/runtime.server");
        return getAdultRecadastroService().handleMyOfficialPerson(request);
      },
    },
  },
});
