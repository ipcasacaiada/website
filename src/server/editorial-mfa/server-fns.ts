import { createServerFn } from "@tanstack/react-start";
import { setResponseHeader } from "@tanstack/react-start/server";
import { env } from "cloudflare:workers";
import { z } from "zod";
import { readActiveSession } from "../auth";
import { getDb } from "../db";
import {
  getEditorialMfaStatus,
  startEditorialMfaEnrollment,
  verifyEditorialMfa,
  type EditorialMfaEnrollmentResult,
  type EditorialMfaScope,
  type EditorialMfaStatus,
  type EditorialMfaVerifyResult,
} from "./core";

const scopeSchema = z.enum(["bulletins", "pastoral"]);

const optionalScopeInputSchema = z
  .object({
    scope: scopeSchema.optional(),
  })
  .optional()
  .transform((value): { scope: EditorialMfaScope } => ({
    scope: value?.scope ?? "bulletins",
  }));

const verifyCodeSchema = z.object({
  code: z
    .string()
    .transform((value) => value.replace(/\s+/g, ""))
    .refine((value) => /^\d{6}$/.test(value), {
      message: "Informe o código de 6 dígitos do autenticador.",
    }),
  scope: scopeSchema.optional().default("bulletins"),
});

function setNoStore(): void {
  setResponseHeader("Cache-Control", "no-store");
}

function getEncryptionKey(): string | undefined {
  return env.EDITORIAL_MFA_ENCRYPTION_KEY;
}

export const getEditorialMfaState = createServerFn({ method: "GET" })
  .validator((data: unknown) => optionalScopeInputSchema.parse(data))
  .handler(async ({ data }): Promise<EditorialMfaStatus> => {
    setNoStore();
    const session = await readActiveSession();
    return getEditorialMfaStatus(getDb(), session, getEncryptionKey(), Date.now(), data.scope);
  });

export const beginEditorialMfaEnrollment = createServerFn({ method: "POST" })
  .validator((data: unknown) => optionalScopeInputSchema.parse(data))
  .handler(async ({ data }): Promise<EditorialMfaEnrollmentResult> => {
    setNoStore();
    const session = await readActiveSession();
    return startEditorialMfaEnrollment(
      getDb(),
      session,
      getEncryptionKey(),
      Date.now(),
      data.scope,
    );
  });

export const verifyEditorialMfaCode = createServerFn({ method: "POST" })
  .validator((data: unknown) => verifyCodeSchema.parse(data))
  .handler(async ({ data }): Promise<EditorialMfaVerifyResult> => {
    setNoStore();
    const session = await readActiveSession();
    return verifyEditorialMfa(
      getDb(),
      session,
      getEncryptionKey(),
      data.code,
      Date.now(),
      data.scope,
    );
  });
