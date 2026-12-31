import { bindings, defineConfig, type CloudflareConfig } from "cf/config";

const ENVIRONMENTS = {
  production: {
    worker: "ipcasacaiada",
    database: "website",
    bucket: "ipcasacaiada",
    emailFrom: "Igreja Presbiteriana de Casa Caiada <nao-responda@send.ipcasacaiada.org.br>",
  },
  staging: {
    worker: "ipcasacaiada-staging",
    database: "website-staging",
    bucket: "ipcasacaiada-staging",
    emailFrom: "IPCC Staging <nao-responda@send.ipcasacaiada.org.br>",
  },
} as const;

export default defineConfig(({ mode }) => {
  const environmentName = mode === "staging" ? "staging" : "production";
  const environment = ENVIRONMENTS[environmentName];

  return {
    worker: {
      name: environment.worker,
      compatibilityDate: "2026-12-09",
      entrypoint: "src/worker.ts",
      previewUrls: false,
      observability: {
        enabled: false,
        logs: {
          enabled: false,
        },
      },
      assets: {
        notFoundHandling: "single-page-application",
        runWorkerFirst: ["/api/*"],
      },
      env: {
        DB: bindings.d1({ name: environment.database }),
        UPLOADS: bindings.r2({ name: environment.bucket }),
        RESEND_API_KEY: bindings.secret(),
        EMAIL_FROM: bindings.text(environment.emailFrom),
      },
    },
  } satisfies CloudflareConfig;
});
