-- IPCC-0007 - Recadastramento adulto, Pessoa independente e conferência pastoral no Cloudflare D1
-- Preserva integralmente 0001..0007 (Auth, Resend, MFA editorial, Boletins, Devocionais, Gabinete).
-- Sem dados reais nem sementes automáticas; não cria Pessoa, vínculo ou membresia por inferência.

PRAGMA foreign_keys = ON;

-- 0) Primitiva de asserção atômica em transação D1 (permanece vazia; aborta o batch quando ok <> 1).
CREATE TABLE adult_recadastro_tx_guards (
  ok INTEGER NOT NULL CHECK (ok IN (0, 1)),
  code TEXT NOT NULL
);

CREATE TRIGGER adult_recadastro_tx_guards_before_insert
BEFORE INSERT ON adult_recadastro_tx_guards
BEGIN
  SELECT RAISE(ABORT, 'ERR_SESSION_EXPIRED') WHERE NEW.ok <> 1 AND NEW.code = 'SESSION';
  SELECT RAISE(ABORT, 'ERR_UNAUTHORIZED') WHERE NEW.ok <> 1 AND NEW.code = 'AUTHZ';
  SELECT RAISE(ABORT, 'ERR_CONFLICT') WHERE NEW.ok <> 1 AND NEW.code = 'CONFLICT';
  SELECT RAISE(ABORT, 'ERR_SNAPSHOT_STALE') WHERE NEW.ok <> 1 AND NEW.code = 'SNAPSHOT';
  SELECT RAISE(ABORT, 'ERR_TX_GUARD') WHERE NEW.ok <> 1;
  SELECT RAISE(IGNORE);
END;

-- 1) Pessoa independente de conta (base mínima IPCC-0023 / 0005 + revisão institucional 0014).
-- Sem índice único em nome, e-mail ou CPF: homônimos são suportados e exigem escolha explícita por ID.
CREATE TABLE persons (
  id TEXT PRIMARY KEY,
  full_name TEXT NOT NULL CHECK (length(trim(full_name)) BETWEEN 1 AND 255),
  birth_date TEXT CHECK (
    birth_date IS NULL OR (
      length(birth_date) = 10
      AND birth_date GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'
    )
  ),
  institutional_revision INTEGER NOT NULL DEFAULT 0 CHECK (institutional_revision >= 0),
  -- UUID histórico de autoria; sem FK para não apagar prova nem bloquear exclusão de conta.
  created_by TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX persons_name_idx ON persons (full_name COLLATE NOCASE, id);

-- Situação institucional no rol (separada do perfil legado e dos papéis de conta).
CREATE TABLE person_membership (
  person_id TEXT PRIMARY KEY REFERENCES persons(id) ON DELETE RESTRICT,
  status TEXT NOT NULL DEFAULT 'a_conferir'
    CHECK (status IN ('a_conferir', 'ativo', 'inativo')),
  source_note TEXT,
  confirmed_by TEXT,
  confirmed_at TEXT,
  CHECK (status = 'a_conferir' OR (confirmed_by IS NOT NULL AND confirmed_at IS NOT NULL))
);

-- Condição comungante distinta de membresia e de sugestão de origem.
CREATE TABLE person_communicant_status (
  person_id TEXT PRIMARY KEY REFERENCES persons(id) ON DELETE RESTRICT,
  admission_source_text TEXT,
  suggested_status TEXT CHECK (
    suggested_status IS NULL OR suggested_status IN ('comungante', 'nao_comungante')
  ),
  official_status TEXT NOT NULL DEFAULT 'a_conferir'
    CHECK (official_status IN ('a_conferir', 'comungante', 'nao_comungante')),
  confirmed_by TEXT,
  confirmed_at TEXT,
  CHECK (official_status = 'a_conferir' OR (confirmed_by IS NOT NULL AND confirmed_at IS NOT NULL))
);

-- Admissão oficial revisada (opcional, exibida em Meus Dados quando presente).
CREATE TABLE person_institutional_admission (
  person_id TEXT PRIMARY KEY REFERENCES persons(id) ON DELETE RESTRICT,
  official_admission_text TEXT CHECK (
    official_admission_text IS NULL OR length(trim(official_admission_text)) BETWEEN 1 AND 255
  ),
  official_admission_date TEXT CHECK (
    official_admission_date IS NULL OR (
      length(official_admission_date) = 10
      AND official_admission_date GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'
    )
  ),
  reviewed_by TEXT NOT NULL,
  reviewed_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

-- Operações idempotentes de criação explícita de Pessoa em passo institucional separado (0014).
CREATE TABLE person_institutional_create_operations (
  request_hash TEXT NOT NULL CHECK (length(request_hash) = 64),
  operation_id TEXT PRIMARY KEY,
  actor_id TEXT NOT NULL,
  person_id TEXT NOT NULL REFERENCES persons(id) ON DELETE RESTRICT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

-- Vínculo explícito confirmado entre Pessoa e conta do portal (D100 / D112).
-- Exclusão da conta preserva a Pessoa e a evidência histórica (account_id -> NULL).
CREATE TABLE person_account_links (
  id TEXT PRIMARY KEY,
  person_id TEXT NOT NULL REFERENCES persons(id) ON DELETE RESTRICT,
  account_id TEXT REFERENCES profiles(id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'confirmed' CHECK (status IN ('confirmed', 'revoked')),
  verification_method TEXT NOT NULL CHECK (
    verification_method IN ('personal_recognition', 'document_checked', 'institutional_information')
  ),
  confirmed_by TEXT,
  confirmed_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  revoked_by TEXT,
  revoked_at TEXT,
  CHECK (
    (status = 'confirmed' AND revoked_at IS NULL)
    OR (status = 'revoked' AND revoked_at IS NOT NULL)
  )
);

CREATE UNIQUE INDEX person_account_links_current_person
  ON person_account_links (person_id)
  WHERE status = 'confirmed' AND account_id IS NOT NULL;

CREATE UNIQUE INDEX person_account_links_current_account
  ON person_account_links (account_id)
  WHERE status = 'confirmed' AND account_id IS NOT NULL;

-- Ficha adulta tipada por Pessoa (nome e nascimento permanecem exclusivamente em persons).
-- Sem índice de busca/identidade em CPF.
CREATE TABLE person_adult_details (
  person_id TEXT PRIMARY KEY REFERENCES persons(id) ON DELETE RESTRICT,
  sex TEXT CHECK (sex IS NULL OR sex IN ('Masculino', 'Feminino')),
  cpf TEXT CHECK (
    cpf IS NULL OR (
      length(cpf) = 11
      AND cpf NOT GLOB '*[^0-9]*'
    )
  ),
  mobile TEXT CHECK (
    mobile IS NULL OR (
      length(mobile) = 11
      AND mobile NOT GLOB '*[^0-9]*'
      AND substr(mobile, 3, 1) = '9'
    )
  ),
  no_phone INTEGER CHECK (no_phone IS NULL OR no_phone IN (0, 1)),
  full_address TEXT CHECK (full_address IS NULL OR length(full_address) <= 500),
  marital_status TEXT CHECK (
    marital_status IS NULL OR marital_status IN (
      'Solteiro(a)', 'Casado(a)', 'Separado(a)', 'Divorciado(a)', 'Viúvo(a)'
    )
  ),
  children_count INTEGER CHECK (children_count IS NULL OR children_count >= 0),
  CHECK (
    (mobile IS NULL AND no_phone IS NULL)
    OR (mobile IS NOT NULL AND no_phone = 0)
    OR (mobile IS NULL AND no_phone = 1)
  )
);

-- 2) Declaração adulta provisória própria (0008 / D47 / D83 / D105 / D106 / D107).
CREATE TABLE adult_declarations (
  id TEXT PRIMARY KEY,
  account_id TEXT UNIQUE REFERENCES profiles(id) ON DELETE SET NULL,
  created_by_account_uuid TEXT NOT NULL,
  draft_revision INTEGER NOT NULL DEFAULT 1 CHECK (draft_revision > 0),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  last_user_edit_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  first_submitted_at TEXT,
  latest_submission_id TEXT,
  CHECK ((first_submitted_at IS NULL) = (latest_submission_id IS NULL))
);

CREATE INDEX adult_declarations_pastoral_queue_idx
  ON adult_declarations (first_submitted_at, id)
  WHERE latest_submission_id IS NOT NULL;

CREATE TABLE adult_declaration_drafts (
  declaration_id TEXT PRIMARY KEY REFERENCES adult_declarations(id) ON DELETE RESTRICT,
  full_name TEXT NOT NULL CHECK (length(trim(full_name)) BETWEEN 1 AND 255),
  birth_date TEXT CHECK (
    birth_date IS NULL OR (
      length(birth_date) = 10
      AND birth_date GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'
    )
  ),
  sex TEXT CHECK (sex IS NULL OR sex IN ('Masculino', 'Feminino')),
  cpf TEXT CHECK (
    cpf IS NULL OR (
      length(cpf) = 11
      AND cpf NOT GLOB '*[^0-9]*'
    )
  ),
  mobile TEXT CHECK (
    mobile IS NULL OR (
      length(mobile) = 11
      AND mobile NOT GLOB '*[^0-9]*'
      AND substr(mobile, 3, 1) = '9'
    )
  ),
  no_phone INTEGER NOT NULL DEFAULT 0 CHECK (no_phone IN (0, 1)),
  full_address TEXT CHECK (full_address IS NULL OR length(full_address) <= 500),
  marital_status TEXT CHECK (
    marital_status IS NULL OR marital_status IN (
      'Solteiro(a)', 'Casado(a)', 'Separado(a)', 'Divorciado(a)', 'Viúvo(a)'
    )
  ),
  children_count INTEGER CHECK (children_count IS NULL OR children_count >= 0),
  CHECK (no_phone = 0 OR mobile IS NULL)
);

CREATE TABLE adult_declaration_versions (
  id TEXT PRIMARY KEY,
  declaration_id TEXT NOT NULL REFERENCES adult_declarations(id) ON DELETE RESTRICT,
  submission_number INTEGER NOT NULL CHECK (submission_number > 0),
  draft_revision INTEGER NOT NULL CHECK (draft_revision > 0),
  declared_by_account_uuid TEXT NOT NULL,
  submitted_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  UNIQUE (declaration_id, id),
  UNIQUE (declaration_id, submission_number),
  UNIQUE (declaration_id, draft_revision)
);

-- Cópia sensível transitória separada dos metadados de versão e autoria (D106).
CREATE TABLE adult_declaration_submission_payloads (
  submission_id TEXT PRIMARY KEY REFERENCES adult_declaration_versions(id) ON DELETE RESTRICT,
  payload_json TEXT NOT NULL
);

-- 3) Atribuição pastoral manual (0009 / D111).
CREATE TABLE adult_pastoral_assignments (
  declaration_id TEXT PRIMARY KEY REFERENCES adult_declarations(id) ON DELETE RESTRICT,
  assigned_to_account_uuid TEXT NOT NULL,
  assigned_by_account_uuid TEXT NOT NULL,
  assigned_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  revision INTEGER NOT NULL CHECK (revision > 0)
);

-- 4) Ciclos de conferência e reabertura pastoral (0011 / D114).
CREATE TABLE adult_conference_cycles (
  id TEXT PRIMARY KEY,
  declaration_id TEXT NOT NULL REFERENCES adult_declarations(id) ON DELETE RESTRICT,
  cycle_number INTEGER NOT NULL CHECK (cycle_number > 0),
  reopened_from_cycle_id TEXT UNIQUE,
  reopened_by_account_uuid TEXT,
  opened_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  is_current INTEGER NOT NULL DEFAULT 1 CHECK (is_current IN (0, 1)),
  status TEXT NOT NULL DEFAULT 'aguardando_conferencia' CHECK (
    status IN (
      'aguardando_conferencia',
      'duvida_pendente',
      'ajuste_solicitado',
      'fechado_como_membro',
      'fechado_nao_efetivado'
    )
  ),
  state_revision INTEGER NOT NULL DEFAULT 1 CHECK (state_revision > 0),
  UNIQUE (declaration_id, id),
  UNIQUE (declaration_id, cycle_number),
  FOREIGN KEY (declaration_id, reopened_from_cycle_id)
    REFERENCES adult_conference_cycles(declaration_id, id),
  CHECK (reopened_from_cycle_id IS NULL OR reopened_from_cycle_id <> id),
  CHECK (
    (cycle_number = 1 AND reopened_from_cycle_id IS NULL AND reopened_by_account_uuid IS NULL)
    OR (cycle_number > 1 AND reopened_from_cycle_id IS NOT NULL AND reopened_by_account_uuid IS NOT NULL)
  )
);

CREATE UNIQUE INDEX adult_conference_one_current_cycle
  ON adult_conference_cycles (declaration_id)
  WHERE is_current = 1;

CREATE INDEX adult_conference_current_pending
  ON adult_conference_cycles (status, opened_at)
  WHERE is_current = 1 AND status IN (
    'aguardando_conferencia', 'duvida_pendente', 'ajuste_solicitado'
  );

-- 5) Token privado de ficha examinada (0013 / D109-D114). Somente hash SHA-256 e HMAC-SHA256.
CREATE TABLE adult_conference_examined_tokens (
  token_hash TEXT PRIMARY KEY CHECK (length(token_hash) = 64),
  snapshot_mac TEXT NOT NULL CHECK (length(snapshot_mac) = 64),
  actor_id TEXT NOT NULL,
  declaration_id TEXT NOT NULL,
  cycle_id TEXT NOT NULL,
  submission_id TEXT NOT NULL,
  state_revision INTEGER NOT NULL CHECK (state_revision > 0),
  assignment_revision INTEGER NOT NULL CHECK (assignment_revision > 0),
  person_id TEXT NOT NULL,
  institutional_revision INTEGER NOT NULL CHECK (institutional_revision >= 0),
  membership_status TEXT NOT NULL CHECK (membership_status IN ('a_conferir', 'ativo', 'inativo')),
  chosen_account_id TEXT,
  account_person_id TEXT,
  issued_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  expires_at_ms INTEGER NOT NULL,
  CHECK (expires_at > issued_at)
);

CREATE INDEX adult_conference_examined_tokens_expiry
  ON adult_conference_examined_tokens (expires_at_ms);

CREATE INDEX adult_conference_examined_tokens_context
  ON adult_conference_examined_tokens (declaration_id, cycle_id);

-- 6) Decisão mínima de conferência, resoluções por campo, proveniência e intenções (0011/0012/0013).
CREATE TABLE adult_conference_decisions (
  id TEXT PRIMARY KEY,
  declaration_id TEXT NOT NULL,
  cycle_id TEXT NOT NULL UNIQUE,
  examined_submission_id TEXT NOT NULL,
  person_id TEXT NOT NULL REFERENCES persons(id) ON DELETE RESTRICT,
  result TEXT NOT NULL CHECK (result IN ('fechado_como_membro', 'fechado_nao_efetivado')),
  decided_by_account_uuid TEXT NOT NULL,
  assigned_account_uuid TEXT NOT NULL,
  decided_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  identity_verification_method TEXT NOT NULL CHECK (
    identity_verification_method IN (
      'personal_recognition', 'document_checked', 'institutional_information'
    )
  ),
  identity_verified_by_account_uuid TEXT NOT NULL,
  identity_verified_at TEXT NOT NULL,
  decided_from_state_revision INTEGER NOT NULL CHECK (decided_from_state_revision > 0),
  assignment_revision INTEGER NOT NULL CHECK (assignment_revision > 0),
  command_digest TEXT NOT NULL CHECK (length(command_digest) = 64),
  examined_token_hash TEXT NOT NULL CHECK (length(examined_token_hash) = 64),
  link_requested INTEGER NOT NULL CHECK (link_requested IN (0, 1)),
  person_account_link_id TEXT REFERENCES person_account_links(id) ON DELETE RESTRICT,
  examined_contract_version INTEGER NOT NULL DEFAULT 2 CHECK (examined_contract_version = 2),
  CHECK (decided_by_account_uuid = assigned_account_uuid),
  UNIQUE (id, person_id, examined_submission_id),
  FOREIGN KEY (declaration_id, cycle_id)
    REFERENCES adult_conference_cycles(declaration_id, id),
  FOREIGN KEY (declaration_id, examined_submission_id)
    REFERENCES adult_declaration_versions(declaration_id, id)
);

CREATE INDEX adult_conference_decisions_person
  ON adult_conference_decisions (person_id, decided_at);

CREATE TABLE adult_conference_field_resolutions (
  decision_id TEXT NOT NULL REFERENCES adult_conference_decisions(id) ON DELETE RESTRICT,
  field_key TEXT NOT NULL CHECK (
    field_key IN (
      'full_name', 'birth_date', 'sex', 'cpf', 'mobile_contact',
      'full_address', 'marital_status', 'children_count'
    )
  ),
  resolution TEXT NOT NULL CHECK (
    resolution IN ('declared_applied', 'same_value_preserved', 'pastoral_exception')
  ),
  value_changed INTEGER NOT NULL CHECK (value_changed IN (0, 1)),
  exception_reason TEXT CHECK (
    exception_reason IS NULL OR length(trim(exception_reason)) BETWEEN 1 AND 500
  ),
  PRIMARY KEY (decision_id, field_key),
  CHECK (
    (resolution = 'declared_applied' AND value_changed = 1 AND exception_reason IS NULL)
    OR (resolution = 'same_value_preserved' AND value_changed = 0 AND exception_reason IS NULL)
    OR (resolution = 'pastoral_exception' AND exception_reason IS NOT NULL)
  )
);

CREATE TABLE person_adult_field_provenance (
  person_id TEXT NOT NULL REFERENCES persons(id) ON DELETE RESTRICT,
  field_key TEXT NOT NULL CHECK (
    field_key IN (
      'full_name', 'birth_date', 'sex', 'cpf', 'mobile_contact',
      'full_address', 'marital_status', 'children_count'
    )
  ),
  source_decision_id TEXT NOT NULL,
  source_submission_id TEXT NOT NULL,
  source_kind TEXT NOT NULL CHECK (source_kind IN ('declaration', 'pastoral_exception')),
  applied_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  PRIMARY KEY (person_id, field_key),
  FOREIGN KEY (source_decision_id, person_id, source_submission_id)
    REFERENCES adult_conference_decisions(id, person_id, examined_submission_id),
  FOREIGN KEY (source_decision_id, field_key)
    REFERENCES adult_conference_field_resolutions(decision_id, field_key)
);

-- Intento D36 durável no mesmo commit da efetivação. Não dispara e-mail externo automaticamente.
CREATE TABLE adult_conference_notice_intents (
  decision_id TEXT PRIMARY KEY REFERENCES adult_conference_decisions(id) ON DELETE RESTRICT,
  recipient_account_id TEXT,
  portal_notification_id TEXT,
  email_state TEXT NOT NULL CHECK (email_state IN ('pending', 'not_applicable')),
  manual_state TEXT NOT NULL CHECK (manual_state IN ('required', 'not_applicable')),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  CHECK (
    (email_state = 'pending' AND manual_state = 'not_applicable'
      AND recipient_account_id IS NOT NULL AND portal_notification_id IS NOT NULL)
    OR (email_state = 'not_applicable' AND manual_state = 'required'
      AND portal_notification_id IS NULL)
  )
);

-- Encaminhamento mínimo D66/R08 sem apagar CPF fisicamente nem copiar valor.
CREATE TABLE adult_conference_cpf_withdrawal_intents (
  decision_id TEXT PRIMARY KEY REFERENCES adult_conference_decisions(id) ON DELETE RESTRICT,
  person_id TEXT NOT NULL REFERENCES persons(id) ON DELETE RESTRICT,
  reason TEXT NOT NULL DEFAULT 'not_effectuated' CHECK (reason = 'not_effectuated'),
  state TEXT NOT NULL DEFAULT 'pending' CHECK (state = 'pending'),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX adult_conference_cpf_withdrawal_person_idx
  ON adult_conference_cpf_withdrawal_intents (person_id, state);

-- 7) Gatilhos atômicos de integridade no D1 (revalidação contra corridas em voo).
CREATE TRIGGER persons_bump_revision_after_update
AFTER UPDATE OF full_name, birth_date ON persons
WHEN (NEW.full_name IS NOT OLD.full_name) OR (NEW.birth_date IS NOT OLD.birth_date)
BEGIN
  UPDATE persons
  SET institutional_revision = institutional_revision + 1
  WHERE id = NEW.id;
END;

CREATE TRIGGER person_adult_details_bump_revision_after_insert
AFTER INSERT ON person_adult_details
BEGIN
  UPDATE persons
  SET institutional_revision = institutional_revision + 1,
      updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
  WHERE id = NEW.person_id;
END;

CREATE TRIGGER person_adult_details_bump_revision_after_update
AFTER UPDATE OF sex, cpf, mobile, no_phone, full_address, marital_status, children_count ON person_adult_details
WHEN (NEW.sex IS NOT OLD.sex)
  OR (NEW.cpf IS NOT OLD.cpf)
  OR (NEW.mobile IS NOT OLD.mobile)
  OR (NEW.no_phone IS NOT OLD.no_phone)
  OR (NEW.full_address IS NOT OLD.full_address)
  OR (NEW.marital_status IS NOT OLD.marital_status)
  OR (NEW.children_count IS NOT OLD.children_count)
BEGIN
  UPDATE persons
  SET institutional_revision = institutional_revision + 1,
      updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
  WHERE id = NEW.person_id;
END;

CREATE TRIGGER person_adult_details_guard_cpf_insert
BEFORE INSERT ON person_adult_details
BEGIN
  SELECT RAISE(ABORT, 'ERR_CPF_UNAVAILABLE')
  WHERE NEW.cpf IS NOT NULL AND (
    EXISTS (
      SELECT 1 FROM person_membership m
      WHERE m.person_id = NEW.person_id AND m.status = 'inativo'
    )
    OR EXISTS (
      SELECT 1 FROM adult_conference_cpf_withdrawal_intents i
      WHERE i.person_id = NEW.person_id AND i.state = 'pending'
    )
  );
END;

CREATE TRIGGER person_adult_details_guard_cpf_update
BEFORE UPDATE OF cpf ON person_adult_details
BEGIN
  SELECT RAISE(ABORT, 'ERR_CPF_UNAVAILABLE')
  WHERE NEW.cpf IS NOT NULL AND (OLD.cpf IS NULL OR NEW.cpf <> OLD.cpf) AND (
    EXISTS (
      SELECT 1 FROM person_membership m
      WHERE m.person_id = NEW.person_id AND m.status = 'inativo'
    )
    OR EXISTS (
      SELECT 1 FROM adult_conference_cpf_withdrawal_intents i
      WHERE i.person_id = NEW.person_id AND i.state = 'pending'
    )
  );
END;

-- Garante atomicamente na conclusão que papel global, atribuição, versão examinada, ciclo,
-- situação institucional e snapshot examinado não mudaram entre a leitura e o commit.
CREATE TRIGGER adult_conference_decisions_before_insert
BEFORE INSERT ON adult_conference_decisions
BEGIN
  SELECT RAISE(ABORT, 'ERR_UNAUTHORIZED')
  WHERE NOT EXISTS (
    SELECT 1
    FROM users u
    JOIN profiles p ON p.id = u.id
    JOIN user_roles ur ON ur.user_id = u.id
    WHERE u.id = NEW.decided_by_account_uuid
      AND u.active = 1
      AND u.email_verified_at IS NOT NULL
      AND p.active = 1
      AND ur.active = 1
      AND ur.scope_type IS NULL
      AND ur.scope_id IS NULL
      AND ur.role IN ('pastor', 'elder')
  );

  SELECT RAISE(ABORT, 'ERR_NOT_ASSIGNED')
  WHERE NOT EXISTS (
    SELECT 1
    FROM adult_pastoral_assignments a
    WHERE a.declaration_id = NEW.declaration_id
      AND a.assigned_to_account_uuid = NEW.decided_by_account_uuid
  );

  SELECT RAISE(ABORT, 'ERR_CONFLICT')
  WHERE NOT EXISTS (
    SELECT 1
    FROM adult_pastoral_assignments a
    WHERE a.declaration_id = NEW.declaration_id
      AND a.assigned_to_account_uuid = NEW.decided_by_account_uuid
      AND a.revision = NEW.assignment_revision
  );

  SELECT RAISE(ABORT, 'ERR_CONFLICT')
  WHERE NOT EXISTS (
    SELECT 1
    FROM adult_declarations d
    WHERE d.id = NEW.declaration_id
      AND d.latest_submission_id = NEW.examined_submission_id
  );

  SELECT RAISE(ABORT, 'ERR_CONFLICT')
  WHERE NOT EXISTS (
    SELECT 1
    FROM adult_conference_cycles c
    WHERE c.id = NEW.cycle_id
      AND c.declaration_id = NEW.declaration_id
      AND c.is_current = 1
      AND c.status IN ('aguardando_conferencia', 'duvida_pendente', 'ajuste_solicitado')
      AND c.state_revision = NEW.decided_from_state_revision
  );

  SELECT RAISE(ABORT, 'ERR_MEMBERSHIP_NOT_ACTIVE')
  WHERE NEW.result = 'fechado_como_membro'
    AND NOT EXISTS (
      SELECT 1
      FROM person_membership m
      WHERE m.person_id = NEW.person_id AND m.status = 'ativo'
    );

  SELECT RAISE(ABORT, 'ERR_SNAPSHOT_STALE')
  WHERE NOT EXISTS (
    SELECT 1
    FROM adult_conference_examined_tokens t
    JOIN persons pe ON pe.id = NEW.person_id
    JOIN person_membership pm ON pm.person_id = NEW.person_id
    JOIN adult_declarations d ON d.id = NEW.declaration_id
    LEFT JOIN person_account_links lp
      ON lp.person_id = NEW.person_id AND lp.status = 'confirmed' AND lp.account_id IS NOT NULL
    LEFT JOIN person_account_links la
      ON la.account_id = d.account_id AND la.status = 'confirmed' AND la.account_id IS NOT NULL
    WHERE t.token_hash = NEW.examined_token_hash
      AND t.actor_id = NEW.decided_by_account_uuid
      AND t.declaration_id = NEW.declaration_id
      AND t.cycle_id = NEW.cycle_id
      AND t.submission_id = NEW.examined_submission_id
      AND t.state_revision = NEW.decided_from_state_revision
      AND t.assignment_revision = NEW.assignment_revision
      AND t.person_id = NEW.person_id
      AND pe.institutional_revision = t.institutional_revision
      AND pm.status = t.membership_status
      AND (
        (t.chosen_account_id IS NULL AND lp.account_id IS NULL)
        OR (t.chosen_account_id = lp.account_id)
      )
      AND (
        (t.account_person_id IS NULL AND la.person_id IS NULL)
        OR (t.account_person_id = la.person_id)
      )
  );
END;
