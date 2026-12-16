import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/boletins/editor/$id/$fileId")({
  server: {
    handlers: {
      ANY: async ({ request, params }) => {
        const { getBulletinService } = await import("@/features/bulletins/runtime.server");
        return getBulletinService().handleEditorItem(request, params.id, params.fileId);
      },
      HEAD: async ({ request, params }) => {
        const { getBulletinService } = await import("@/features/bulletins/runtime.server");
        return getBulletinService().handleEditorItem(request, params.id, params.fileId);
      },
    },
  },
});
