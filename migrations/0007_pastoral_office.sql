-- #0071/#0076 - Gabinete pastoral agendável no Cloudflare D1
-- Preserva integralmente a Central de Solicitações, Devocionais e Boletins.
-- Sem seeds reais: apenas estrutura, restrições atômicas e política padrão de 12h.

PRAGMA foreign_keys = ON;

-- 1) Inclui o papel global `secretary` em `user_roles`, preservando todos os registros existentes.
CREATE TABLE user_roles_new (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  role TEXT NOT NULL
    CHECK (role IN (
      'visitor', 'member', 'pastor', 'elder', 'deacon', 'communication',
      'secretary', 'admin', 'ministry_leader', 'small_group_leader', 'mission_leader'
    )),
  scope_type TEXT,
  scope_id TEXT,
  active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1)),
  granted_by TEXT REFERENCES profiles(id) ON DELETE SET NULL,
  granted_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

INSERT INTO user_roles_new (id, user_id, role, scope_type, scope_id, active, granted_by, granted_at)
SELECT id, user_id, role, scope_type, scope_id, active, granted_by, granted_at
FROM user_roles;

DROP TABLE user_roles;
ALTER TABLE user_roles_new RENAME TO user_roles;

CREATE UNIQUE INDEX user_roles_unique
  ON user_roles (user_id, role, COALESCE(scope_type, ''), COALESCE(scope_id, ''));

-- 2) Identificador de evento nas notificações internas (para roteamento seguro sem vazar dados privados).
ALTER TABLE notifications ADD COLUMN event_type TEXT;

-- 3) Política global de antecedência para alteração pelo titular (padrão: 12 horas inclusivas).
CREATE TABLE pastoral_office_policy (
  singleton INTEGER PRIMARY KEY DEFAULT 1 CHECK (singleton = 1),
  cutoff_hours INTEGER NOT NULL CHECK (cutoff_hours >= 0 AND cutoff_hours <= 876000),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

INSERT INTO pastoral_office_policy (singleton, cutoff_hours) VALUES (1, 12);

-- 4) Grade de vagas de pastores e presbíteros ativos (horário de Recife + instantes absolutos UTC).
CREATE TABLE pastoral_office_slots (
  id TEXT PRIMARY KEY,
  pastor_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE RESTRICT,
  starts_at TEXT NOT NULL,
  ends_at TEXT NOT NULL,
  starts_at_ms INTEGER NOT NULL,
  ends_at_ms INTEGER NOT NULL,
  recife_date TEXT NOT NULL CHECK (
    length(recife_date) = 10
    AND recife_date GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'
  ),
  recife_start_time TEXT NOT NULL CHECK (
    length(recife_start_time) = 5
    AND recife_start_time GLOB '[0-2][0-9]:[0-5][0-9]'
  ),
  recife_end_time TEXT NOT NULL CHECK (
    length(recife_end_time) = 5
    AND recife_end_time GLOB '[0-2][0-9]:[0-5][0-9]'
  ),
  timezone TEXT NOT NULL DEFAULT 'America/Recife' CHECK (timezone = 'America/Recife'),
  modality TEXT NOT NULL DEFAULT 'presencial' CHECK (modality IN ('presencial', 'online', 'a_combinar')),
  location_hint TEXT CHECK (
    location_hint IS NULL OR length(trim(location_hint)) BETWEEN 1 AND 120
  ),
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'booked', 'cancelled')),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  UNIQUE (id, pastor_id),
  CHECK (ends_at_ms > starts_at_ms),
  CHECK ((ends_at_ms - starts_at_ms) BETWEEN 900000 AND 28800000)
);

CREATE INDEX pastoral_office_slots_open_idx
  ON pastoral_office_slots (starts_at_ms ASC, pastor_id)
  WHERE status = 'open';

CREATE INDEX pastoral_office_slots_pastor_idx
  ON pastoral_office_slots (pastor_id, starts_at_ms DESC);

-- Integridade atômica contra sobreposição de vagas ativas na mesma agenda e atendente inativo.
CREATE TRIGGER pastoral_office_slots_before_insert
BEFORE INSERT ON pastoral_office_slots
BEGIN
  SELECT RAISE(ABORT, 'ERR_NOT_ATTENDANT')
  WHERE NOT EXISTS (
    SELECT 1
    FROM users u
    JOIN profiles p ON p.id = u.id
    JOIN user_roles ur ON ur.user_id = u.id
    WHERE u.id = NEW.pastor_id
      AND u.active = 1
      AND u.email_verified_at IS NOT NULL
      AND p.active = 1
      AND ur.active = 1
      AND ur.scope_type IS NULL
      AND ur.scope_id IS NULL
      AND ur.role IN ('pastor', 'elder')
  );

  SELECT RAISE(ABORT, 'ERR_SLOT_CONFLICT')
  WHERE NEW.status <> 'cancelled'
    AND EXISTS (
      SELECT 1
      FROM pastoral_office_slots s
      WHERE s.pastor_id = NEW.pastor_id
        AND s.status <> 'cancelled'
        AND s.starts_at_ms < NEW.ends_at_ms
        AND s.ends_at_ms > NEW.starts_at_ms
    );
END;

-- 5) Reservas de gabinete com autoria distinta, externos sem conta e elo histórico de remarcações.
CREATE TABLE pastoral_office_bookings (
  id TEXT PRIMARY KEY,
  slot_id TEXT NOT NULL,
  pastor_id TEXT NOT NULL,
  previous_booking_id TEXT,
  status TEXT NOT NULL DEFAULT 'confirmed' CHECK (status IN ('confirmed', 'completed', 'cancelled')),
  booked_by_user_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE RESTRICT,
  booked_by_role TEXT NOT NULL CHECK (booked_by_role IN ('self', 'secretary', 'pastor', 'elder')),
  booked_on_behalf INTEGER NOT NULL DEFAULT 0 CHECK (booked_on_behalf IN (0, 1)),
  attendee_kind TEXT NOT NULL CHECK (attendee_kind IN ('account', 'external')),
  attendee_user_id TEXT REFERENCES profiles(id) ON DELETE RESTRICT,
  attendee_name TEXT NOT NULL CHECK (length(trim(attendee_name)) BETWEEN 2 AND 120),
  attendee_contact TEXT CHECK (
    attendee_contact IS NULL OR length(trim(attendee_contact)) BETWEEN 3 AND 120
  ),
  reason_summary TEXT CHECK (
    reason_summary IS NULL OR length(trim(reason_summary)) <= 300
  ),
  cancelled_by_user_id TEXT REFERENCES profiles(id) ON DELETE SET NULL,
  cancelled_at TEXT,
  cancellation_reason TEXT CHECK (
    cancellation_reason IS NULL OR length(trim(cancellation_reason)) <= 300
  ),
  completed_at TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  FOREIGN KEY (slot_id, pastor_id)
    REFERENCES pastoral_office_slots(id, pastor_id) ON DELETE RESTRICT,
  FOREIGN KEY (previous_booking_id, pastor_id)
    REFERENCES pastoral_office_bookings(id, pastor_id) ON DELETE RESTRICT,
  UNIQUE (id, pastor_id),
  CHECK (previous_booking_id IS NULL OR previous_booking_id <> id),
  CHECK (
    (attendee_kind = 'account' AND attendee_user_id IS NOT NULL)
    OR (attendee_kind = 'external' AND attendee_user_id IS NULL)
  ),
  CHECK (
    (booked_by_role = 'self' AND booked_on_behalf = 0 AND attendee_kind = 'account' AND attendee_user_id = booked_by_user_id)
    OR (booked_by_role IN ('secretary', 'pastor', 'elder') AND booked_on_behalf = 1)
  ),
  CHECK (attendee_user_id IS NULL OR attendee_user_id <> pastor_id),
  CHECK ((status = 'cancelled') = (cancelled_at IS NOT NULL)),
  CHECK ((status = 'completed') = (completed_at IS NOT NULL))
);

-- Garantia atômica de vaga única: no máximo uma reserva ativa/concluída por vaga.
CREATE UNIQUE INDEX pastoral_office_bookings_active_slot_uidx
  ON pastoral_office_bookings (slot_id)
  WHERE status IN ('confirmed', 'completed');

-- Elo único de remarcação: cada reserva gera no máximo um sucessor, inclusive sob concorrência.
CREATE UNIQUE INDEX pastoral_office_previous_booking_uidx
  ON pastoral_office_bookings (previous_booking_id)
  WHERE previous_booking_id IS NOT NULL;

CREATE INDEX pastoral_office_bookings_pastor_idx
  ON pastoral_office_bookings (pastor_id, created_at DESC);

CREATE INDEX pastoral_office_bookings_attendee_idx
  ON pastoral_office_bookings (attendee_user_id, created_at DESC)
  WHERE attendee_user_id IS NOT NULL;

-- 6) Anotações confidenciais isoladas com vínculo composto ao atendente responsável.
CREATE TABLE pastoral_office_notes (
  id TEXT PRIMARY KEY,
  booking_id TEXT NOT NULL,
  pastor_id TEXT NOT NULL,
  content TEXT NOT NULL CHECK (length(trim(content)) BETWEEN 1 AND 4000),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  FOREIGN KEY (booking_id, pastor_id)
    REFERENCES pastoral_office_bookings(id, pastor_id) ON DELETE CASCADE
);

CREATE INDEX pastoral_office_notes_booking_idx
  ON pastoral_office_notes (booking_id, created_at DESC);
