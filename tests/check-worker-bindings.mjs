import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// Check the artifact used by cf deploy --prebuilt before touching the remote database.
const config = new URL(
  "../.cloudflare/output/v1/workers/default/worker.config.json",
  import.meta.url,
);
const { env, triggers = [] } = JSON.parse(readFileSync(config, "utf8"));
const monitoring = process.env.R2_MONITOR_ENABLED === "true";
assert.equal(env.R2_MONITOR_ENABLED?.value, monitoring ? "true" : undefined);
assert.equal(
  triggers.some((t) => t.type === "scheduled" && t.schedule === "17 * * * *"),
  monitoring,
);
for (const key of ["R2_ANALYTICS_ACCOUNT_ID", "R2_ANALYTICS_TOKEN", "R2_ALERT_RECIPIENTS"]) {
  assert.equal(env[key]?.type, monitoring ? "secret" : undefined);
}
const id = process.env.CLOUDFLARE_D1_DATABASE_ID;
assert.ok(
  id && env.DB?.type === "d1" && env.DB.id === id && !env.DB.name,
  "O Worker precisa usar o mesmo UUID das migrações D1.",
);
if (process.env.BULLETINS_R2_ENABLED === "true") {
  assert.equal(env.BULLETINS_BUCKET?.type, "r2");
  assert.equal(env.BULLETINS_BUCKET.name, "ipcc-bulletins-private");
} else {
  assert.equal(process.env.BULLETINS_R2_ENABLED, "false");
  assert.equal(env.BULLETINS_BUCKET, undefined);
}
