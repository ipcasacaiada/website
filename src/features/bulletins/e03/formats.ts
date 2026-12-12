import { ensure, positive, uuid } from "./protocol";
import type { FileMime, FormatAttestation, StoredObject } from "./protocol";

export const FILE_LIMITS: Readonly<Record<FileMime, number>> = Object.freeze({
  "application/pdf": 20 * 1024 * 1024,
  "application/epub+zip": 10 * 1024 * 1024,
  "image/jpeg": 5 * 1024 * 1024,
  "image/png": 5 * 1024 * 1024,
  "image/webp": 5 * 1024 * 1024,
});

const extensions: Record<FileMime, readonly string[]> = {
  "application/pdf": ["pdf"],
  "application/epub+zip": ["epub"],
  "image/jpeg": ["jpg", "jpeg"],
  "image/png": ["png"],
  "image/webp": ["webp"],
};

export function limitFor(mime: FileMime): number {
  ensure(Object.hasOwn(FILE_LIMITS, mime), "unsupported_format");
  return FILE_LIMITS[mime];
}

export function sha256Hex(value: unknown): value is string {
  return typeof value === "string" && /^[0-9a-f]{64}$/.test(value);
}

export function filename(name: string, mime: FileMime): void {
  limitFor(mime);
  ensure(typeof name === "string" && name.length > 0 && name.length <= 180);
  ensure(name === name.trim() && !name.startsWith(".") && !name.endsWith("."));
  ensure(
    ![...name].some(
      (char) =>
        char.codePointAt(0)! <= 31 || (char.codePointAt(0)! >= 127 && char.codePointAt(0)! <= 159),
    ),
  );
  ensure(!/[\u202a-\u202e\u2066-\u2069/\\:%?#]/u.test(name) && !name.includes(".."));
  encodeURIComponent(name);
  const ext = name.slice(name.lastIndexOf(".") + 1).toLowerCase();
  ensure(extensions[mime].includes(ext), "unsupported_format");
}

export function validateStored(object: StoredObject): void {
  ensure(object && object.ref && uuid(object.ref.token) && typeof object.ref.version === "string");
  ensure(/^[A-Za-z0-9_-]{1,128}$/.test(object.ref.version));
  ensure(
    uuid(object.scopeId) &&
      object.private === true &&
      object.immutable === true &&
      object.quarantined === true,
  );
  ensure(positive(object.size) && sha256Hex(object.sha256));
}

export function sameObject(a: StoredObject, b: StoredObject): boolean {
  return (
    a.ref.token === b.ref.token &&
    a.ref.version === b.ref.version &&
    a.scopeId === b.scopeId &&
    a.size === b.size &&
    a.sha256 === b.sha256
  );
}

export function bindAttestation(
  proof: FormatAttestation,
  object: StoredObject,
  mime: FileMime,
): void {
  validateStored(object);
  ensure(
    proof &&
      uuid(proof.id) &&
      proof.object &&
      proof.object.token === object.ref.token &&
      proof.object.version === object.ref.version,
    "unattested",
  );
  ensure(
    proof.mimeType === mime &&
      proof.size === object.size &&
      proof.size <= limitFor(mime) &&
      proof.sha256 === object.sha256,
    "unattested",
  );
  const required =
    mime === "application/pdf"
      ? "pdf-sanitized"
      : mime === "application/epub+zip"
        ? "epub-package-validated"
        : "image-recoded";
  ensure(proof.safety === required, "unattested");
}

export function contentDisposition(
  name: string,
  mime: FileMime,
  disposition: "inline" | "download",
): string {
  filename(name, mime);
  const ascii = name.replace(/[^A-Za-z0-9._ -]/g, "_");
  const encoded = encodeURIComponent(name).replace(
    /['()*]/g,
    (value) => `%${value.charCodeAt(0).toString(16).toUpperCase()}`,
  );
  return `${disposition === "download" ? "attachment" : "inline"}; filename="${ascii}"; filename*=UTF-8''${encoded}`;
}
