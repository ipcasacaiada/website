-- Public presentation of the church's calendar. Editorial drafts belong outside these tables.
CREATE TABLE agenda_published_schedule (
  id TEXT PRIMARY KEY NOT NULL,
  title TEXT NOT NULL CHECK (length(trim(title)) BETWEEN 1 AND 100),
  weekday INTEGER NOT NULL CHECK (weekday BETWEEN 0 AND 6),
  time TEXT NOT NULL CHECK (time GLOB '[0-2][0-9]:[0-5][0-9]' AND time < '24:00')
) STRICT;

INSERT INTO agenda_published_schedule (id, title, weekday, time) VALUES
  ('00000000-0000-4000-8000-000000000011', 'Culto Matutino', 0, '09:00'),
  ('00000000-0000-4000-8000-000000000012', 'Escola Dominical', 0, '10:50'),
  ('00000000-0000-4000-8000-000000000013', 'Culto Vespertino', 0, '18:00'),
  ('00000000-0000-4000-8000-000000000014', 'Oração e Estudo', 3, '20:00');

-- An occurrence keeps its URL when a published meeting moves to a different day.
CREATE TABLE agenda_published_occurrences (
  event_id TEXT NOT NULL,
  original_date TEXT NOT NULL CHECK (
    length(original_date) = 10 AND date(original_date, '+0 days') IS original_date
  ),
  starts_at_ms INTEGER NOT NULL,
  title TEXT NOT NULL CHECK (length(trim(title)) BETWEEN 1 AND 120),
  location TEXT NOT NULL CHECK (length(trim(location)) BETWEEN 1 AND 200),
  description TEXT NOT NULL CHECK (length(trim(description)) BETWEEN 1 AND 4000),
  cancelled INTEGER NOT NULL DEFAULT 0 CHECK (cancelled IN (0, 1)),
  PRIMARY KEY (event_id, original_date)
) STRICT;

CREATE INDEX agenda_published_by_start
  ON agenda_published_occurrences (starts_at_ms, event_id, original_date);
