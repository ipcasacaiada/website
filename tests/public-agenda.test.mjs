import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { Miniflare } from "miniflare";
import {
  readMonth,
  readOccurrence,
  readSchedule,
  readUpcoming,
} from "../src/features/agenda/read.server.ts";
import {
  dateInRecife,
  displayTime,
  sundaySchoolId,
  timeInRecife,
} from "../src/features/agenda/published.ts";

test("Agenda no D1 conserva horários, datas de Recife, janela de 90 dias e retirada", async (t) => {
  const worker = new Miniflare({
    workers: [
      {
        config: {
          name: "agenda-publica-teste",
          compatibilityDate: "2026-12-09",
          manifest: {
            mainModule: "index.js",
            modules: {
              "index.js": {
                type: "esm",
                contents: "export default {fetch() {return new Response(null)}}",
              },
            },
          },
          env: { DB: { type: "d1", name: "agenda-isolada" } },
        },
      },
    ],
  });
  t.after(() => worker.dispose());
  const db = await worker.getD1Database("DB");
  const sql = readFileSync(
    new URL("../migrations/0009_public_agenda.sql", import.meta.url),
    "utf8",
  );
  for (const stmt of sql
    .replace(/^\s*--.*$/gm, "")
    .split(";")
    .filter((s) => s.trim())) {
    await db.prepare(stmt.trim()).run();
  }
  const schedule = await readSchedule(db);
  assert.deepEqual(
    schedule.map((entry) => displayTime(entry.time)),
    ["9h", "10h50", "18h", "20h"],
  );
  assert.equal(schedule.find((entry) => entry.id === sundaySchoolId).title, "Escola Dominical");

  const now = Date.parse("2027-01-01T03:00:00Z");
  const end = now + 90 * 86_400_000;
  assert.deepEqual(await readUpcoming(db, now), []);
  const id = crypto.randomUUID();
  const events = [
    [now - 60_000, "2026-12-31"],
    [now, "2027-01-01"],
    [end - 60_000, "2027-03-20"],
    [end, "2027-04-01"],
  ];
  for (const [instant, originalDate] of events) {
    await db
      .prepare(
        `INSERT INTO agenda_published_occurrences
      (event_id, original_date, starts_at_ms, title, location, description) VALUES (?, ?, ?, ?, ?, ?)`,
      )
      .bind(id, originalDate, instant, "Encontro de teste", "Sala de teste", "Descrição de teste")
      .run();
  }
  assert.deepEqual(
    (await readMonth(db, "2026-12")).map((row) => row.originalDate),
    ["2026-12-31"],
  );
  assert.deepEqual(
    (await readMonth(db, "2027-01")).map((row) => row.originalDate),
    ["2027-01-01"],
  );
  const upcoming = await readUpcoming(db, now);
  assert.deepEqual(
    upcoming.map((row) => row.startsAt),
    [now, end - 60_000],
  );
  assert.equal(dateInRecife(upcoming[0].startsAt), "2027-01-01");
  assert.equal(timeInRecife(upcoming[0].startsAt), "0h");
  await db
    .prepare("UPDATE agenda_published_occurrences SET cancelled = 1 WHERE original_date = ?")
    .bind("2027-03-20")
    .run();
  assert.equal((await readOccurrence(db, id, "2027-03-20")).cancelled, 1);
  await db
    .prepare("DELETE FROM agenda_published_occurrences WHERE original_date = ?")
    .bind("2027-03-20")
    .run();
  assert.equal(await readOccurrence(db, id, "2027-03-20"), null);
  assert.deepEqual(
    (await readUpcoming(db, now)).map((row) => row.startsAt),
    [now],
  );
  await db.prepare("DELETE FROM agenda_published_schedule WHERE id = ?").bind(sundaySchoolId).run();
  assert.equal((await readSchedule(db)).length, 3);
});
