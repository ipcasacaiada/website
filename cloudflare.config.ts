import { bindings, triggers, type CloudflareConfig } from "cf/config";

const EMAIL_FROM = "Igreja Presbiteriana de Casa Caiada <nao-responda@send.ipcasacaiada.org.br>";
const databaseId = process.env.CLOUDFLARE_D1_DATABASE_ID;
const monitor = process.env.R2_MONITOR_ENABLED === "true";

export default {
  worker: {
    name: "ipcasacaiada",
    compatibilityDate: "2026-12-09",
    previewUrls: false,
    observability: {
      enabled: false,
      logs: {
        enabled: false,
      },
    },
    entrypoint: "./src/worker.ts",
    ...(monitor ? { triggers: [triggers.scheduled({ schedule: "17 * * * *" })] } : {}),
    env: {
      DB: bindings.d1(databaseId ? { id: databaseId } : { name: "website" }),
      ...(process.env.BULLETINS_R2_ENABLED === "true"
        ? { BULLETINS_BUCKET: bindings.r2({ name: "ipcc-bulletins-private" }) }
        : {}),
      EDITORIAL_MFA_ENCRYPTION_KEY: bindings.secret(),
      ...(monitor
        ? {
            R2_MONITOR_ENABLED: bindings.text("true"),
            R2_ANALYTICS_ACCOUNT_ID: bindings.secret(),
            R2_ANALYTICS_TOKEN: bindings.secret(),
            R2_ALERT_RECIPIENTS: bindings.secret(),
          }
        : {}),
      RESEND_API_KEY: bindings.secret(),
      EMAIL_FROM: bindings.text(EMAIL_FROM),
    },
  },
} satisfies CloudflareConfig;
