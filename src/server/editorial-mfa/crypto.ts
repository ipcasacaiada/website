const KEY_LENGTH_BYTES = 32;
const IV_LENGTH_BYTES = 12;
const MIN_DISTINCT_KEY_BYTES = 8;
const SECRET_ENCRYPTION_VERSION = 1;

export class EditorialMfaConfigError extends Error {
  constructor(message = "Chave de cifragem de MFA editorial ausente ou inválida.") {
    super(message);
    this.name = "EditorialMfaConfigError";
  }
}

export interface EncryptedTotpSecret {
  ciphertext: string;
  iv: string;
  version: number;
}

export interface SecretAadContext {
  userId: string;
  factorId: string;
}

function toBase64(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

function fromBase64Strict(value: string): Uint8Array<ArrayBuffer> {
  const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
  const paddingNeeded = (4 - (normalized.length % 4)) % 4;
  const padded = normalized + "=".repeat(paddingNeeded);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return bytes;
}

function fromHex(value: string): Uint8Array<ArrayBuffer> {
  const bytes = new Uint8Array(value.length / 2);
  for (let index = 0; index < bytes.length; index += 1) {
    bytes[index] = Number.parseInt(value.slice(index * 2, index * 2 + 2), 16);
  }
  return bytes;
}

export function parseEncryptionKey(rawKey: string | undefined): Uint8Array<ArrayBuffer> {
  const trimmed = rawKey?.trim();
  if (!trimmed) {
    throw new EditorialMfaConfigError();
  }

  let keyBytes: Uint8Array<ArrayBuffer>;
  if (/^[0-9a-fA-F]{64}$/.test(trimmed)) {
    keyBytes = fromHex(trimmed);
  } else {
    try {
      keyBytes = fromBase64Strict(trimmed);
    } catch {
      throw new EditorialMfaConfigError();
    }
  }

  if (keyBytes.length !== KEY_LENGTH_BYTES) {
    throw new EditorialMfaConfigError();
  }

  const distinctBytes = new Set<number>();
  for (const byte of keyBytes) distinctBytes.add(byte);
  if (distinctBytes.size < MIN_DISTINCT_KEY_BYTES) {
    throw new EditorialMfaConfigError();
  }

  return keyBytes;
}

export function isEncryptionKeyConfigured(rawKey: string | undefined): boolean {
  try {
    parseEncryptionKey(rawKey);
    return true;
  } catch {
    return false;
  }
}

function buildAad(context: SecretAadContext): Uint8Array<ArrayBuffer> {
  return new TextEncoder().encode(
    `editorial-mfa:v${SECRET_ENCRYPTION_VERSION}:${context.userId}:${context.factorId}`,
  );
}

async function importAesKey(
  rawKey: string | undefined,
  usage: "encrypt" | "decrypt",
): Promise<CryptoKey> {
  const keyBytes = parseEncryptionKey(rawKey);
  return crypto.subtle.importKey("raw", keyBytes, { name: "AES-GCM" }, false, [usage]);
}

export async function encryptTotpSecret(
  secret: Uint8Array<ArrayBuffer>,
  rawKey: string | undefined,
  context: SecretAadContext,
): Promise<EncryptedTotpSecret> {
  const key = await importAesKey(rawKey, "encrypt");
  const iv = crypto.getRandomValues(new Uint8Array(IV_LENGTH_BYTES));
  const encrypted = await crypto.subtle.encrypt(
    {
      name: "AES-GCM",
      iv,
      additionalData: buildAad(context),
      tagLength: 128,
    },
    key,
    secret,
  );

  return {
    ciphertext: toBase64(new Uint8Array(encrypted)),
    iv: toBase64(iv),
    version: SECRET_ENCRYPTION_VERSION,
  };
}

export async function decryptTotpSecret(
  encrypted: EncryptedTotpSecret,
  rawKey: string | undefined,
  context: SecretAadContext,
): Promise<Uint8Array<ArrayBuffer>> {
  if (encrypted.version !== SECRET_ENCRYPTION_VERSION) {
    throw new Error("Versão de cifragem de MFA não suportada.");
  }

  const key = await importAesKey(rawKey, "decrypt");
  const iv = fromBase64Strict(encrypted.iv);
  if (iv.length !== IV_LENGTH_BYTES) {
    throw new Error("Vetor de inicialização inválido.");
  }

  const ciphertext = fromBase64Strict(encrypted.ciphertext);
  const decrypted = await crypto.subtle.decrypt(
    {
      name: "AES-GCM",
      iv,
      additionalData: buildAad(context),
      tagLength: 128,
    },
    key,
    ciphertext,
  );

  return new Uint8Array(decrypted);
}
