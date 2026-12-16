import { createIsomorphicFn } from "@tanstack/react-start";
import { setResponseHeader } from "@tanstack/react-start/server";
import type { Bulletin } from "./model";

export const loadBulletinEntry = createIsomorphicFn()
  .client((): undefined => undefined)
  .server(async (): Promise<Bulletin[] | null> => {
    setResponseHeader("Cache-Control", "private, no-store");
    try {
      const { getBulletinService } = await import("./runtime.server");
      return await getBulletinService().listPublicEditions();
    } catch {
      return null;
    }
  });
