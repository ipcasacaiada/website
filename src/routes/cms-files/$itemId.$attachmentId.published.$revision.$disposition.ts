import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute(
  "/cms-files/$itemId/$attachmentId/published/$revision/$disposition",
)({
  server: {
    handlers: {
      GET: async ({ request, params }) => {
        const { getBulletinService } = await import("@/features/bulletins/runtime.server");
        return getBulletinService().handlePublishedFile(request, params);
      },
      HEAD: async ({ request, params }) => {
        const { getBulletinService } = await import("@/features/bulletins/runtime.server");
        return getBulletinService().handlePublishedFile(request, params);
      },
      ANY: async ({ request, params }) => {
        const { getBulletinService } = await import("@/features/bulletins/runtime.server");
        return getBulletinService().handlePublishedFile(request, params);
      },
    },
  },
});
