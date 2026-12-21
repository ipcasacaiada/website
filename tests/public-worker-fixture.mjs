import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { Miniflare } from "miniflare";
import { unstable_splitSqlQuery as splitSqlQuery } from "wrangler";

const root = path.resolve(import.meta.dirname, "..");
const bundle = path.join(root, ".cloudflare/output/v1/workers/default/bundle");

export function compiledWorker({ withBulletinsBucket = false, monitorProvider } = {}) {
  const modules = {};
  for (const file of readdirSync(bundle, { recursive: true })) {
    if (file.endsWith(".js") || file.endsWith(".mjs")) {
      modules[file] = { type: "esm", contents: readFileSync(path.join(bundle, file), "utf8") };
    }
  }
  return new Miniflare({
    host: "127.0.0.1",
    port: 0,
    workers: [
      {
        ...(monitorProvider
          ? { dev: { outboundService: { type: "fetcher", handler: monitorProvider } } }
          : {}),
        config: {
          name: "ipcc-base-publica-teste",
          compatibilityDate: "2026-12-09",
          manifest: { mainModule: "index.js", modulesRoot: bundle, modules },
          assets: { directory: path.join(bundle, "../assets"), hasUserWorker: true },
          env: {
            DB: { type: "d1", name: "base-publica-teste" },
            ...(monitorProvider
              ? {
                  R2_MONITOR_ENABLED: { type: "text", value: "true" },
                  R2_ANALYTICS_ACCOUNT_ID: { type: "text", value: "a".repeat(32) },
                  R2_ANALYTICS_TOKEN: { type: "text", value: "synthetic" },
                  R2_ALERT_RECIPIENTS: {
                    type: "text",
                    value: "one@example.invalid,two@example.invalid",
                  },
                  RESEND_API_KEY: { type: "text", value: "synthetic" },
                  EMAIL_FROM: { type: "text", value: "site@example.invalid" },
                }
              : {}),
            ...(withBulletinsBucket
              ? { BULLETINS_BUCKET: { type: "r2", name: "boletins-teste" } }
              : {}),
          },
        },
      },
    ],
  });
}

export async function applyPublicMigrations(db) {
  const directory = path.join(root, "migrations");
  const files = readdirSync(directory)
    .filter((name) => name.endsWith(".sql"))
    .sort();
  for (const file of files) {
    const sql = readFileSync(path.join(directory, file), "utf8");
    const statements = splitSqlQuery(sql).map((statement) => db.prepare(statement));
    await db.batch(statements);
  }
  return files;
}
