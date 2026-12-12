import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/gabinete/bookings/$bookingId/notes")({
  server: {
    handlers: {
      ANY: async ({ request, params }) => {
        const { getPastoralOfficeService } =
          await import("@/features/pastoral-office/runtime.server");
        return getPastoralOfficeService().handleBookingNotes(request, params.bookingId);
      },
    },
  },
});
