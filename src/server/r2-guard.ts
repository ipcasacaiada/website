import type { BulletinObjectStore } from "@/features/bulletins/service.server";

export function protectStore(db: D1Database, store: BulletinObjectStore): BulletinObjectStore {
  async function allowed(operation: "pause_put" | "pause_get") {
    try {
      const state = await db
        .prepare("SELECT pause_put, pause_get FROM r2_guard WHERE singleton=1")
        .first<{ pause_put: number; pause_get: number }>();
      return state?.[operation] === 0;
    } catch {
      return false;
    }
  }
  return {
    async put(key, bytes, metadata) {
      if (!(await allowed("pause_put"))) throw new Error("Envios temporariamente suspensos.");
      return store.put(key, bytes, metadata);
    },
    async get(key) {
      if (!(await allowed("pause_get"))) return null;
      return store.get(key);
    },
    delete: (key) => store.delete(key),
  };
}
