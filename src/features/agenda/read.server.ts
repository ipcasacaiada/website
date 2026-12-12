import { dateInRecife, type AgendaEvent, type ScheduleEntry } from "./published.ts";

const eventProjection =
  "event_id AS id, original_date AS originalDate, starts_at_ms AS startsAt, title, location, cancelled";

export async function readSchedule(db: D1Database) {
  const rows = await db
    .prepare(
      "SELECT id, title, weekday, time FROM agenda_published_schedule ORDER BY weekday, time, id",
    )
    .all<ScheduleEntry>();
  return rows.results;
}

function readEventRange(db: D1Database, from: number, until: number) {
  return db
    .prepare(
      `SELECT ${eventProjection} FROM agenda_published_occurrences
     WHERE starts_at_ms >= ? AND starts_at_ms < ? ORDER BY starts_at_ms, event_id, original_date`,
    )
    .bind(from, until)
    .all<AgendaEvent>();
}

const dayMs = 86_400_000;

export async function readUpcoming(db: D1Database, now: number) {
  const { results } = await readEventRange(db, now, now + 90 * dayMs);
  return results;
}

export async function readMonth(db: D1Database, month: string) {
  const [year, number] = month.split("-").map(Number);
  // The indexed UTC range includes both local month boundaries, including historical offset changes.
  const { results } = await readEventRange(
    db,
    Date.UTC(year, number - 1, 1) - dayMs,
    Date.UTC(year, number, 1) + dayMs,
  );
  return results.filter((row) => dateInRecife(row.startsAt).startsWith(month));
}

export function readOccurrence(db: D1Database, id: string, originalDate: string) {
  return db
    .prepare(
      `SELECT ${eventProjection}, description FROM agenda_published_occurrences
     WHERE event_id = ? AND original_date = ?`,
    )
    .bind(id, originalDate)
    .first<AgendaEvent & { description: string }>();
}
