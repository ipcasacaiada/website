import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";

function source(relativePath) {
  return readFileSync(new URL(relativePath, import.meta.url), "utf8");
}

function createFixture(t) {
  const db = new DatabaseSync(":memory:");
  t.after(() => db.close());
  db.exec(source("../../../migrations/0001_initial.sql"));
  return db;
}

test("o catálogo exige publicação pública e liderança ativa no mesmo grupo e preserva dados privados", (t) => {
  const db = createFixture(t);
  db.exec(`
    INSERT INTO users (id,email,password_hash) VALUES ('leader','dev@example.invalid','synthetic');
    INSERT INTO profiles (id,full_name,email) VALUES ('leader','Líder de teste','dev@example.invalid');
    INSERT INTO user_roles (id,user_id,role,scope_type,scope_id) VALUES
      ('assignment','leader','small_group_leader','small_group','group');
    INSERT INTO content_items (id,slug,kind,title,body,status,visibility,published_at) VALUES
      ('group','grupo-teste','small_group_listing','Grupo de teste',
       '{"region":"Centro","schedule":"Sábado","address":"privado","phone":"privado"}',
       'published','public','2025-01-01T12:00:00Z');
  `);
  const read = () =>
    db
      .prepare(source("./small-groups.sql"))
      .all()
      .map((row) => ({ ...row }));
  assert.deepEqual(read(), [
    { id: "group", name: "Grupo de teste", summary: null, region: "Centro", schedule: "Sábado" },
  ]);
  for (const update of [
    "UPDATE content_items SET visibility='internal'",
    "UPDATE content_items SET status='draft'",
    "UPDATE content_items SET status='archived'",
    "UPDATE content_items SET published_at='2100-01-01'",
    "UPDATE profiles SET active=0",
    "UPDATE users SET active=0",
    "UPDATE user_roles SET active=0",
    "UPDATE user_roles SET scope_id='outro-grupo'",
    "UPDATE user_roles SET role='member'",
  ]) {
    db.exec("SAVEPOINT check_case");
    db.exec(update);
    assert.deepEqual(read(), [], update);
    db.exec("ROLLBACK TO check_case; RELEASE check_case");
  }
  db.exec("UPDATE content_items SET body='texto privado sem dados de catálogo'");
  assert.deepEqual(read(), [
    { id: "group", name: "Grupo de teste", summary: null, region: null, schedule: null },
  ]);
});

test("Nossa Igreja lê somente as seções previstas com publicação pública vigente", (t) => {
  const db = createFixture(t);
  db.exec(`
    INSERT INTO content_items (id,slug,kind,title,body,status,visibility,published_at) VALUES
      ('1','historia_narrativa','institutional_slot','Teste','Texto publicado','published','public','2025-01-01'),
      ('2','apresentacao','institutional_slot','Teste','privado','draft','public','2025-01-01'),
      ('3','fora_da_lista','institutional_slot','Teste','privado','published','public','2025-01-01'),
      ('4','missao','institutional_slot','Teste','privado','published','internal','2025-01-01'),
      ('5','visao','institutional_slot','Teste','privado','published','sensitive','2025-01-01'),
      ('6','valores','institutional_slot','Teste','agendado','published','public','2100-01-01');
  `);
  const read = () =>
    db
      .prepare(source("./institutional-slots.sql"))
      .all()
      .map((row) => ({ ...row }));
  assert.deepEqual(read(), [{ slug: "historia_narrativa", body: "Texto publicado" }]);
  db.exec("UPDATE content_items SET status='archived' WHERE id='1'");
  assert.deepEqual(read(), []);
});
