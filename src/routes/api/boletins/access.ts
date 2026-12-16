import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/boletins/access")({
  server: {
    handlers: {
      ANY: async ({ request }) => {
        const { getBulletinService } = await import("@/features/bulletins/runtime.server");
        return getBulletinService().handleEditorAccess(request);
      },
      HEAD: async ({ request }) => {
        const { getBulletinService } = await import("@/features/bulletins/runtime.server");
        return getBulletinService().handleEditorAccess(request);
      },
    },
  },
});
