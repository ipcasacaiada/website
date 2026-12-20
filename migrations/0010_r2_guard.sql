-- Only aggregate state. No recipient addresses, file keys or credentials.
CREATE TABLE r2_guard (
  singleton INTEGER PRIMARY KEY CHECK (singleton = 1),
  checked_at INTEGER NOT NULL,
  last_valid_at INTEGER,
  pause_put INTEGER NOT NULL CHECK (pause_put IN (0,1)),
  pause_get INTEGER NOT NULL CHECK (pause_get IN (0,1)),
  level TEXT NOT NULL,
  notice_id INTEGER NOT NULL,
  notice_text TEXT NOT NULL,
  delivered INTEGER NOT NULL CHECK (delivered BETWEEN 0 AND 3)
);

INSERT INTO r2_guard VALUES (1, 0, NULL, 0, 0, 'initial', 0, '', 3);
