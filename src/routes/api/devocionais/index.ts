import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/devocionais/")({
  server: {
    handlers: {
      ANY: async ({ request }) => {
        const { getDevotionalService } = await import("@/features/devotionals/runtime.server");
        return getDevotionalService().handlePublicLibrary(request);
      },
      HEAD: async ({ request }) => {
        const { getDevotionalService } = await import("@/features/devotionals/runtime.server");
        return getDevotionalService().handlePublicLibrary(request);
      },
    },
  },
});
