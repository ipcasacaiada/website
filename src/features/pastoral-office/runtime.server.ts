import { readActiveSession } from "@/server/auth";
import { getDb } from "@/server/db";
import { createPastoralOfficeService } from "./service.server";

export function getPastoralOfficeService() {
  return createPastoralOfficeService({
    db: getDb(),
    readSession: readActiveSession,
  });
}
