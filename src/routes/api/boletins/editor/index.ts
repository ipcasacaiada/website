import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/boletins/editor/")({
  server: {
    handlers: {
      ANY: async ({ request }) => {
        const { getBulletinService } = await import("@/features/bulletins/runtime.server");
        return getBulletinService().handleEditorCollection(request);
      },
      HEAD: async ({ request }) => {
        const { getBulletinService } = await import("@/features/bulletins/runtime.server");
        return getBulletinService().handleEditorCollection(request);
      },
    },
  },
});
