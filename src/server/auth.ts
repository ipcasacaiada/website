import { createServerFn } from "@tanstack/react-start";
import {
  deleteCookie,
  getCookie,
  getRequestProtocol,
  setCookie,
} from "@tanstack/react-start/server";
import { z } from "zod";
import type { AppRole, AuthResult, AuthSession, Profile } from "@/lib/auth-types";
import { getDb } from "./db";

const SESSION_COOKIE = "ipcc_session";
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 30;
const PASSWORD_ITERATIONS = 210_000;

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

const signUpSchema = z.object({
  fullName: z.string().trim().min(2, "Nome muito curto").max(120),
  email: emailSchema,
  password: z
    .string()
    .min(8, "Senha deve ter ao menos 8 caracteres")
    .max(128)
    .regex(/[a-z]/, "A senha deve conter letras minúsculas")
    .regex(/[A-Z]/, "A senha deve conter letras maiúsculas")
    .regex(/[0-9]/, "A senha deve conter números"),
});

const ROLE_MAP: Record<string, AppRole> = {
  admin: "admin",
  pastor: "pastor",
  elder: "presbitero",
  deacon: "diacono",
  communication: "comunicacao",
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
}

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
    .prepare("SELECT id, email, active FROM users WHERE id = ?")
    .bind(userId)
    .first<{ id: string; email: string; active: number }>();
  if (!user || !user.active) return null;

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

async function loadSession(): Promise<AuthSession | null> {
  const token = getCookie(SESSION_COOKIE);
  if (!token) return null;

  const db = getDb();
  const tokenHash = await sha256Hex(token);
  const session = await db
    .prepare("SELECT user_id, expires_at FROM sessions WHERE token_hash = ?")
    .bind(tokenHash)
    .first<SessionRow>();

  if (!session) return null;

  if (session.expires_at <= Date.now()) {
    await db.prepare("DELETE FROM sessions WHERE token_hash = ?").bind(tokenHash).run();
    deleteCookie(SESSION_COOKIE, { path: "/" });
    return null;
  }

  return buildSession(session.user_id);
}

export const getSession = createServerFn({ method: "GET" }).handler(
  async (): Promise<AuthSession | null> => loadSession(),
);

export const signIn = createServerFn({ method: "POST" })
  .validator((data: unknown) => signInSchema.parse(data))
  .handler(async ({ data }): Promise<AuthResult> => {
    const db = getDb();
    const user = await db
      .prepare("SELECT id, email, password_hash, active FROM users WHERE email = ?")
      .bind(data.email)
      .first<UserRow>();

    if (!user || !(await verifyPassword(data.password, user.password_hash))) {
      return { ok: false, error: "E-mail ou senha incorretos" };
    }

    if (!user.active) {
      return { ok: false, error: "Conta inativa. Procure a secretaria da igreja." };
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
  .handler(async ({ data }): Promise<AuthResult> => {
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

    await createSession(userId);
    const session = await buildSession(userId);

    if (!session) {
      return { ok: false, error: "Não foi possível concluir o cadastro" };
    }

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
