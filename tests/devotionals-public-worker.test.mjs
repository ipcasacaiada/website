// Execute com "npm run build" e "node --test tests/devotionals-public-worker.test.mjs".
import assert from "node:assert/strict";
import test from "node:test";
import { applyPublicMigrations, compiledWorker } from "./public-worker-fixture.mjs";

test("Worker entrega somente a versão publicada no catálogo e no artigo anônimos", async (t) => {
  const worker = compiledWorker();
  t.after(() => worker.dispose());
  const db = await worker.getD1Database("DB");
  const origin = (await worker.ready).origin;
  const get = (route) => fetch(origin + route, { redirect: "manual" });

  await applyPublicMigrations(db);

  assert.equal((await (await get("/api/devocionais")).json()).payload.total, 0);
  const empty = await get("/devocionais");
  assert.equal(empty.status, 200);
  assert.match(await empty.text(), /Ainda não há publicações/);

  const creator = crypto.randomUUID();
  const item = crypto.randomUUID();
  const body = JSON.stringify([
    { id: crypto.randomUUID(), type: "paragraph", text: "Parágrafo público de teste." },
  ]);
  await db
    .prepare("INSERT INTO users (id, email, password_hash) VALUES (?, ?, ?)")
    .bind(creator, "ensaio@example.invalid", "conta-de-teste-inativa")
    .run();
  await db
    .prepare(
      "INSERT INTO pastoral_contents (id,slug,kind,creator_user_id) VALUES (?, 'rascunho', 'estudo', ?)",
    )
    .bind(crypto.randomUUID(), creator)
    .run();
  await db
    .prepare(
      `INSERT INTO pastoral_contents (id,slug,kind,creator_user_id,status,revision,working_version,
      published_version,publication_revision,published_at,published_title,published_summary,
      published_author_display_name,published_body_blocks_json,published_attachments_json)
     VALUES (?, 'artigo-publicado', 'devocional', ?, 'published', 3, 3, 1, 2,
      '2026-12-01T12:00:00.000Z','Leitura de teste','Resumo publicado','Autor de teste', ?, '[]')`,
    )
    .bind(item, creator, body)
    .run();
  await db
    .prepare(
      `INSERT INTO pastoral_content_versions (item_id, version, kind, title, summary, author_display_name,
      body_blocks_json, actor_id) VALUES (?, 3, 'devocional','Título privado','Resumo privado','Nome privado','[]',?)`,
    )
    .bind(item, creator)
    .run();

  const listing = await get("/api/devocionais");
  assert.equal(listing.status, 200);
  const { payload } = await listing.json();
  assert.deepEqual(
    payload.items.map((entry) => entry.slug),
    ["artigo-publicado"],
  );
  assert.deepEqual(payload.authors, ["Autor de teste"]);
  const filtered = await get("/devocionais?tipo=devocional&buscaPastoral=Leitura");
  const html = await filtered.text();
  assert.equal(filtered.status, 200);
  assert.match(html, /Leitura de teste/);
  assert.match(html, /href="\/devocionais\/artigo-publicado[^"]*buscaPastoral=Leitura/);
  assert.doesNotMatch(html, /Título privado|Resumo privado|Nome privado/);
  const article = await get("/devocionais/artigo-publicado");
  assert.equal(article.status, 200);
  const articleHtml = await article.text();
  assert.match(articleHtml, /Parágrafo público de teste/);
  assert.doesNotMatch(articleHtml, /Título privado|Resumo privado|Nome privado/);

  await db
    .prepare(
      `UPDATE pastoral_contents SET status='withdrawn',published_at=NULL,published_title=NULL,
       published_version=NULL,publication_revision=NULL,published_summary=NULL,
       published_author_display_name=NULL,published_body_blocks_json=NULL,published_attachments_json=NULL
       WHERE id=?`,
    )
    .bind(item)
    .run();
  for (const slug of ["rascunho", "artigo-publicado"]) {
    for (const prefix of ["/api/devocionais/", "/devocionais/"]) {
      const res = await get(prefix + slug);
      assert.equal(res.status, 404, prefix + slug);
      assert.equal(res.headers.get("cache-control"), "private, no-store", prefix + slug);
      assert.doesNotMatch(await res.text(), /Parágrafo público de teste|Título privado/);
    }
  }
  assert.equal((await (await get("/api/devocionais")).json()).payload.total, 0);
});
