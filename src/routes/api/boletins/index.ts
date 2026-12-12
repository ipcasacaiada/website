import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/boletins/")({
  server: {
    handlers: {
      ANY: async ({ request }) => {
        const { getBulletinService } = await import("@/features/bulletins/runtime.server");
        return getBulletinService().handlePublicList(request);
      },
      HEAD: async ({ request }) => {
        const { getBulletinService } = await import("@/features/bulletins/runtime.server");
        return getBulletinService().handlePublicList(request);
      },
    },
  },
});
