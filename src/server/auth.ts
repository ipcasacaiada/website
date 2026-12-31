import { env } from "cloudflare:workers";
import type { Context } from "hono";
import { deleteCookie, getCookie, setCookie } from "hono/cookie";
import type { Role, User } from "@/shared/types";
import { sendConfirmationEmail, sendPasswordResetEmail } from "./email";

export const SESSION_COOKIE = "ipcc_session";
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 30;
const EMAIL_CONFIRMATION_TTL_SECONDS = 60 * 60 * 24;
const PASSWORD_RESET_TTL_SECONDS = 60 * 60;
const AUTH_EMAIL_COOLDOWN_SECONDS = 60;
const PASSWORD_ITERATIONS = 210_000;

export type TokenPurpose = "email_confirmation" | "password_reset";

export interface UserRow {
  id: string;
  email: string;
  password_hash: string;
  name: string;
  role: Role;
  phone: string | null;
  birth_date: string | null;
  address: string | null;
  marital_status: string | null;
  children_count: number | null;
  email_verified_at: string | null;
  active: number;
  created_at: string;
}

export function getDb(): D1Database {
  return env.DB;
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

export async function hashPassword(password: string): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(password),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", salt, iterations: PASSWORD_ITERATIONS },
    key,
    256,
  );
  return `pbkdf2$${PASSWORD_ITERATIONS}$${toBase64(salt)}$${toBase64(new Uint8Array(bits))}`;
}

export async function verifyPassword(password: string, storedHash: string): Promise<boolean> {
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
    { name: "PBKDF2", hash: "SHA-256", salt: fromBase64(salt), iterations: Number(iterations) },
    key,
    256,
  );
  return constantTimeEqual(new Uint8Array(bits), fromBase64(expected));
}

export async function sha256Hex(value: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

export function randomToken(): string {
  return toBase64Url(crypto.getRandomValues(new Uint8Array(32)));
}

export function toUser(row: UserRow): User {
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    role: row.role,
    phone: row.phone,
    birth_date: row.birth_date,
    address: row.address,
    marital_status: row.marital_status,
    children_count: row.children_count,
    created_at: row.created_at,
  };
}

export async function createSession(c: Context, userId: string): Promise<void> {
  const db = getDb();
  const token = randomToken();
  const tokenHash = await sha256Hex(token);
  const expiresAt = Date.now() + SESSION_TTL_SECONDS * 1000;

  await db.batch([
    db.prepare("DELETE FROM sessions WHERE expires_at <= ?").bind(Date.now()),
    db
      .prepare("INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)")
      .bind(tokenHash, userId, expiresAt),
  ]);

  setCookie(c, SESSION_COOKIE, token, {
    httpOnly: true,
    secure: new URL(c.req.url).protocol === "https:",
    sameSite: "Lax",
    path: "/",
    maxAge: SESSION_TTL_SECONDS,
  });
}

export async function destroySession(c: Context): Promise<void> {
  const token = getCookie(c, SESSION_COOKIE);
  if (token) {
    await getDb()
      .prepare("DELETE FROM sessions WHERE token_hash = ?")
      .bind(await sha256Hex(token))
      .run();
  }
  deleteCookie(c, SESSION_COOKIE, { path: "/" });
}

export async function getSessionUser(c: Context): Promise<User | null> {
  const token = getCookie(c, SESSION_COOKIE);
  if (!token) return null;

  const db = getDb();
  const tokenHash = await sha256Hex(token);
  const row = await db
    .prepare(
      `SELECT u.*, s.expires_at
       FROM sessions s JOIN users u ON u.id = s.user_id
       WHERE s.token_hash = ?`,
    )
    .bind(tokenHash)
    .first<UserRow & { expires_at: number }>();

  if (!row) return null;

  if (row.expires_at <= Date.now()) {
    await db.prepare("DELETE FROM sessions WHERE token_hash = ?").bind(tokenHash).run();
    deleteCookie(c, SESSION_COOKIE, { path: "/" });
    return null;
  }

  if (!row.active || !row.email_verified_at) return null;
  return toUser(row);
}

export async function issueAuthToken(
  userId: string,
  purpose: TokenPurpose,
  ttlSeconds: number,
): Promise<string> {
  const db = getDb();
  const token = randomToken();
  const tokenHash = await sha256Hex(token);
  const now = Date.now();

  await db.batch([
    db.prepare("DELETE FROM auth_tokens WHERE expires_at <= ?").bind(now),
    db
      .prepare("DELETE FROM auth_tokens WHERE user_id = ? AND purpose = ?")
      .bind(userId, purpose),
    db
      .prepare(
        "INSERT INTO auth_tokens (token_hash, user_id, purpose, expires_at, created_at) VALUES (?, ?, ?, ?, ?)",
      )
      .bind(tokenHash, userId, purpose, now + ttlSeconds * 1000, now),
  ]);

  return token;
}

export async function hasRecentAuthEmail(userId: string, purpose: TokenPurpose): Promise<boolean> {
  const row = await getDb()
    .prepare(
      "SELECT created_at FROM auth_tokens WHERE user_id = ? AND purpose = ? ORDER BY created_at DESC LIMIT 1",
    )
    .bind(userId, purpose)
    .first<{ created_at: number }>();

  return row ? Date.now() - row.created_at < AUTH_EMAIL_COOLDOWN_SECONDS * 1000 : false;
}

export async function consumeAuthToken(token: string, purpose: TokenPurpose): Promise<string | null> {
  const db = getDb();
  const tokenHash = await sha256Hex(token);
  const row = await db
    .prepare(
      "SELECT user_id FROM auth_tokens WHERE token_hash = ? AND purpose = ? AND expires_at > ?",
    )
    .bind(tokenHash, purpose, Date.now())
    .first<{ user_id: string }>();

  if (!row) return null;
  await db.prepare("DELETE FROM auth_tokens WHERE token_hash = ?").bind(tokenHash).run();
  return row.user_id;
}

export function authLink(c: Context, path: string, token: string): string {
  const url = new URL(path, new URL(c.req.url).origin);
  url.searchParams.set("token", token);
  return url.toString();
}

export async function sendConfirmation(
  c: Context,
  user: { id: string; email: string; name: string },
): Promise<void> {
  const token = await issueAuthToken(
    user.id,
    "email_confirmation",
    EMAIL_CONFIRMATION_TTL_SECONDS,
  );
  await sendConfirmationEmail({
    to: user.email,
    name: user.name,
    url: authLink(c, "/confirmar-email", token),
  });
}

export async function sendPasswordReset(
  c: Context,
  user: { id: string; email: string; name: string },
): Promise<void> {
  const token = await issueAuthToken(user.id, "password_reset", PASSWORD_RESET_TTL_SECONDS);
  await sendPasswordResetEmail({
    to: user.email,
    name: user.name,
    url: authLink(c, "/redefinir-senha", token),
  });
}
