import { readFileSync } from "node:fs";
import { Miniflare } from "miniflare";
import { beforeEach, afterEach, it, expect, vi } from "vitest";
import { monitorR2 } from "./r2-monitor";
import { protectStore } from "./r2-guard";
import { createR2BulletinStore } from "@/features/bulletins/service.server";

let mf: Miniflare;
let db: D1Database;
let env: Cloudflare.Env;
const start = Date.parse("2026-12-20T12:17:00Z");
const hour = 3600000;
const file = new Uint8Array([1, 2, 3]);
const metadata = { sha256: "a".repeat(64), bytes: file.length };
const recipients = ["one@example.invalid", "two@example.invalid"];
beforeEach(async () => {
  mf = new Miniflare({
    workers: [
      {
        config: {
          name: "r2-cost-test",
          compatibilityDate: "2026-12-09",
          manifest: {
            mainModule: "worker.mjs",
            modules: {
              "worker.mjs": {
                type: "esm",
                contents: "export default {fetch(){return new Response('ok')}}",
              },
            },
          },
          env: {
            DB: { type: "d1", name: "r2-monitor-test" },
            BUCKET: { type: "r2", name: "test-private" },
          },
        },
      },
    ],
  });
  db = (await mf.getD1Database("DB")) as unknown as D1Database;
  const bucket = (await mf.getR2Bucket("BUCKET")) as unknown as R2Bucket;
  const sql = readFileSync(new URL("../../migrations/0010_r2_guard.sql", import.meta.url), "utf8");
  await db.batch(
    sql
      .split(";")
      .filter((s) => s.trim())
      .map((s) => db.prepare(s)),
  );
  env = {
    DB: db,
    BULLETINS_BUCKET: bucket,
    R2_ANALYTICS_ACCOUNT_ID: "b".repeat(32),
    R2_ANALYTICS_TOKEN: "test-token",
    R2_ALERT_RECIPIENTS: recipients.join(","),
    EMAIL_FROM: "test@example.invalid",
    RESEND_API_KEY: "test-resend",
  };
});
afterEach(async () => {
  await mf.dispose();
});
function provider() {
  const sent: Array<{ key: string; to: string[]; text: string; subject: string }> = [];
  const counters = { bytes: 10, writes: 1, reads: 2, weekly: 0, fail: false, refuseSecond: false };
  const request: typeof fetch = async (url, init) => {
    if (url === "https://api.cloudflare.com/client/v4/graphql") {
      if (counters.fail) return new Response(null, { status: 403 });
      const op = (actionType: string, requests: number) => ({
        dimensions: { actionType },
        sum: { requests },
      });
      const account = {
        storage: [{ max: { payloadSize: counters.bytes, metadataSize: 0 } }],
        period: [op("GetObject", counters.reads), op("PutObject", counters.writes)],
        recent: [op("GetObject", counters.weekly)],
      };
      return Response.json({ data: { viewer: { accounts: [account] } } });
    }
    if (url !== "https://api.resend.com/emails") throw Error("unexpected network");
    const body = JSON.parse(String(init?.body));
    sent.push({ ...body, key: new Headers(init?.headers).get("Idempotency-Key") });
    if (counters.refuseSecond && body.to[0] === recipients[1])
      return new Response(null, { status: 429 });
    return Response.json({ id: crypto.randomUUID() });
  };
  return { sent, counters, request };
}
it("alertas separados por pessoa, mudança de faixa e retomada sem repetir aviso", async () => {
  const { sent, counters, request } = provider();
  for (const [n, bytes] of [1, 7e9, 7.1e9, 8e9, 9e9, 1e9].entries()) {
    counters.bytes = bytes;
    await monitorR2(env, start + n * hour, request);
  }
  expect(sent).toHaveLength(8);
  expect(sent.map((s) => s.to)).toEqual(Array.from({ length: 8 }, (_, i) => [recipients[i % 2]]));
  expect(new Set(sent.map((s) => s.key)).size).toBe(8);
  expect(sent[0].text).toContain("US$ 0,015");
  expect(sent[4].text).toContain("envios pausados");
  expect(sent[6].text).toContain("envios liberados");
  const state = JSON.stringify(await db.prepare("SELECT * FROM r2_guard").first());
  expect(state).not.toMatch(/example.invalid|test-token|test-resend/);
});
it.each([{ bytes: 9e9 }, { writes: 900000 }])(
  "limita só envios em %o, sem tocar o R2 e com retomada",
  async (critical) => {
    const { counters, request } = provider();
    const raw = createR2BulletinStore(env.BULLETINS_BUCKET!);
    const store = protectStore(db, raw);
    await store.put("old", file, metadata);
    const spy = vi.spyOn(raw, "put");
    Object.assign(counters, critical);
    await monitorR2(env, start, request);
    await expect(store.put("new", file, metadata)).rejects.toThrow();
    expect(spy).not.toHaveBeenCalled();
    expect(await store.get("old")).toEqual(file);
    counters.bytes = counters.writes = 1;
    await monitorR2(env, start + hour, request);
    await store.put("new", file, metadata);
    expect(await store.get("new")).toEqual(file);
  },
);
it("ritmo projetado só alerta, classe B crítica pausa leituras e mantém gravação e limpeza", async () => {
  const { counters, request } = provider();
  const raw = createR2BulletinStore(env.BULLETINS_BUCKET!);
  const store = protectStore(db, raw);
  counters.reads = 3e6;
  counters.weekly = 2.5e6;
  await monitorR2(env, start, request);
  await store.put("pdf", file, metadata);
  expect(await store.get("pdf")).toEqual(file);
  const spy = vi.spyOn(raw, "get");
  counters.reads = 9e6;
  await monitorR2(env, start + hour, request);
  expect(await store.get("pdf")).toBeNull();
  expect(spy).not.toHaveBeenCalled();
  await store.put("new", file, metadata);
  await store.delete("new");
  counters.reads = 8999999;
  await monitorR2(env, start + 2 * hour, request);
  expect(await store.get("pdf")).toEqual(file);
  expect(await store.get("new")).toBeNull();
});
it("mantém pausa ao falhar Analytics e descarta amostra atrasada", async () => {
  const { sent, counters, request } = provider();
  counters.reads = 9e6;
  counters.writes = 9e5;
  await monitorR2(env, start, request);
  counters.fail = true;
  await monitorR2(env, start + hour, request);
  counters.fail = false;
  counters.reads = counters.writes = 0;
  await monitorR2(env, start, request);
  expect(sent).toHaveLength(4);
  expect(sent[2].subject).toContain("indisponível");
  expect(
    await db.prepare("SELECT pause_put,pause_get,last_valid_at FROM r2_guard").first(),
  ).toEqual({ pause_put: 1, pause_get: 1, last_valid_at: start });
});
it("persiste a pausa antes dos e-mails e repete só o aceite pendente com a mesma chave", async () => {
  const { sent, counters, request } = provider();
  counters.reads = 9e6;
  counters.refuseSecond = true;
  await expect(monitorR2(env, start, request)).rejects.toThrow(/pendente/);
  expect(await db.prepare("SELECT pause_get,delivered FROM r2_guard").first()).toEqual({
    pause_get: 1,
    delivered: 1,
  });
  counters.refuseSecond = false;
  await monitorR2(env, start + hour, request);
  expect(sent).toHaveLength(3);
  expect(sent[2]).toEqual(sent[1]);
  await monitorR2(env, start + 2 * hour, request);
  expect(sent).toHaveLength(3);
});
it("endereços duplicados não disparam mensagem e não desarmam a pausa", async () => {
  const { sent, counters, request } = provider();
  env.R2_ALERT_RECIPIENTS = recipients[0] + "," + recipients[0];
  counters.bytes = 9e9;
  await expect(monitorR2(env, start, request)).rejects.toThrow(/Configuração/);
  expect(sent).toHaveLength(0);
  expect(await db.prepare("SELECT pause_put FROM r2_guard").first("pause_put")).toBe(1);
});
