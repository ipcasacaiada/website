-- #0026 - Devocionais e estudos pastorais (IPCC-0026)
-- Conteúdo textual com rascunhos privados, snapshot publicado isolado,
-- revisão otimista (CAS), versões imutáveis e trilha de eventos.
-- Gancho de anexos preservado como '[]' nesta primeira fatia somente texto.

CREATE TABLE pastoral_contents (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE CHECK (
    length(slug) BETWEEN 1 AND 120
    AND slug GLOB '[a-z0-9]*'
    AND slug NOT GLOB '*[^a-z0-9-]*'
  ),
  kind TEXT NOT NULL CHECK (kind IN ('editorial', 'devocional', 'estudo')),
  creator_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published', 'withdrawn')),
  revision INTEGER NOT NULL DEFAULT 1 CHECK (revision >= 1),
  working_version INTEGER NOT NULL DEFAULT 1 CHECK (
    working_version >= 1 AND working_version <= revision
  ),
  published_version INTEGER,
  publication_revision INTEGER,
  published_at TEXT,
  published_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  published_title TEXT,
  published_summary TEXT,
  published_author_display_name TEXT,
  published_body_blocks_json TEXT,
  published_attachments_json TEXT CHECK (
    published_attachments_json IS NULL OR published_attachments_json = '[]'
  ),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  CHECK (
    (
      status = 'published'
      AND published_version IS NOT NULL
      AND publication_revision IS NOT NULL
      AND published_at IS NOT NULL
      AND published_title IS NOT NULL
      AND length(trim(published_title)) BETWEEN 1 AND 180
      AND published_summary IS NOT NULL
      AND length(published_summary) <= 600
      AND published_author_display_name IS NOT NULL
      AND length(trim(published_author_display_name)) BETWEEN 1 AND 120
      AND published_body_blocks_json IS NOT NULL
      AND published_attachments_json = '[]'
      AND published_version >= 1
      AND published_version <= publication_revision
      AND publication_revision <= revision
    )
    OR (
      status IN ('draft', 'withdrawn')
      AND published_version IS NULL
      AND publication_revision IS NULL
      AND published_at IS NULL
      AND published_by IS NULL
      AND published_title IS NULL
      AND published_summary IS NULL
      AND published_author_display_name IS NULL
      AND published_body_blocks_json IS NULL
      AND published_attachments_json IS NULL
    )
  )
);

CREATE INDEX pastoral_contents_public_order_idx
  ON pastoral_contents (status, published_at DESC, id ASC);

CREATE INDEX pastoral_contents_creator_idx
  ON pastoral_contents (creator_user_id, updated_at DESC, id ASC);

CREATE INDEX pastoral_contents_updated_idx
  ON pastoral_contents (updated_at DESC, id ASC);

CREATE TABLE pastoral_content_versions (
  item_id TEXT NOT NULL REFERENCES pastoral_contents(id) ON DELETE CASCADE,
  version INTEGER NOT NULL CHECK (version >= 1),
  kind TEXT NOT NULL CHECK (kind IN ('editorial', 'devocional', 'estudo')),
  title TEXT NOT NULL CHECK (length(trim(title)) BETWEEN 1 AND 180),
  summary TEXT NOT NULL CHECK (length(summary) <= 600),
  author_display_name TEXT NOT NULL CHECK (length(trim(author_display_name)) BETWEEN 1 AND 120),
  body_blocks_json TEXT NOT NULL,
  attachments_json TEXT NOT NULL DEFAULT '[]' CHECK (attachments_json = '[]'),
  actor_id TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  PRIMARY KEY (item_id, version)
);

CREATE TABLE pastoral_content_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  item_id TEXT NOT NULL REFERENCES pastoral_contents(id) ON DELETE CASCADE,
  actor_id TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  action TEXT NOT NULL CHECK (action IN ('save_draft', 'publish', 'withdraw')),
  from_status TEXT CHECK (
    from_status IS NULL OR from_status IN ('draft', 'published', 'withdrawn')
  ),
  to_status TEXT NOT NULL CHECK (to_status IN ('draft', 'published', 'withdrawn')),
  from_revision INTEGER CHECK (from_revision IS NULL OR from_revision >= 1),
  to_revision INTEGER NOT NULL CHECK (to_revision >= 1),
  working_version INTEGER NOT NULL CHECK (working_version >= 1),
  published_version INTEGER CHECK (published_version IS NULL OR published_version >= 1),
  occurred_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX pastoral_content_events_item_idx
  ON pastoral_content_events (item_id, occurred_at DESC);
