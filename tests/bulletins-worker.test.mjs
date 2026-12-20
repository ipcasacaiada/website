import assert from "node:assert/strict";
import test from "node:test";
import { applyPublicMigrations, compiledWorker } from "./public-worker-fixture.mjs";

test("Sem R2, o Worker preserva o catálogo, oculta as edições e bloqueia toda a gestão", async (t) => {
  const worker = compiledWorker();
  t.after(() => worker.dispose());
  const db = await worker.getD1Database("DB");
  await applyPublicMigrations(db);
  const id = crypto.randomUUID();
  const file = crypto.randomUUID();
  await db
    .prepare(
      `INSERT INTO bulletin_editions (id, file_id, edition_date, alternative, sha256, bytes, state)
       VALUES (?, ?, '2026-01-04', 'Edição de teste', ?, 100, 'current')`,
    )
    .bind(id, file, "a".repeat(64))
    .run();
  const { origin } = await worker.ready;
  const page = await fetch(origin + "/boletins");
  assert.equal(page.status, 200);
  const html = await page.text();
  assert.ok(html.includes("Boletins temporariamente indisponíveis"));
  assert.ok(!html.includes(file) && !html.includes("Edição de teste"));

  const item = `/api/boletins/editor/${id}/${file}`;
  const published = `/cms-files/${id}/${file}/published/1`;
  for (const [method, path, status] of [
    ["GET", "/api/boletins", 503],
    ["GET", "/api/boletins/access", 503],
    ["GET", "/api/boletins/editor", 503],
    ["POST", "/api/boletins/editor", 503],
    ["GET", item, 503],
    ["POST", item, 503],
    ["GET", published + "/download", 404],
    ["HEAD", published + "/inline", 404],
  ]) {
    const response = await fetch(origin + path, { method, headers: { origin } });
    assert.equal(response.status, status, method + " " + path);
    assert.match(response.headers.get("cache-control"), /no-store/);
    assert.equal(await response.text(), "");
  }
  const editions = await db.prepare("SELECT id, state, revision FROM bulletin_editions").all();
  assert.deepEqual(editions.results, [{ id, state: "current", revision: 1 }]);
  assert.equal(await db.prepare("SELECT count(*) AS n FROM bulletin_events").first("n"), 0);
});

test("Com R2, o catálogo responde e a gestão continua exigindo login", async (t) => {
  const worker = compiledWorker({ withBulletinsBucket: true });
  t.after(() => worker.dispose());
  await applyPublicMigrations(await worker.getD1Database("DB"));
  const { origin } = await worker.ready;
  const response = await fetch(origin + "/api/boletins");
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), []);
  for (const path of ["/api/boletins/access", "/api/boletins/editor"]) {
    assert.equal((await fetch(origin + path)).status, 401);
  }
});
