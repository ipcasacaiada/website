import { createServerFn } from "@tanstack/react-start";
import { setResponseHeader } from "@tanstack/react-start/server";
import { getDb } from "@/server/db";
import query from "./small-groups.sql?raw";

interface GroupListing {
  id: string;
  name: string;
  summary: string | null;
  region: string | null;
  schedule: string | null;
}

export const listPublicGroups = createServerFn({ method: "GET" }).handler(async () => {
  setResponseHeader("Cache-Control", "private, no-store");
  try {
    const { results } = await getDb().prepare(query).all<GroupListing>();
    return results;
  } catch {
    return null;
  }
});
