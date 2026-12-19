import { env } from "cloudflare:workers";
import { requireBulletinEditor } from "@/server/editorial-access";
import { getDb } from "@/server/db";
import { emptyDeliveryResponse } from "./e03/delivery";
import { createBulletinService, createR2BulletinStore } from "./service.server";

const unavailable = () => emptyDeliveryResponse(503);

export function getBulletinService() {
  // Never expose the catalogue or change an edition without its private file store.
  if (!env.BULLETINS_BUCKET) {
    return {
      listPublicEditions: async () => null,
      handlePublicList: unavailable,
      handleEditorAccess: unavailable,
      handleEditorCollection: unavailable,
      handleEditorItem: unavailable,
      handlePublishedFile: () => emptyDeliveryResponse(404),
    };
  }

  return createBulletinService({
    db: getDb(),
    store: createR2BulletinStore(env.BULLETINS_BUCKET),
    requireEditor: requireBulletinEditor,
  });
}
