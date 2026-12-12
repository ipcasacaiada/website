import { createServerFn } from "@tanstack/react-start";
import { setResponseHeader } from "@tanstack/react-start/server";
import { getDb } from "@/server/db";
import query from "./institutional-slots.sql?raw";

type Slot = "apresentacao" | "missao" | "visao" | "valores" | "cremos_intro" | "historia_narrativa";

export const readInstitutionalSlots = createServerFn({ method: "GET" }).handler(async () => {
  setResponseHeader("Cache-Control", "private, no-store");
  const slots: Partial<Record<Slot, string>> = {};
  try {
    const { results } = await getDb().prepare(query).all<{ slug: Slot; body: string }>();
    for (const { slug, body } of results) slots[slug] = body.trim();
  } catch {
    // The approved static copy remains readable when D1 is unavailable.
  }
  return slots;
});
