import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/devocionais/$slug")({
  server: {
    handlers: {
      ANY: async ({ request, params }) => {
        const { getDevotionalService } = await import("@/features/devotionals/runtime.server");
        return getDevotionalService().handlePublicArticle(request, params.slug);
      },
      HEAD: async ({ request, params }) => {
        const { getDevotionalService } = await import("@/features/devotionals/runtime.server");
        return getDevotionalService().handlePublicArticle(request, params.slug);
      },
    },
  },
});
