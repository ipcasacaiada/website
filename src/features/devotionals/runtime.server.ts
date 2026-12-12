import { getDb } from "@/server/db";
import { requirePastoralEditor } from "@/server/editorial-access";
import { createDevotionalService } from "./service.server";

export function getDevotionalService() {
  return createDevotionalService({
    db: getDb(),
    requireEditor: requirePastoralEditor,
  });
}
