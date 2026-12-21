import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/devocionais/editor/$id")({
  server: {
    handlers: {
      ANY: async ({ request, params }) => {
        const { getDevotionalService } = await import("@/features/devotionals/runtime.server");
        return getDevotionalService().handleEditorItem(request, params.id);
      },
      HEAD: async ({ request, params }) => {
        const { getDevotionalService } = await import("@/features/devotionals/runtime.server");
        return getDevotionalService().handleEditorItem(request, params.id);
      },
    },
  },
});
