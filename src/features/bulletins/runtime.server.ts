import { env } from "cloudflare:workers";
import { requireBulletinEditor } from "@/server/editorial-access";
import { getDb } from "@/server/db";
import { createBulletinService, createR2BulletinStore } from "./service.server";

export function getBulletinService() {
  return createBulletinService({
    db: getDb(),
    store: createR2BulletinStore(env.BULLETINS_BUCKET),
    requireEditor: requireBulletinEditor,
  });
}
