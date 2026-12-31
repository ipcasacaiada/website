import { Hono } from "hono";
import {
  consumeAuthToken,
  createSession,
  destroySession,
  getDb,
  getSessionUser,
  hasRecentAuthEmail,
  hashPassword,
  sendConfirmation,
  sendPasswordReset,
  toUser,
  verifyPassword,
  type UserRow,
} from "./auth";
import type { RequestItem, RequestMessage, RequestStatus, User } from "@/shared/types";
import { STAFF_ROLES } from "@/shared/types";

const app = new Hono<{ Bindings: Cloudflare.Env }>();

class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

function fail(message: string, status = 400): never {
  throw new ApiError(status, message);
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function asText(value: unknown, label: string, min = 1, max = 255): string {
  if (typeof value !== "string") fail(`${label} é obrigatório`);
  const text = value.trim();
  if (text.length < min) fail(`${label} é obrigatório`);
  if (text.length > max) fail(`${label} é muito longo`);
  return text;
}

function asEmail(value: unknown): string {
  const email = asText(value, "E-mail").toLowerCase();
  if (!EMAIL_RE.test(email)) fail("E-mail inválido");
  return email;
}

function asPassword(value: unknown): string {
  if (typeof value !== "string" || value.length < 8) {
    fail("Senha deve ter ao menos 8 caracteres");
  }
  if (value.length > 128) fail("Senha é muito longa");
  if (!/[a-z]/.test(value)) fail("A senha deve conter letras minúsculas");
  if (!/[A-Z]/.test(value)) fail("A senha deve conter letras maiúsculas");
  if (!/[0-9]/.test(value)) fail("A senha deve conter números");
  return value;
}

function optionalText(value: unknown, max = 255): string | null {
  if (value === null || value === undefined || value === "") return null;
  if (typeof value !== "string") fail("Valor inválido");
  return value.trim().slice(0, max) || null;
}

async function body(c: { req: { json: () => Promise<unknown> } }): Promise<Record<string, unknown>> {
  try {
    const data = await c.req.json();
    if (!data || typeof data !== "object" || Array.isArray(data)) fail("Dados inválidos");
    return data as Record<string, unknown>;
  } catch (error) {
    if (error instanceof ApiError) throw error;
    fail("Dados inválidos");
  }
}

async function requireUser(c: Parameters<typeof getSessionUser>[0]): Promise<User> {
  const user = await getSessionUser(c);
  if (!user) fail("Não autenticado", 401);
  return user;
}

function isStaff(user: User): boolean {
  return STAFF_ROLES.includes(user.role);
}

async function findUserById(id: string): Promise<UserRow | null> {
  return getDb().prepare("SELECT * FROM users WHERE id = ?").bind(id).first<UserRow>();
}

app.onError((error, c) => {
  if (error instanceof ApiError) {
    return c.json({ ok: false, error: error.message }, error.status as 400);
  }
  console.error("[api]", error);
  return c.json({ ok: false, error: "Erro interno. Tente novamente." }, 500);
});

app.get("/api/auth/session", async (c) => {
  const user = await getSessionUser(c);
  return c.json({ user });
});

app.post("/api/auth/signup", async (c) => {
  const data = await body(c);
  const name = asText(data.name, "Nome", 2, 120);
  const email = asEmail(data.email);
  const password = asPassword(data.password);
  const db = getDb();

  const existing = await db.prepare("SELECT id FROM users WHERE email = ?").bind(email).first();
  if (existing) fail("Este e-mail já está cadastrado");

  const userId = crypto.randomUUID();
  const passwordHash = await hashPassword(password);
  const now = new Date().toISOString();

  try {
    await db
      .prepare(
        "INSERT INTO users (id, email, password_hash, name, role, created_at, updated_at) VALUES (?, ?, ?, ?, 'visitor', ?, ?)",
      )
      .bind(userId, email, passwordHash, name, now, now)
      .run();
  } catch (error) {
    if (error instanceof Error && /UNIQUE/i.test(error.message)) {
      fail("Este e-mail já está cadastrado");
    }
    throw error;
  }

  try {
    await sendConfirmation(c, { id: userId, email, name });
  } catch (error) {
    console.error("[auth] Falha ao enviar confirmação:", error);
    await db.prepare("DELETE FROM users WHERE id = ?").bind(userId).run();
    fail("Não foi possível enviar o e-mail de confirmação. Tente novamente em instantes.", 500);
  }

  return c.json({ ok: true, requiresEmailConfirmation: true });
});

app.post("/api/auth/signin", async (c) => {
  const data = await body(c);
  const email = asEmail(data.email);
  const password = typeof data.password === "string" ? data.password : "";
  if (!password) fail("Informe a senha");

  const user = await getDb()
    .prepare("SELECT * FROM users WHERE email = ?")
    .bind(email)
    .first<UserRow>();

  if (!user || !(await verifyPassword(password, user.password_hash))) {
    fail("E-mail ou senha incorretos", 401);
  }
  if (!user.active) fail("Conta inativa. Procure a secretaria da igreja.", 403);
  if (!user.email_verified_at) {
    fail("Confirme seu e-mail antes de entrar. Verifique sua caixa de entrada.", 403);
  }

  await createSession(c, user.id);
  return c.json({ ok: true, user: toUser(user) });
});

app.post("/api/auth/signout", async (c) => {
  await destroySession(c);
  return c.json({ ok: true });
});

app.post("/api/auth/confirm-email", async (c) => {
  const data = await body(c);
  const token = asText(data.token, "Link inválido", 20, 200);
  const userId = await consumeAuthToken(token, "email_confirmation");
  if (!userId) fail("Link inválido ou expirado. Solicite um novo e-mail de confirmação.");

  const now = new Date().toISOString();
  await getDb()
    .prepare(
      "UPDATE users SET email_verified_at = COALESCE(email_verified_at, ?), updated_at = ? WHERE id = ?",
    )
    .bind(now, now, userId)
    .run();

  const user = await findUserById(userId);
  if (!user || !user.active) fail("Não foi possível confirmar esta conta. Procure a secretaria.");

  await createSession(c, userId);
  return c.json({ ok: true, user: toUser(user) });
});

app.post("/api/auth/resend-confirmation", async (c) => {
  const data = await body(c);
  const email = asEmail(data.email);
  const user = await getDb()
    .prepare("SELECT * FROM users WHERE email = ?")
    .bind(email)
    .first<UserRow>();

  if (user && user.active && !user.email_verified_at) {
    if (!(await hasRecentAuthEmail(user.id, "email_confirmation"))) {
      try {
        await sendConfirmation(c, { id: user.id, email: user.email, name: user.name });
      } catch (error) {
        console.error("[auth] Falha ao reenviar confirmação:", error);
      }
    }
  }

  return c.json({ ok: true });
});

app.post("/api/auth/forgot-password", async (c) => {
  const data = await body(c);
  const email = asEmail(data.email);
  const user = await getDb()
    .prepare("SELECT * FROM users WHERE email = ?")
    .bind(email)
    .first<UserRow>();

  if (user && user.active && !(await hasRecentAuthEmail(user.id, "password_reset"))) {
    try {
      await sendPasswordReset(c, { id: user.id, email: user.email, name: user.name });
    } catch (error) {
      console.error("[auth] Falha ao enviar recuperação de senha:", error);
    }
  }

  return c.json({ ok: true });
});

app.post("/api/auth/reset-password", async (c) => {
  const data = await body(c);
  const token = asText(data.token, "Link inválido", 20, 200);
  const password = asPassword(data.password);
  const userId = await consumeAuthToken(token, "password_reset");
  if (!userId) fail("Link inválido ou expirado. Solicite uma nova recuperação de senha.");

  const db = getDb();
  const passwordHash = await hashPassword(password);
  const now = new Date().toISOString();
  await db.batch([
    db
      .prepare(
        "UPDATE users SET password_hash = ?, email_verified_at = COALESCE(email_verified_at, ?), updated_at = ? WHERE id = ?",
      )
      .bind(passwordHash, now, now, userId),
    db.prepare("DELETE FROM sessions WHERE user_id = ?").bind(userId),
  ]);

  const user = await findUserById(userId);
  if (!user || !user.active) fail("Não foi possível redefinir a senha desta conta.");

  await createSession(c, userId);
  return c.json({ ok: true, user: toUser(user) });
});

app.patch("/api/me", async (c) => {
  const user = await requireUser(c);
  const data = await body(c);
  const name = asText(data.name, "Nome", 2, 120);
  const phone = optionalText(data.phone, 40);
  const birthDate = optionalText(data.birth_date, 20);
  const address = optionalText(data.address, 300);
  const maritalStatus = optionalText(data.marital_status, 40);
  const childrenCount =
    data.children_count === null || data.children_count === undefined || data.children_count === ""
      ? null
      : Number(data.children_count);

  if (childrenCount !== null && (!Number.isInteger(childrenCount) || childrenCount < 0)) {
    fail("Quantidade de filhos inválida");
  }

  const now = new Date().toISOString();
  await getDb()
    .prepare(
      `UPDATE users
       SET name = ?, phone = ?, birth_date = ?, address = ?, marital_status = ?,
           children_count = ?, updated_at = ?
       WHERE id = ?`,
    )
    .bind(
      name,
      phone,
      birthDate,
      address,
      maritalStatus,
      childrenCount,
      now,
      user.id,
    )
    .run();

  const updated = await findUserById(user.id);
  return c.json({ ok: true, user: toUser(updated!) });
});

app.get("/api/requests", async (c) => {
  const user = await requireUser(c);
  const sql = isStaff(user)
    ? `SELECT r.*, u.name AS requester_name
       FROM requests r JOIN users u ON u.id = r.user_id
       ORDER BY r.updated_at DESC`
    : `SELECT r.*, u.name AS requester_name
       FROM requests r JOIN users u ON u.id = r.user_id
       WHERE r.user_id = ?
       ORDER BY r.updated_at DESC`;
  const statement = getDb().prepare(sql);
  const { results } = isStaff(user)
    ? await statement.all<RequestItem>()
    : await statement.bind(user.id).all<RequestItem>();

  return c.json({ requests: results });
});

app.post("/api/requests", async (c) => {
  const user = await requireUser(c);
  const data = await body(c);
  const kind = asText(data.kind, "Tipo", 2, 60);
  const subject = asText(data.subject, "Assunto", 3, 120);
  const description = asText(data.description, "Descrição", 5, 2000);
  const id = crypto.randomUUID();
  const now = new Date().toISOString();

  await getDb()
    .prepare(
      "INSERT INTO requests (id, user_id, kind, subject, description, status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, 'open', ?, ?)",
    )
    .bind(id, user.id, kind, subject, description, now, now)
    .run();

  return c.json({
    ok: true,
    request: {
      id,
      user_id: user.id,
      requester_name: user.name,
      kind,
      subject,
      description,
      status: "open",
      created_at: now,
      updated_at: now,
    } satisfies RequestItem,
  });
});

async function loadRequest(
  id: string,
  user: User,
): Promise<RequestItem & { messages: RequestMessage[] }> {
  const db = getDb();
  const request = await db
    .prepare(
      `SELECT r.*, u.name AS requester_name
       FROM requests r JOIN users u ON u.id = r.user_id
       WHERE r.id = ?`,
    )
    .bind(id)
    .first<RequestItem>();

  if (!request) fail("Solicitação não encontrada", 404);
  if (request.user_id !== user.id && !isStaff(user)) fail("Acesso negado", 403);

  const { results } = await db
    .prepare(
      `SELECT m.*, u.name AS author_name
       FROM request_messages m LEFT JOIN users u ON u.id = m.author_id
       WHERE m.request_id = ?
       ORDER BY m.created_at ASC`,
    )
    .bind(id)
    .all<RequestMessage>();

  const messages = results
    .map((row) => ({ ...row, internal: Boolean(row.internal) }))
    .filter((message) => isStaff(user) || !message.internal);

  return { ...request, messages };
}

app.get("/api/requests/:id", async (c) => {
  const user = await requireUser(c);
  const request = await loadRequest(c.req.param("id"), user);
  return c.json({ request });
});

app.post("/api/requests/:id/messages", async (c) => {
  const user = await requireUser(c);
  const data = await body(c);
  const text = asText(data.body, "Mensagem", 1, 2000);
  const internal = Boolean(data.internal);

  if (internal && !isStaff(user)) fail("Acesso negado", 403);

  const request = await loadRequest(c.req.param("id"), user);
  if (request.status === "done" || request.status === "cancelled") {
    fail("Esta solicitação está encerrada.");
  }

  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  const db = getDb();
  await db.batch([
    db
      .prepare(
        "INSERT INTO request_messages (id, request_id, author_id, body, internal, created_at) VALUES (?, ?, ?, ?, ?, ?)",
      )
      .bind(id, request.id, user.id, text, internal ? 1 : 0, now),
    db.prepare("UPDATE requests SET updated_at = ? WHERE id = ?").bind(now, request.id),
  ]);

  return c.json({
    ok: true,
    message: {
      id,
      request_id: request.id,
      author_id: user.id,
      author_name: user.name,
      body: text,
      internal,
      created_at: now,
    } satisfies RequestMessage,
  });
});

const STATUSES: RequestStatus[] = ["open", "in_progress", "done", "cancelled"];

app.patch("/api/requests/:id", async (c) => {
  const user = await requireUser(c);
  const data = await body(c);
  const status = data.status;
  if (typeof status !== "string" || !STATUSES.includes(status as RequestStatus)) {
    fail("Status inválido");
  }

  const request = await loadRequest(c.req.param("id"), user);
  if (!isStaff(user)) {
    if (request.user_id !== user.id || status !== "cancelled") fail("Acesso negado", 403);
  }

  await getDb()
    .prepare("UPDATE requests SET status = ?, updated_at = ? WHERE id = ?")
    .bind(status, new Date().toISOString(), request.id)
    .run();

  return c.json({ ok: true, status });
});

app.all("/api/*", (c) => c.json({ ok: false, error: "Rota não encontrada" }, 404));

export default app;
