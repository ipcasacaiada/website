import { getDb } from "@/server/db";
import { createDevotionalService } from "./service.server";

export function getDevotionalService() {
  return createDevotionalService({ db: getDb() });
}
