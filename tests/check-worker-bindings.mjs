import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// Check the artifact used by cf deploy --prebuilt before touching the remote database.
const config = new URL(
  "../.cloudflare/output/v1/workers/default/worker.config.json",
  import.meta.url,
);
const { env } = JSON.parse(readFileSync(config, "utf8"));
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
