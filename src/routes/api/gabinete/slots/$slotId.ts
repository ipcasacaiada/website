import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/gabinete/slots/$slotId")({
  server: {
    handlers: {
      ANY: async ({ request, params }) => {
        const { getPastoralOfficeService } =
          await import("@/features/pastoral-office/runtime.server");
        return getPastoralOfficeService().handleSlotItem(request, params.slotId);
      },
    },
  },
});
