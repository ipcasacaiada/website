import { bindings, type CloudflareConfig } from "cf/config";

export default {
  worker: {
    name: "ipcasacaiada",
    compatibilityDate: "2026-12-07",
    observability: {
      enabled: true,
    },
    entrypoint: "@tanstack/react-start/server-entry",
    env: {
      DB: bindings.d1({ name: "website" }),
    },
  },
} satisfies CloudflareConfig;
