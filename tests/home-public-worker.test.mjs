import assert from "node:assert/strict";
import test from "node:test";
import { applyPublicMigrations, compiledWorker } from "./public-worker-fixture.mjs";

test("Home entrega os horários da Agenda e somente avisos e transmissão publicados", async (t) => {
  const worker = compiledWorker();
  t.after(() => worker.dispose());
  const db = await worker.getD1Database("DB");
  await applyPublicMigrations(db);
  const origin = (await worker.ready).origin;
  async function read(path) {
    const response = await fetch(origin + path);
    assert.equal(response.status, 200, path);
    return response.text();
  }
  const home = await read("/");
  assert.match(home, /\/brand\/ipcc-horizontal.svg/);
  assert.match(home, /href="\/devocionais"/);
  assert.match(home, /Nenhum evento neste período/);
  assert.doesNotMatch(home, /Nome do Evento Exemplo|Ao vivo agora|Mural de Avisos/);
  for (const [kind, title, status, visibility, body, when] of [
    [
      "home_notice",
      "Aviso para a igreja",
      "published",
      "public",
      "Programação da comunidade",
      "2000-01-01",
    ],
    ["home_notice", "Cartão em rascunho", "draft", "public", "Conteúdo reservado", "2000-01-01"],
    ["home_notice", "Cartão interno", "published", "internal", "Conteúdo reservado", "2000-01-01"],
    ["home_notice", "Aviso futuro", "published", "public", "Ainda reservado", "2099-01-01"],
    ["home_live", "Culto de teste", "published", "public", "abcdefghijk", "2000-01-01"],
  ]) {
    await db
      .prepare(
        "INSERT INTO content_items(id,slug,kind,title,status,visibility,body,published_at) VALUES(?,?,?,?,?,?,?,?)",
      )
      .bind(crypto.randomUUID(), crypto.randomUUID(), kind, title, status, visibility, body, when)
      .run();
  }
  const published = await read("/");
  assert.match(published, /Aviso para a igreja/);
  assert.match(published, /https:\/\/www.youtube.com\/watch\?v=abcdefghijk/);
  assert.doesNotMatch(
    published,
    /Cartão em rascunho|Cartão interno|Aviso futuro|Conteúdo reservado/,
  );
  assert.doesNotMatch(published, /<iframe[^>]*youtube/i);
  await db.prepare("UPDATE content_items SET status='archived'").run();
  assert.doesNotMatch(await read("/"), /Aviso para a igreja|Culto de teste/);
  await db
    .prepare("UPDATE agenda_published_schedule SET time='11:05' WHERE title='Escola Dominical'")
    .run();
  for (const path of ["/", "/edv", "/agenda", "/faq"])
    assert.match(await read(path), /11h05/, path);
});
