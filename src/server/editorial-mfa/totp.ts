const BASE32_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
const BASE32_LOOKUP: Record<string, number> = Object.fromEntries(
  Array.from(BASE32_ALPHABET).map((char, index) => [char, index]),
);

export const TOTP_SECRET_BYTES = 20;
export const TOTP_DIGITS = 6;
export const TOTP_PERIOD_SECONDS = 30;
export const TOTP_WINDOW_STEPS = 1;

export function generateTotpSecret(length = TOTP_SECRET_BYTES): Uint8Array<ArrayBuffer> {
  return crypto.getRandomValues(new Uint8Array(length));
}

export function encodeBase32(bytes: Uint8Array): string {
  let bits = 0;
  let value = 0;
  let output = "";

  for (const byte of bytes) {
    value = (value << 8) | byte;
    bits += 8;

    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }

  if (bits > 0) {
    output += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  }

  return output;
}

export function decodeBase32(rawValue: string): Uint8Array<ArrayBuffer> {
  const normalized = rawValue
    .replace(/[\s-]+/g, "")
    .replace(/=+$/g, "")
    .toUpperCase();
  if (normalized.length === 0) {
    throw new Error("Segredo Base32 inválido.");
  }

  let bits = 0;
  let value = 0;
  const output: number[] = [];

  for (const char of normalized) {
    const digit = BASE32_LOOKUP[char];
    if (digit === undefined) {
      throw new Error("Segredo Base32 inválido.");
    }

    value = (value << 5) | digit;
    bits += 5;

    if (bits >= 8) {
      output.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }

  if (bits > 0 && (value & ((1 << bits) - 1)) !== 0) {
    throw new Error("Segredo Base32 inválido.");
  }

  return new Uint8Array(output);
}

function constantTimeEqualStrings(left: string, right: string): boolean {
  if (left.length !== right.length) return false;
  let diff = 0;
  for (let index = 0; index < left.length; index += 1) {
    diff |= left.charCodeAt(index) ^ right.charCodeAt(index);
  }
  return diff === 0;
}

export function getTotpStep(timestampMs: number, periodSeconds = TOTP_PERIOD_SECONDS): number {
  return Math.floor(timestampMs / 1000 / periodSeconds);
}

export async function generateHotp(
  secret: Uint8Array<ArrayBuffer>,
  counter: number,
  digits = TOTP_DIGITS,
): Promise<string> {
  if (!Number.isSafeInteger(counter) || counter < 0) {
    throw new Error("Contador TOTP inválido.");
  }

  const counterBuffer = new ArrayBuffer(8);
  const view = new DataView(counterBuffer);
  view.setBigUint64(0, BigInt(counter), false);

  const key = await crypto.subtle.importKey("raw", secret, { name: "HMAC", hash: "SHA-1" }, false, [
    "sign",
  ]);
  const signature = new Uint8Array(await crypto.subtle.sign("HMAC", key, counterBuffer));

  const offset = signature[signature.length - 1] & 0x0f;
  const binary =
    ((signature[offset] & 0x7f) << 24) |
    ((signature[offset + 1] & 0xff) << 16) |
    ((signature[offset + 2] & 0xff) << 8) |
    (signature[offset + 3] & 0xff);

  const modulo = 10 ** digits;
  return (binary % modulo).toString().padStart(digits, "0");
}

export async function generateTotp(
  secret: Uint8Array<ArrayBuffer>,
  timestampMs = Date.now(),
  periodSeconds = TOTP_PERIOD_SECONDS,
  digits = TOTP_DIGITS,
): Promise<{ code: string; step: number }> {
  const step = getTotpStep(timestampMs, periodSeconds);
  const code = await generateHotp(secret, step, digits);
  return { code, step };
}

export interface VerifyTotpOptions {
  nowMs?: number;
  periodSeconds?: number;
  digits?: number;
  window?: number;
}

export type VerifyTotpResult =
  { valid: true; matchedStep: number } | { valid: false; matchedStep: null };

export async function verifyTotp(
  secret: Uint8Array<ArrayBuffer>,
  rawCode: string,
  options: VerifyTotpOptions = {},
): Promise<VerifyTotpResult> {
  const digits = options.digits ?? TOTP_DIGITS;
  const periodSeconds = options.periodSeconds ?? TOTP_PERIOD_SECONDS;
  const window = options.window ?? TOTP_WINDOW_STEPS;
  const nowMs = options.nowMs ?? Date.now();

  const normalized = rawCode.replace(/\s+/g, "");
  if (!new RegExp(`^\\d{${digits}}$`).test(normalized)) {
    return { valid: false, matchedStep: null };
  }

  const currentStep = getTotpStep(nowMs, periodSeconds);
  let matchedStep: number | null = null;

  for (let offset = -window; offset <= window; offset += 1) {
    const candidateStep = currentStep + offset;
    if (candidateStep < 0) continue;
    const expected = await generateHotp(secret, candidateStep, digits);
    if (constantTimeEqualStrings(normalized, expected)) {
      matchedStep = candidateStep;
    }
  }

  if (matchedStep === null) {
    return { valid: false, matchedStep: null };
  }

  return { valid: true, matchedStep };
}

export function buildOtpAuthUri(params: {
  issuer: string;
  accountName: string;
  secretBase32: string;
  periodSeconds?: number;
  digits?: number;
}): string {
  const issuer = params.issuer.trim();
  const accountName = params.accountName.trim();
  const period = params.periodSeconds ?? TOTP_PERIOD_SECONDS;
  const digits = params.digits ?? TOTP_DIGITS;

  const label = `${encodeURIComponent(issuer)}:${encodeURIComponent(accountName)}`;
  const query = new URLSearchParams({
    secret: params.secretBase32,
    issuer,
    algorithm: "SHA1",
    digits: String(digits),
    period: String(period),
  });

  return `otpauth://totp/${label}?${query.toString()}`;
}
