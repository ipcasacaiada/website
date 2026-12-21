import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/devocionais/editor/")({
  server: {
    handlers: {
      ANY: async ({ request }) => {
        const { getDevotionalService } = await import("@/features/devotionals/runtime.server");
        return getDevotionalService().handleEditorCollection(request);
      },
      HEAD: async ({ request }) => {
        const { getDevotionalService } = await import("@/features/devotionals/runtime.server");
        return getDevotionalService().handleEditorCollection(request);
      },
    },
  },
});
