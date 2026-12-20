import assert from "node:assert/strict";
import test from "node:test";
import { spawnSync } from "node:child_process";
import { readAccount } from "../scripts/r2/analytics.mjs";
import { report, summarize } from "../scripts/r2/usage.mjs";

const empty = { bytes: 0, writes: 0, reads: 0 };
const profile = { storageRate: 0.015 };
const measure = (overrides, options = {}) =>
  summarize({ ...empty, ...overrides }, { ...profile, ...options });
for (const [index, key, limit] of [
  [0, "bytes", 1e10],
  [1, "writes", 1e6],
  [2, "reads", 1e7],
]) {
  test(key + " · fronteiras de aviso sem arredondar antes da decisão", () => {
    for (const [fraction, warning] of [
      [0.7, "aviso"],
      [0.8, "atenção"],
      [0.9, "crítico"],
    ]) {
      const value = limit * fraction;
      assert.equal(measure({ [key]: value })[index].warning, warning);
      assert.notEqual(measure({ [key]: value - 1 })[index].warning, warning);
    }
    assert.equal(measure({ [key]: limit })[index].estimated, 0);
    assert.equal(measure({ [key]: limit + 1 })[index].estimated, [0.015, 4.5, 0.36][index]);
  });
}
test("o custo acompanha os blocos inteiros, inclusive com nova tarifa", () => {
  const metrics = measure(
    { bytes: 11_000_000_001, writes: 2_000_001, reads: 12_000_000 },
    { storageRate: 0.0185 },
  );
  assert.deepEqual(
    metrics.map((m) => m.estimated),
    [0.037, 9, 0.72],
  );
  assert.match(report(metrics), /revisar arquivos/);
  assert.match(report(metrics), /listagens automáticas/);
  assert.match(report(metrics), /downloads repetidos/);
});
test("ritmo dos últimos sete dias alerta antes dos 70%", () => {
  const metrics = measure({ reads: 3e6 }, { recent: { writes: 0, reads: 2.4e6 } });
  assert.equal(metrics[2].warning, "ritmo alto");
  assert.match(report(metrics), /10.628.572 operações/);
  assert.match(report(metrics), /0,36/);
});
test("métrica ou tarifa inválida nunca indica normalidade", () => {
  for (const v of [-1, NaN, undefined, Infinity, "0"]) assert.throws(() => measure({ bytes: v }));
  assert.throws(() => measure({}, { storageRate: 0 }));
});
const op = (actionType, requests) => ({ dimensions: { actionType }, sum: { requests } });
const bucket = (payloadSize, metadataSize) => ({ max: { payloadSize, metadataSize } });
const sample = {
  storage: [bucket(1e9, 1234), bucket(2e9, 5678)],
  period: [
    op("ListObjects", 10),
    op("PutObject", 3),
    op("GetObject", 4),
    op("HeadObject", 8),
    op("DeleteObject", 12),
  ],
  recent: [op("GetObject", 1)],
};
function load(override = {}, errors = null) {
  return readAccount({
    account: "a".repeat(32),
    token: "token-ficticio",
    now: Date.parse("2026-12-20T12:00:00Z"),
    request: async (url, init) => {
      assert.equal(url, "https://api.cloudflare.com/client/v4/graphql");
      assert.equal(init.redirect, "manual");
      const { query, variables } = JSON.parse(init.body);
      assert.doesNotMatch(query, /objectName|bucketName:|mutation|token-ficticio/);
      assert.equal(variables.start, "2026-11-19T12:00:00Z");
      assert.equal(variables.week, "2026-12-13T12:00:00Z");
      return Response.json({
        errors,
        data: { viewer: { accounts: [{ ...sample, ...override }] } },
      });
    },
  });
}
test("soma os buckets e separa operações gratuitas das classes A e B", async () => {
  const usage = await load();
  assert.deepEqual(usage, {
    bytes: 3000006912,
    writes: 13,
    reads: 12,
    recent: { writes: 0, reads: 1 },
  });
  assert.doesNotMatch(report(measure(usage)), /token-ficticio/);
});
test("não interpreta erro, resposta parcial ou operação desconhecida como consumo zero", async () => {
  await assert.rejects(load({}, [{ message: "erro" }]));
  for (const bad of [
    { storage: [] },
    { period: null },
    { recent: undefined },
    { period: [op("Unknown", 1)] },
    { storage: [bucket(null, 1)] },
    { period: new Array(10000).fill(op("GetObject", 0)) },
  ])
    await assert.rejects(load(bad));
});
test("CLI diferencia demonstração e ausência de acesso, sem rede ou credenciais", () => {
  const run = (args) =>
    spawnSync(process.execPath, ["scripts/r2/check.mjs", ...args], { encoding: "utf8", env: {} });
  const demo = run(["--demo"]);
  assert.equal(demo.status, 0);
  assert.match(demo.stdout, /SIMULAÇÃO/);
  const noToken = run([]);
  assert.equal(noToken.status, 1);
  assert.match(noToken.stderr, /sem medição/);
});
