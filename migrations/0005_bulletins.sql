-- #0010 - Boletins dominicais (IPCC-0010)
-- Metadados imutáveis dos PDFs reconstruídos, revisão otimista e trilha de eventos.

CREATE TABLE bulletin_editions (
  id TEXT PRIMARY KEY,
  file_id TEXT NOT NULL UNIQUE,
  edition_date TEXT NOT NULL CHECK (
    length(edition_date) = 10
    AND edition_date GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'
  ),
  alternative TEXT NOT NULL CHECK (length(trim(alternative)) BETWEEN 1 AND 20000),
  sha256 TEXT NOT NULL CHECK (length(sha256) = 64 AND sha256 NOT GLOB '*[^0-9a-f]*'),
  bytes INTEGER NOT NULL CHECK (bytes BETWEEN 1 AND 4194304),
  state TEXT NOT NULL DEFAULT 'draft' CHECK (state IN ('draft', 'current', 'archived', 'withdrawn')),
  revision INTEGER NOT NULL DEFAULT 1 CHECK (revision >= 1),
  created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

-- No máximo uma edição publicada como atual por vez.
CREATE UNIQUE INDEX bulletin_editions_one_current
  ON bulletin_editions (state)
  WHERE state = 'current';

-- No máximo uma edição publicada (atual ou arquivada) para a mesma data.
CREATE UNIQUE INDEX bulletin_editions_published_date
  ON bulletin_editions (edition_date)
  WHERE state IN ('current', 'archived');

CREATE INDEX bulletin_editions_public_order_idx
  ON bulletin_editions (state, edition_date DESC, id ASC);

CREATE TABLE bulletin_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  edition_id TEXT NOT NULL REFERENCES bulletin_editions(id) ON DELETE CASCADE,
  actor_id TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  action TEXT NOT NULL CHECK (action IN ('draft', 'current', 'archived', 'withdrawn')),
  from_state TEXT CHECK (
    from_state IS NULL OR from_state IN ('draft', 'current', 'archived', 'withdrawn')
  ),
  to_state TEXT NOT NULL CHECK (to_state IN ('draft', 'current', 'archived', 'withdrawn')),
  from_revision INTEGER CHECK (from_revision IS NULL OR from_revision >= 1),
  to_revision INTEGER NOT NULL CHECK (to_revision >= 1),
  occurred_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX bulletin_events_edition_idx
  ON bulletin_events (edition_id, occurred_at DESC);
