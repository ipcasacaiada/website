import {
  active,
  deliveryPath,
  ensure,
  FileFailure,
  requestTarget,
  sameIdentity,
  samePrivateAuthority,
  snapshotIdentity,
  snapshotPrivateAuthority,
  sourceKey,
} from "./protocol";
import type {
  ByteRange,
  DeliveryDecision,
  DeliveryPorts,
  FileLocator,
  Identity,
  OpenedObject,
  PrivateDeliveryAuthority,
  ReadyAsset,
} from "./protocol";
import {
  bindAttestation,
  contentDisposition,
  filename,
  limitFor,
  sameObject,
  validateStored,
} from "./formats";

export const PRIVATE_DELIVERY_HEADERS = {
  "Cache-Control": "private, no-store",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer",
  "Content-Security-Policy": "default-src 'none'; sandbox",
} as const;

export function emptyDeliveryResponse(
  status: number,
  extra: Record<string, string> = {},
): Response {
  return new Response(null, {
    status,
    headers: { ...PRIVATE_DELIVERY_HEADERS, "Content-Length": "0", ...extra },
  });
}

function available(p: Partial<DeliveryPorts>): p is DeliveryPorts {
  return (
    typeof p.origin === "string" &&
    typeof p.sessions?.resolve === "function" &&
    typeof p.access?.delivery === "function" &&
    typeof p.verifier?.validate === "function" &&
    typeof p.objects?.open === "function"
  );
}

function checkedAsset(
  value: DeliveryDecision | null,
  locator: FileLocator,
  identity: Identity | null,
): DeliveryDecision {
  ensure(value !== null, "unavailable");
  const asset = structuredClone(value);
  ensure(
    asset.state === "ready" &&
      asset.itemId === locator.itemId &&
      asset.attachmentId === locator.attachmentId &&
      sourceKey(asset.source) === sourceKey(locator.source),
    "unavailable",
  );
  filename(asset.name, asset.mimeType);
  validateStored(asset.object);
  ensure(asset.object.size <= limitFor(asset.mimeType), "unavailable");
  bindAttestation(asset.attestation, asset.object, asset.mimeType);
  if (locator.source.type === "published") {
    ensure(asset.authority === null, "unavailable");
    return asset;
  }
  ensure(identity !== null, "unavailable");
  return {
    ...asset,
    authority: snapshotPrivateAuthority(asset.authority, identity, locator),
  };
}

function sameAsset(a: ReadyAsset, b: ReadyAsset): boolean {
  return (
    a.itemId === b.itemId &&
    a.attachmentId === b.attachmentId &&
    sourceKey(a.source) === sourceKey(b.source) &&
    a.name === b.name &&
    a.mimeType === b.mimeType &&
    sameObject(a.object, b.object) &&
    a.attestation.id === b.attestation.id &&
    a.attestation.safety === b.attestation.safety
  );
}

function requestedRange(header: string | null, size: number): ByteRange | null {
  if (header === null) return { start: 0, end: size - 1 };
  if (header.length > 120) return null;
  const match = /^bytes=(\d*)-(\d*)$/.exec(header);
  if (!match || (!match[1] && !match[2])) return null;
  const start = match[1] ? Number(match[1]) : null;
  const end = match[2] ? Number(match[2]) : null;
  if (
    (start !== null && !Number.isSafeInteger(start)) ||
    (end !== null && !Number.isSafeInteger(end))
  )
    return null;
  if (start === null)
    return end && end > 0 ? { start: Math.max(0, size - end), end: size - 1 } : null;
  if (start >= size || (end !== null && end < start)) return null;
  return { start, end: end === null ? size - 1 : Math.min(end, size - 1) };
}

export async function deliver(
  request: Request,
  input: FileLocator,
  ports: Partial<DeliveryPorts>,
): Promise<Response> {
  let opened: OpenedObject | undefined;
  let handedOff = false;
  try {
    active(request.signal);
    if (!available(ports)) return emptyDeliveryResponse(503);
    const locator = structuredClone(input);
    requestTarget(request, ports.origin, deliveryPath(locator));
    if (request.method !== "GET" && request.method !== "HEAD")
      return emptyDeliveryResponse(405, { Allow: "GET, HEAD" });
    const method = request.method;
    const identity = snapshotIdentity(await ports.sessions.resolve(request, request.signal));
    ensure(locator.source.type === "published" || identity !== null, "unavailable");

    let boundAuthority: PrivateDeliveryAuthority | undefined;
    function bindContext(decision: DeliveryDecision): void {
      if (decision.authority !== null) {
        ensure(
          !boundAuthority || samePrivateAuthority(boundAuthority, decision.authority),
          "unavailable",
        );
        boundAuthority ??= decision.authority;
      }
    }

    async function guard(previous?: ReadyAsset): Promise<ReadyAsset> {
      active(request.signal);
      const current = snapshotIdentity(await ports.sessions!.resolve(request, request.signal));
      ensure(sameIdentity(identity, current), "unavailable");
      const first = checkedAsset(
        await ports.access!.delivery(current, locator, request.signal),
        locator,
        current,
      );
      bindContext(first);
      ensure(await ports.verifier!.validate(first.attestation, request.signal), "unavailable");
      const fresh = snapshotIdentity(await ports.sessions!.resolve(request, request.signal));
      ensure(sameIdentity(identity, fresh), "unavailable");
      const last = checkedAsset(
        await ports.access!.delivery(fresh, locator, request.signal),
        locator,
        fresh,
      );
      bindContext(last);
      ensure(sameAsset(first, last) && (!previous || sameAsset(previous, last)), "unavailable");
      active(request.signal);
      return last;
    }

    const asset = await guard();
    if (asset.mimeType === "application/epub+zip" && locator.disposition !== "download")
      return emptyDeliveryResponse(406);
    const rangeHeader =
      method === "GET" && !request.headers.has("if-range") ? request.headers.get("range") : null;
    const range = requestedRange(rangeHeader, asset.object.size);
    if (range === null) {
      await guard(asset);
      return emptyDeliveryResponse(416, {
        "Content-Range": `bytes */${asset.object.size}`,
        "Accept-Ranges": "bytes",
      });
    }

    opened = await ports.objects.open(asset.object, range, method, request.signal);
    validateStored(opened.object);
    ensure(sameObject(asset.object, opened.object), "unavailable");
    await guard(asset);

    const length = range.end - range.start + 1;
    const headers = new Headers({
      ...PRIVATE_DELIVERY_HEADERS,
      "Accept-Ranges": "bytes",
      "Content-Type": asset.mimeType,
      "Content-Length": String(length),
      "Content-Disposition": contentDisposition(asset.name, asset.mimeType, locator.disposition),
    });
    if (rangeHeader !== null)
      headers.set("Content-Range", `bytes ${range.start}-${range.end}/${asset.object.size}`);

    if (method === "HEAD") {
      ensure(opened.body === null, "unavailable");
      await opened.close();
      opened = undefined;
      await guard(asset);
      return new Response(null, { status: 200, headers });
    }

    ensure(opened.body !== null, "unavailable");
    const handle = opened;
    const reader = opened.body.getReader();
    let finished = false;
    let sent = 0;
    let controller: ReadableStreamDefaultController<Uint8Array>;

    async function dispose(): Promise<void> {
      if (finished) return;
      finished = true;
      request.signal.removeEventListener("abort", abort);
      try {
        void reader.cancel().catch(() => undefined);
      } catch {
        /* scoped cleanup */
      }
      try {
        reader.releaseLock();
      } catch {
        /* settled on cancel */
      }
      try {
        await handle.close();
      } catch {
        /* silent cleanup */
      }
    }

    function abort(): void {
      if (!finished) {
        controller.error(new FileFailure("stream_unavailable"));
        void dispose();
      }
    }

    const stream = new ReadableStream<Uint8Array>(
      {
        start(value) {
          controller = value;
          request.signal.addEventListener("abort", abort, { once: true });
          if (request.signal.aborted) abort();
        },
        async pull(value) {
          try {
            let emptyChunks = 0;
            while (!finished) {
              const part = await reader.read();
              active(request.signal);
              if (finished) return;
              if (part.done) {
                ensure(sent === length, "truncated");
                value.close();
                await dispose();
                return;
              }
              ensure(
                part.value instanceof Uint8Array && part.value.byteLength <= length - sent,
                "storage_mismatch",
              );
              if (part.value.byteLength === 0) {
                ensure(++emptyChunks <= 16, "invalid_stream");
                continue;
              }
              const bytes = part.value.slice();
              await guard(asset);
              active(request.signal);
              if (finished) return;
              value.enqueue(bytes);
              sent += bytes.byteLength;
              if (sent === length) {
                value.close();
                await dispose();
              }
              return;
            }
          } catch {
            if (!finished) value.error(new FileFailure("stream_unavailable"));
            await dispose();
          }
        },
        async cancel() {
          await dispose();
        },
      },
      { highWaterMark: 0 },
    );

    const response = new Response(stream, {
      status: rangeHeader === null ? 200 : 206,
      headers,
    });
    handedOff = true;
    return response;
  } catch {
    return emptyDeliveryResponse(404);
  } finally {
    if (opened && !handedOff) {
      try {
        void opened.body?.cancel().catch(() => undefined);
      } catch {
        /* no bytes exposed */
      }
      try {
        await opened.close();
      } catch {
        /* silent cleanup */
      }
    }
  }
}
