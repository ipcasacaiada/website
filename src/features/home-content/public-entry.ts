import { createServerFn } from "@tanstack/react-start";
import { setResponseHeader } from "@tanstack/react-start/server";

export interface Highlight {
  title: string;
  body: string;
}

export interface PublicNotice extends Highlight {
  id: string;
  label: string | null;
}

export interface LiveNotice {
  title: string;
  description: string | null;
  url: string;
}

export interface HomePublications {
  banner: Highlight | null;
  notice: Highlight | null;
  notices: PublicNotice[];
  live: LiveNotice | null;
}

export const getHomePublications = createServerFn({ method: "GET" }).handler(async () => {
  setResponseHeader("Cache-Control", "private, no-store");
  const { getDb } = await import("@/server/db");
  const { readHomePublications } = await import("./published.server");
  return readHomePublications(getDb());
});
