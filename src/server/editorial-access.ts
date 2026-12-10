import { env } from "cloudflare:workers";
import { readActiveSession } from "./auth";
import { getDb } from "./db";
import {
  checkBulletinEditorAccess,
  checkPastoralEditorAccess,
  type PastoralEditorialCapabilities,
} from "./editorial-mfa/core";

export interface BulletinEditorIdentity {
  userId: string;
}

export interface PastoralEditorIdentity {
  userId: string;
  capabilities: PastoralEditorialCapabilities;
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

/**
 * Contrato server-side para proteger qualquer leitura ou escrita editorial de devocionais/estudos.
 * Revalida no D1: sessão ativa, conta/perfil ativos, e-mail verificado, papel pastoral mínimo
 * compatível (`admin`, `pastor`, ou `elder` restrito aos próprios rascunhos — nunca `communication`),
 * chave de cifragem configurada e confirmação TOTP vigente para a sessão atual.
 *
 * Retorna `{ userId, capabilities }` ou lança `Response` 401/403 (nega por padrão).
 */
export async function requirePastoralEditor(): Promise<PastoralEditorIdentity> {
  const session = await readActiveSession();
  const result = await checkPastoralEditorAccess(getDb(), session, getEditorialMfaEncryptionKey());

  if (!result.ok) {
    throw unauthorizedResponse(result.status, result.code, result.message);
  }

  return { userId: result.userId, capabilities: result.capabilities };
}
