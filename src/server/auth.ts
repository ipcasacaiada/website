import { createServerFn, createServerOnlyFn } from "@tanstack/react-start";
import {
  deleteCookie,
  getCookie,
  getRequestProtocol,
  getRequestUrl,
  setCookie,
} from "@tanstack/react-start/server";
import { z } from "zod";
import type {
  ActionResult,
  AppRole,
  AuthResult,
  AuthSession,
  Profile,
  SignUpResult,
} from "@/lib/auth-types";
import { getDb } from "./db";
import { sendConfirmationEmail, sendPasswordResetEmail } from "./email";

const SESSION_COOKIE = "ipcc_session";
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 30;
const EMAIL_CONFIRMATION_TTL_SECONDS = 60 * 60 * 24;
const PASSWORD_RESET_TTL_SECONDS = 60 * 60;
const AUTH_EMAIL_COOLDOWN_SECONDS = 60;
const PASSWORD_ITERATIONS = 210_000;
const PASSWORD_MESSAGE = "Senha deve ter ao menos 8 caracteres";

const emailSchema = z
  .string()
  .trim()
  .email({ message: "E-mail inválido" })
  .max(255)
  .transform((value) => value.toLowerCase());

const signInSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, "Informe a senha").max(128),
});

const passwordSchema = z
  .string()
  .min(8, PASSWORD_MESSAGE)
  .max(128)
  .regex(/[a-z]/, "A senha deve conter letras minúsculas")
  .regex(/[A-Z]/, "A senha deve conter letras maiúsculas")
  .regex(/[0-9]/, "A senha deve conter números");

const signUpSchema = z.object({
  fullName: z.string().trim().min(2, "Nome muito curto").max(120),
  email: emailSchema,
  password: passwordSchema,
});

const emailOnlySchema = z.object({ email: emailSchema });

const tokenSchema = z.object({
  token: z.string().trim().min(20, "Link inválido").max(200),
});

const resetPasswordSchema = z.object({
  token: z.string().trim().min(20, "Link inválido").max(200),
  password: passwordSchema,
});

const ROLE_MAP: Record<string, AppRole> = {
  admin: "admin",
  pastor: "pastor",
  elder: "presbitero",
  deacon: "diacono",
  communication: "comunicacao",
  secretary: "secretaria",
  ministry_leader: "lider_ministerio",
  small_group_leader: "lider_pg",
  mission_leader: "responsavel_missao",
  member: "membro",
  visitor: "visitante",
};

interface UserRow {
  id: string;
  email: string;
  password_hash: string;
  active: number;
  email_verified_at: string | null;
}

interface AuthTokenRow {
  user_id: string;
}

type AuthTokenPurpose = "email_confirmation" | "password_reset";

interface ProfileRow {
  id: string;
  congregation_id: string | null;
  full_name: string;
  email: string;
  phone: string | null;
  birth_date: string | null;
  full_address: string | null;
  marital_status: string | null;
  has_children: number | null;
  children_count: number | null;
  avatar_path: string | null;
  membership_status: Profile["membership_status"];
  active: number;
  created_at: string;
  updated_at: string;
}

interface SessionRow {
  user_id: string;
  expires_at: number;
}

interface RoleRow {
  role: string;
}

function toBase64(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

function toBase64Url(bytes: Uint8Array): string {
  return toBase64(bytes).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64(value: string): Uint8Array<ArrayBuffer> {
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return bytes;
}

function constantTimeEqual(left: Uint8Array, right: Uint8Array): boolean {
  if (left.length !== right.length) return false;
  let difference = 0;
  for (let index = 0; index < left.length; index += 1) {
    difference |= left[index] ^ right[index];
  }
  return difference === 0;
}

async function hashPassword(password: string): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(password),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  const bits = await crypto.subtle.deriveBits(
    {
      name: "PBKDF2",
      hash: "SHA-256",
      salt,
      iterations: PASSWORD_ITERATIONS,
    },
    key,
    256,
  );

  return `pbkdf2$${PASSWORD_ITERATIONS}$${toBase64(salt)}$${toBase64(new Uint8Array(bits))}`;
}

async function verifyPassword(password: string, storedHash: string): Promise<boolean> {
  const [scheme, iterations, salt, expected] = storedHash.split("$");
  if (scheme !== "pbkdf2" || !iterations || !salt || !expected) return false;

  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(password),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  const bits = await crypto.subtle.deriveBits(
    {
      name: "PBKDF2",
      hash: "SHA-256",
      salt: fromBase64(salt),
      iterations: Number(iterations),
    },
    key,
    256,
  );

  return constantTimeEqual(new Uint8Array(bits), fromBase64(expected));
}

async function sha256Hex(value: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

function randomToken(): string {
  return toBase64Url(crypto.getRandomValues(new Uint8Array(32)));
}

function appOrigin(): string {
  return getRequestUrl().origin;
}

function authLink(path: string, token: string): string {
  const url = new URL(path, appOrigin());
  url.searchParams.set("token", token);
  return url.toString();
}

async function issueAuthToken(
  userId: string,
  purpose: AuthTokenPurpose,
  ttlSeconds: number,
): Promise<string> {
  const db = getDb();
  const token = randomToken();
  const tokenHash = await sha256Hex(token);
  const now = Date.now();

  await db.batch([
    db.prepare("DELETE FROM auth_tokens WHERE expires_at <= ?").bind(now),
    db
      .prepare(
        "UPDATE auth_tokens SET consumed_at = ? WHERE user_id = ? AND purpose = ? AND consumed_at IS NULL",
      )
      .bind(new Date(now).toISOString(), userId, purpose),
    db
      .prepare(
        "INSERT INTO auth_tokens (token_hash, user_id, purpose, expires_at, created_at) VALUES (?, ?, ?, ?, ?)",
      )
      .bind(tokenHash, userId, purpose, now + ttlSeconds * 1000, now),
  ]);

  return token;
}

async function hasRecentAuthEmail(userId: string, purpose: AuthTokenPurpose): Promise<boolean> {
  const row = await getDb()
    .prepare(
      "SELECT created_at FROM auth_tokens WHERE user_id = ? AND purpose = ? ORDER BY created_at DESC LIMIT 1",
    )
    .bind(userId, purpose)
    .first<{ created_at: number }>();

  return row ? Date.now() - row.created_at < AUTH_EMAIL_COOLDOWN_SECONDS * 1000 : false;
}

async function consumeAuthToken(token: string, purpose: AuthTokenPurpose): Promise<string | null> {
  const db = getDb();
  const tokenHash = await sha256Hex(token);
  const now = Date.now();

  const result = await db
    .prepare(
      "UPDATE auth_tokens SET consumed_at = ? WHERE token_hash = ? AND purpose = ? AND consumed_at IS NULL AND expires_at > ?",
    )
    .bind(new Date(now).toISOString(), tokenHash, purpose, now)
    .run();

  if (!result.meta.changes) return null;

  const row = await db
    .prepare("SELECT user_id FROM auth_tokens WHERE token_hash = ?")
    .bind(tokenHash)
    .first<AuthTokenRow>();

  return row?.user_id ?? null;
}

async function sendConfirmation(user: {
  id: string;
  email: string;
  full_name: string;
}): Promise<void> {
  const token = await issueAuthToken(user.id, "email_confirmation", EMAIL_CONFIRMATION_TTL_SECONDS);

  await sendConfirmationEmail({
    to: user.email,
    name: user.full_name,
    url: authLink("/confirmar-email", token),
  });
}

async function sendPasswordReset(user: {
  id: string;
  email: string;
  full_name: string;
}): Promise<void> {
  const token = await issueAuthToken(user.id, "password_reset", PASSWORD_RESET_TTL_SECONDS);

  await sendPasswordResetEmail({
    to: user.email,
    name: user.full_name,
    url: authLink("/redefinir-senha", token),
  });
}

function mapProfile(row: ProfileRow): Profile {
  return {
    id: row.id,
    congregation_id: row.congregation_id,
    full_name: row.full_name,
    email: row.email,
    phone: row.phone,
    birth_date: row.birth_date,
    full_address: row.full_address,
    marital_status: row.marital_status,
    has_children: row.has_children === null ? null : Boolean(row.has_children),
    children_count: row.children_count,
    avatar_path: row.avatar_path,
    membership_status: row.membership_status,
    active: Boolean(row.active),
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

function mapRoles(roleNames: string[], membershipStatus: Profile["membership_status"]): AppRole[] {
  const roles = new Set<AppRole>();

  for (const roleName of roleNames) {
    const role = ROLE_MAP[roleName];
    if (role) roles.add(role);
  }

  if (membershipStatus === "member") roles.add("membro");
  if (roles.size === 0) roles.add("visitante");

  return Array.from(roles);
}

async function buildSession(userId: string): Promise<AuthSession | null> {
  const db = getDb();

  const user = await db
    .prepare("SELECT id, email, active, email_verified_at FROM users WHERE id = ?")
    .bind(userId)
    .first<{ id: string; email: string; active: number; email_verified_at: string | null }>();
  if (!user || !user.active || !user.email_verified_at) return null;

  const profile = await db
    .prepare("SELECT * FROM profiles WHERE id = ?")
    .bind(userId)
    .first<ProfileRow>();
  if (!profile || !profile.active) return null;

  const { results: roleRows } = await db
    .prepare("SELECT role FROM user_roles WHERE user_id = ? AND active = 1")
    .bind(userId)
    .all<RoleRow>();

  return {
    user: { id: user.id, email: user.email },
    profile: mapProfile(profile),
    roles: mapRoles(
      roleRows.map((row) => row.role),
      profile.membership_status,
    ),
  };
}

async function createSession(userId: string): Promise<void> {
  const db = getDb();
  const token = randomToken();
  const tokenHash = await sha256Hex(token);
  const expiresAt = Date.now() + SESSION_TTL_SECONDS * 1000;

  await db.prepare("DELETE FROM sessions WHERE expires_at <= ?").bind(Date.now()).run();
  await db
    .prepare("INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)")
    .bind(tokenHash, userId, expiresAt)
    .run();

  setCookie(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: getRequestProtocol() === "https",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_TTL_SECONDS,
  });
}

export interface ActiveSessionContext {
  tokenHash: string;
  userId: string;
  email: string;
  expiresAt: number;
}

export const readActiveSession = createServerOnlyFn(
  async (): Promise<ActiveSessionContext | null> => {
    const token = getCookie(SESSION_COOKIE);
    if (!token) return null;

    const db = getDb();
    const tokenHash = await sha256Hex(token);
    const now = Date.now();
    const session = await db
      .prepare("SELECT user_id, expires_at FROM sessions WHERE token_hash = ?")
      .bind(tokenHash)
      .first<SessionRow>();

    if (!session) return null;

    if (session.expires_at <= now) {
      await db.prepare("DELETE FROM sessions WHERE token_hash = ?").bind(tokenHash).run();
      deleteCookie(SESSION_COOKIE, { path: "/" });
      return null;
    }

    const user = await db
      .prepare(
        `SELECT u.id, u.email
       FROM users u
       JOIN profiles p ON p.id = u.id
       WHERE u.id = ?
         AND u.active = 1
         AND u.email_verified_at IS NOT NULL
         AND p.active = 1`,
      )
      .bind(session.user_id)
      .first<{ id: string; email: string }>();

    if (!user) return null;

    return {
      tokenHash,
      userId: user.id,
      email: user.email,
      expiresAt: session.expires_at,
    };
  },
);

async function loadSession(): Promise<AuthSession | null> {
  const activeSession = await readActiveSession();
  if (!activeSession) return null;
  return buildSession(activeSession.userId);
}

export const getSession = createServerFn({ method: "GET" }).handler(
  async (): Promise<AuthSession | null> => loadSession(),
);

export const signIn = createServerFn({ method: "POST" })
  .validator((data: unknown) => signInSchema.parse(data))
  .handler(async ({ data }): Promise<AuthResult> => {
    const db = getDb();
    const user = await db
      .prepare(
        "SELECT id, email, password_hash, active, email_verified_at FROM users WHERE email = ?",
      )
      .bind(data.email)
      .first<UserRow>();

    if (!user || !(await verifyPassword(data.password, user.password_hash))) {
      return { ok: false, error: "E-mail ou senha incorretos" };
    }

    if (!user.active) {
      return { ok: false, error: "Conta inativa. Procure a secretaria da igreja." };
    }

    if (!user.email_verified_at) {
      return {
        ok: false,
        error: "Confirme seu e-mail antes de entrar. Verifique sua caixa de entrada.",
      };
    }

    await createSession(user.id);
    const session = await buildSession(user.id);

    if (!session) {
      return { ok: false, error: "Conta inativa. Procure a secretaria da igreja." };
    }

    return { ok: true, session };
  });

export const signUp = createServerFn({ method: "POST" })
  .validator((data: unknown) => signUpSchema.parse(data))
  .handler(async ({ data }): Promise<SignUpResult> => {
    const db = getDb();
    const existing = await db
      .prepare("SELECT id FROM users WHERE email = ?")
      .bind(data.email)
      .first<{ id: string }>();

    if (existing) {
      return { ok: false, error: "Este e-mail já está cadastrado" };
    }

    const userId = crypto.randomUUID();
    const passwordHash = await hashPassword(data.password);
    const now = new Date().toISOString();

    try {
      await db.batch([
        db
          .prepare(
            "INSERT INTO users (id, email, password_hash, created_at, updated_at) VALUES (?, ?, ?, ?, ?)",
          )
          .bind(userId, data.email, passwordHash, now, now),
        db
          .prepare(
            "INSERT INTO profiles (id, email, full_name, membership_status, created_at, updated_at) VALUES (?, ?, ?, 'visitor', ?, ?)",
          )
          .bind(userId, data.email, data.fullName, now, now),
        db
          .prepare("INSERT INTO user_roles (id, user_id, role, active) VALUES (?, ?, 'visitor', 1)")
          .bind(crypto.randomUUID(), userId),
      ]);
    } catch (error) {
      if (error instanceof Error && /UNIQUE constraint failed: users\.email/i.test(error.message)) {
        return { ok: false, error: "Este e-mail já está cadastrado" };
      }
      throw error;
    }

    try {
      await sendConfirmation({
        id: userId,
        email: data.email,
        full_name: data.fullName,
      });
    } catch (error) {
      console.error("[auth] Falha ao enviar confirmação de e-mail:", error);
      await db.prepare("DELETE FROM users WHERE id = ?").bind(userId).run();
      return {
        ok: false,
        error: "Não foi possível enviar o e-mail de confirmação. Tente novamente em instantes.",
      };
    }

    return { ok: true, requiresEmailConfirmation: true };
  });

export const confirmEmail = createServerFn({ method: "POST" })
  .validator((data: unknown) => tokenSchema.parse(data))
  .handler(async ({ data }): Promise<AuthResult> => {
    const userId = await consumeAuthToken(data.token, "email_confirmation");

    if (!userId) {
      return {
        ok: false,
        error: "Link inválido ou expirado. Solicite um novo e-mail de confirmação.",
      };
    }

    const db = getDb();
    const now = new Date().toISOString();

    await db
      .prepare(
        "UPDATE users SET email_verified_at = ?, updated_at = ? WHERE id = ? AND email_verified_at IS NULL",
      )
      .bind(now, now, userId)
      .run();

    const session = await buildSession(userId);

    if (!session) {
      return {
        ok: false,
        error: "Não foi possível confirmar esta conta. Procure a secretaria da igreja.",
      };
    }

    await createSession(userId);
    return { ok: true, session };
  });

export const resendConfirmation = createServerFn({ method: "POST" })
  .validator((data: unknown) => emailOnlySchema.parse(data))
  .handler(async ({ data }): Promise<ActionResult> => {
    const user = await getDb()
      .prepare(
        `SELECT u.id, u.email, u.active, u.email_verified_at, p.full_name
         FROM users u
         LEFT JOIN profiles p ON p.id = u.id
         WHERE u.email = ?`,
      )
      .bind(data.email)
      .first<{
        id: string;
        email: string;
        active: number;
        email_verified_at: string | null;
        full_name: string | null;
      }>();

    if (!user || !user.active || user.email_verified_at) return { ok: true };
    if (await hasRecentAuthEmail(user.id, "email_confirmation")) return { ok: true };

    try {
      await sendConfirmation({
        id: user.id,
        email: user.email,
        full_name: user.full_name ?? user.email,
      });
    } catch (error) {
      console.error("[auth] Falha ao reenviar confirmação de e-mail:", error);
    }

    return { ok: true };
  });

export const requestPasswordReset = createServerFn({ method: "POST" })
  .validator((data: unknown) => emailOnlySchema.parse(data))
  .handler(async ({ data }): Promise<ActionResult> => {
    const user = await getDb()
      .prepare(
        `SELECT u.id, u.email, u.active, p.full_name
         FROM users u
         LEFT JOIN profiles p ON p.id = u.id
         WHERE u.email = ?`,
      )
      .bind(data.email)
      .first<{
        id: string;
        email: string;
        active: number;
        full_name: string | null;
      }>();

    if (!user || !user.active) return { ok: true };
    if (await hasRecentAuthEmail(user.id, "password_reset")) return { ok: true };

    try {
      await sendPasswordReset({
        id: user.id,
        email: user.email,
        full_name: user.full_name ?? user.email,
      });
    } catch (error) {
      console.error("[auth] Falha ao enviar recuperação de senha:", error);
    }

    return { ok: true };
  });

export const resetPassword = createServerFn({ method: "POST" })
  .validator((data: unknown) => resetPasswordSchema.parse(data))
  .handler(async ({ data }): Promise<AuthResult> => {
    const userId = await consumeAuthToken(data.token, "password_reset");

    if (!userId) {
      return {
        ok: false,
        error: "Link inválido ou expirado. Solicite uma nova recuperação de senha.",
      };
    }

    const db = getDb();
    const passwordHash = await hashPassword(data.password);
    const now = new Date().toISOString();

    await db.batch([
      db
        .prepare(
          "UPDATE users SET password_hash = ?, email_verified_at = COALESCE(email_verified_at, ?), updated_at = ? WHERE id = ?",
        )
        .bind(passwordHash, now, now, userId),
      db.prepare("DELETE FROM sessions WHERE user_id = ?").bind(userId),
    ]);

    const session = await buildSession(userId);

    if (!session) {
      return {
        ok: false,
        error: "Não foi possível redefinir a senha desta conta. Procure a secretaria da igreja.",
      };
    }

    await createSession(userId);
    return { ok: true, session };
  });

export const signOut = createServerFn({ method: "POST" }).handler(async () => {
  const token = getCookie(SESSION_COOKIE);

  if (token) {
    await getDb()
      .prepare("DELETE FROM sessions WHERE token_hash = ?")
      .bind(await sha256Hex(token))
      .run();
  }

  deleteCookie(SESSION_COOKIE, { path: "/" });
  return { ok: true as const };
});
