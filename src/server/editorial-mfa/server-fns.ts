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
  type EditorialMfaStatus,
  type EditorialMfaVerifyResult,
} from "./core";

const verifyCodeSchema = z.object({
  code: z
    .string()
    .transform((value) => value.replace(/\s+/g, ""))
    .refine((value) => /^\d{6}$/.test(value), {
      message: "Informe o código de 6 dígitos do autenticador.",
    }),
});

function setNoStore(): void {
  setResponseHeader("Cache-Control", "no-store");
}

function getEncryptionKey(): string | undefined {
  return env.EDITORIAL_MFA_ENCRYPTION_KEY;
}

export const getEditorialMfaState = createServerFn({ method: "GET" }).handler(
  async (): Promise<EditorialMfaStatus> => {
    setNoStore();
    const session = await readActiveSession();
    return getEditorialMfaStatus(getDb(), session, getEncryptionKey());
  },
);

export const beginEditorialMfaEnrollment = createServerFn({ method: "POST" }).handler(
  async (): Promise<EditorialMfaEnrollmentResult> => {
    setNoStore();
    const session = await readActiveSession();
    return startEditorialMfaEnrollment(getDb(), session, getEncryptionKey());
  },
);

export const verifyEditorialMfaCode = createServerFn({ method: "POST" })
  .validator((data: unknown) => verifyCodeSchema.parse(data))
  .handler(async ({ data }): Promise<EditorialMfaVerifyResult> => {
    setNoStore();
    const session = await readActiveSession();
    return verifyEditorialMfa(getDb(), session, getEncryptionKey(), data.code);
  });
