import { readAccount } from "./analytics.mjs";
import { summarize, report } from "./usage.mjs";

async function main() {
  const demo = process.argv[2] === "--demo";
  if (process.argv.length !== (demo ? 3 : 2))
    throw Error("Use node scripts/r2/check.mjs [--demo].");
  const now = Date.now();
  const usage = demo
    ? {
        bytes: 8_400_000_000,
        writes: 320,
        reads: 6_200_000,
        recent: { writes: 40, reads: 2_400_000 },
      }
    : await readAccount({
        account: process.env.R2_ANALYTICS_ACCOUNT_ID,
        token: process.env.R2_ANALYTICS_TOKEN,
        now,
      });
  // Explicit tariff for this account, so a pricing change cannot silently use a stale default.
  const metrics = summarize(usage, {
    storageRate: demo ? 0.015 : Number(process.env.R2_STANDARD_USD_PER_GB_MONTH),
    recent: usage.recent,
  });
  console.log(demo ? "SIMULAÇÃO · DADOS FICTÍCIOS" : new Date(now).toISOString());
  console.log("Picos de armazenamento e operações de todos os buckets em janela móvel de 31 dias.");
  console.log(report(metrics));
  if (!demo && metrics.some((m) => m.warning !== "normal")) process.exitCode = 2;
}
main().catch(() => {
  console.error(
    "R2 sem medição confiável. Confira o painel, a tarifa e o acesso de leitura ao Analytics.",
  );
  process.exitCode = 1;
});
