import { createServerFn } from "@tanstack/react-start";
import { setResponseHeader } from "@tanstack/react-start/server";
import { z } from "zod";
import { getDb } from "@/server/db";
import { readMonth, readOccurrence, readSchedule, readUpcoming } from "./read.server";

export const monthPattern = /^(19|20|21)\d{2}-(0[1-9]|1[0-2])$/;

export const getPublicSchedule = createServerFn({ method: "GET" }).handler(async () => {
  setResponseHeader("Cache-Control", "no-store");
  try {
    return await readSchedule(getDb());
  } catch {
    return null;
  }
});

export const getPublicUpcoming = createServerFn({ method: "GET" }).handler(async () => {
  setResponseHeader("Cache-Control", "no-store");
  try {
    return await readUpcoming(getDb(), Date.now());
  } catch {
    return null;
  }
});

export const getPublicMonth = createServerFn({ method: "GET" })
  .inputValidator(z.string().regex(monthPattern))
  .handler(async ({ data }) => {
    setResponseHeader("Cache-Control", "no-store");
    try {
      return await readMonth(getDb(), data);
    } catch {
      return null;
    }
  });

export const getPublicOccurrence = createServerFn({ method: "GET" })
  .inputValidator(
    z.object({
      id: z.string().uuid(),
      originalDate: z.string().regex(/^(19|20|21)\d{2}-\d{2}-\d{2}$/),
    }),
  )
  .handler(async ({ data }) => {
    setResponseHeader("Cache-Control", "no-store");
    return readOccurrence(getDb(), data.id, data.originalDate);
  });
