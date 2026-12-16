/** Server-only E03 delivery protocol for Cloudflare Workers. */
export type FileMime =
  "application/pdf" | "application/epub+zip" | "image/jpeg" | "image/png" | "image/webp";

export type FileSource =
  | { type: "published"; publicationRevision: number }
  | { type: "preview"; expectedRevision: number }
  | { type: "history"; version: number };

export interface Identity {
  readonly actorId: string;
  readonly sessionId: string;
}

export interface EditorialContext extends Identity {
  readonly accountInstance: string;
  readonly authorityKey: string;
}

export interface PrivateDeliveryAuthority extends EditorialContext {
  readonly itemId: string;
  readonly attachmentId: string;
  readonly source: Exclude<FileSource, { type: "published" }>;
}

export interface SessionPort {
  resolve(request: Request, signal: AbortSignal): Promise<Identity | null>;
}

export interface FileLocator {
  itemId: string;
  attachmentId: string;
  source: FileSource;
  disposition: "inline" | "download";
}

export interface ObjectRef {
  readonly token: string;
  readonly version: string;
}

export interface StoredObject {
  readonly ref: ObjectRef;
  readonly scopeId: string;
  readonly size: number;
  readonly sha256: string;
  readonly private: true;
  readonly immutable: true;
  readonly quarantined: true;
}

export interface FormatAttestation {
  readonly id: string;
  readonly object: ObjectRef;
  readonly size: number;
  readonly sha256: string;
  readonly mimeType: FileMime;
  readonly safety: "pdf-sanitized" | "epub-package-validated" | "image-recoded";
}

export interface ReadyAsset {
  readonly state: "ready";
  readonly itemId: string;
  readonly attachmentId: string;
  readonly source: FileSource;
  readonly name: string;
  readonly mimeType: FileMime;
  readonly object: StoredObject;
  readonly attestation: FormatAttestation;
}

export interface DeliveryDecision extends ReadyAsset {
  readonly authority: PrivateDeliveryAuthority | null;
}

export interface AccessPort {
  delivery(
    identity: Identity | null,
    locator: FileLocator,
    signal: AbortSignal,
  ): Promise<DeliveryDecision | null>;
}

export interface FormatVerifier {
  validate(attestation: FormatAttestation, signal: AbortSignal): Promise<boolean>;
}

export interface ByteRange {
  start: number;
  end: number;
}

export interface OpenedObject {
  readonly object: StoredObject;
  readonly body: ReadableStream<Uint8Array> | null;
  close(): Promise<void>;
}

export interface DeliveryPorts {
  origin: string;
  sessions: SessionPort;
  access: Pick<AccessPort, "delivery">;
  verifier: Pick<FormatVerifier, "validate">;
  objects: {
    open(
      object: StoredObject,
      range: ByteRange,
      method: "GET" | "HEAD",
      signal: AbortSignal,
    ): Promise<OpenedObject>;
  };
}

export class FileFailure extends Error {
  readonly code: string;
  constructor(code: string) {
    super(code);
    this.code = code;
  }
}

export function ensure(condition: unknown, code = "invalid_request"): asserts condition {
  if (!condition) throw new FileFailure(code);
}

export function active(signal: AbortSignal): void {
  ensure(!signal.aborted, "aborted");
}

export function sameIdentity(a: Identity | null, b: Identity | null): boolean {
  return a === null
    ? b === null
    : b !== null && a.actorId === b.actorId && a.sessionId === b.sessionId;
}

export function snapshotIdentity(identity: Identity | null): Identity | null {
  if (identity === null) return null;
  ensure(uuid(identity.actorId) && uuid(identity.sessionId), "unauthorized");
  return Object.freeze({
    actorId: identity.actorId,
    sessionId: identity.sessionId,
  });
}

function contextSnapshot(value: EditorialContext, identity: Identity): EditorialContext {
  ensure(
    value && uuid(value.actorId) && uuid(value.sessionId) && uuid(value.accountInstance),
    "unauthorized",
  );
  ensure(
    sameIdentity(value, identity) &&
      typeof value.authorityKey === "string" &&
      /^[\x21-\x7e]{1,512}$/.test(value.authorityKey),
    "unauthorized",
  );
  return {
    actorId: value.actorId,
    sessionId: value.sessionId,
    accountInstance: value.accountInstance,
    authorityKey: value.authorityKey,
  };
}

export function snapshotPrivateAuthority(
  value: PrivateDeliveryAuthority | null,
  identity: Identity,
  locator: FileLocator,
): PrivateDeliveryAuthority {
  exactKeys(value, [
    "actorId",
    "sessionId",
    "accountInstance",
    "authorityKey",
    "itemId",
    "attachmentId",
    "source",
  ]);
  ensure(value !== null, "unavailable");
  const context = contextSnapshot(value, identity);
  validateSource(value.source);
  ensure(
    locator.source.type !== "published" &&
      value.itemId === locator.itemId &&
      value.attachmentId === locator.attachmentId &&
      sourceKey(value.source) === sourceKey(locator.source),
    "unavailable",
  );
  return Object.freeze({
    ...context,
    itemId: value.itemId,
    attachmentId: value.attachmentId,
    source: Object.freeze({ ...value.source }),
  });
}

export function samePrivateAuthority(
  a: PrivateDeliveryAuthority,
  b: PrivateDeliveryAuthority,
): boolean {
  return (
    sameIdentity(a, b) &&
    a.accountInstance === b.accountInstance &&
    a.authorityKey === b.authorityKey &&
    a.itemId === b.itemId &&
    a.attachmentId === b.attachmentId &&
    sourceKey(a.source) === sourceKey(b.source)
  );
}

export function uuid(value: unknown): value is string {
  return typeof value === "string" && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(value);
}

export function positive(value: unknown): value is number {
  return Number.isSafeInteger(value) && (value as number) > 0;
}

export function exactKeys(value: unknown, keys: readonly string[]): void {
  ensure(value !== null && typeof value === "object" && !Array.isArray(value));
  const actual = Object.keys(value);
  ensure(actual.length === keys.length && actual.every((key) => keys.includes(key)));
}

export function validateSource(source: FileSource): void {
  if (source?.type === "published") {
    exactKeys(source, ["type", "publicationRevision"]);
    ensure(positive(source.publicationRevision));
  } else if (source?.type === "preview") {
    exactKeys(source, ["type", "expectedRevision"]);
    ensure(positive(source.expectedRevision));
  } else {
    exactKeys(source, ["type", "version"]);
    ensure(source.type === "history" && positive(source.version));
  }
}

export function sourceKey(source: FileSource): string {
  validateSource(source);
  return source.type === "published"
    ? `published/${source.publicationRevision}`
    : source.type === "preview"
      ? `preview/${source.expectedRevision}`
      : `history/${source.version}`;
}

export function deliveryPath(locator: FileLocator): string {
  exactKeys(locator, ["itemId", "attachmentId", "source", "disposition"]);
  ensure(uuid(locator.itemId) && uuid(locator.attachmentId));
  ensure(locator.disposition === "inline" || locator.disposition === "download");
  return `/cms-files/${locator.itemId}/${locator.attachmentId}/${sourceKey(locator.source)}/${locator.disposition}`;
}

export function requestTarget(request: Request, origin: string, path: string): void {
  const configured = new URL(origin);
  const incoming = new URL(request.url);
  ensure(configured.origin === origin && /^https?:$/.test(configured.protocol));
  ensure(
    incoming.origin === origin &&
      incoming.pathname === path &&
      !incoming.search &&
      !incoming.hash &&
      !incoming.username &&
      !incoming.password,
  );
  const sentOrigin = request.headers.get("origin");
  ensure(sentOrigin === null || sentOrigin === origin);
}
