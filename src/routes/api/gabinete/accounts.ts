import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/gabinete/accounts")({
  server: {
    handlers: {
      ANY: async ({ request }) => {
        const { getPastoralOfficeService } =
          await import("@/features/pastoral-office/runtime.server");
        return getPastoralOfficeService().handleAccountsSearch(request);
      },
    },
  },
});
