import { env } from "cloudflare:workers";
import { readActiveSession } from "./auth";
import { getDb } from "./db";
import { checkBulletinEditorAccess } from "./editorial-mfa/core";

export interface BulletinEditorIdentity {
  userId: string;
}

function getEditorialMfaEncryptionKey(): string | undefined {
  return env.EDITORIAL_MFA_ENCRYPTION_KEY;
}

function unauthorizedResponse(status: 401 | 403, code: string, error: string): Response {
  return new Response(JSON.stringify({ error, code }), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
    },
  });
}

/**
 * Contrato server-side para proteger qualquer leitura ou escrita editorial de boletins.
 * Revalida no D1: sessão ativa, conta/perfil ativos, e-mail verificado, papel institucional
 * mínimo compatível (`admin`, `pastor`, ou `communication` com designação ativa em
 * `editorial_assignments` para `section = 'institucional'`), chave de cifragem configurada
 * e confirmação TOTP vigente para a sessão atual.
 *
 * Retorna `{ userId }` ou lança `Response` 401/403 (nega por padrão).
 */
export async function requireBulletinEditor(): Promise<BulletinEditorIdentity> {
  const session = await readActiveSession();
  const result = await checkBulletinEditorAccess(getDb(), session, getEditorialMfaEncryptionKey());

  if (!result.ok) {
    throw unauthorizedResponse(result.status, result.code, result.message);
  }

  return { userId: result.userId };
}
