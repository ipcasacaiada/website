import { z } from "zod";
import { readAccount } from "../../scripts/r2/analytics.mjs";
import { summarize, report } from "../../scripts/r2/usage.mjs";

type State = {
  checked_at: number;
  last_valid_at: number | null;
  pause_get: number;
  pause_put: number;
  level: string;
  notice_id: number;
  notice_text: string;
  delivered: number;
};
const getState = (db: D1Database) =>
  db.prepare("SELECT * FROM r2_guard WHERE singleton=1").first<State>();

async function sample(env: Cloudflare.Env, now: number, request: typeof fetch) {
  const usage = await readAccount({
    account: env.R2_ANALYTICS_ACCOUNT_ID ?? "",
    token: env.R2_ANALYTICS_TOKEN ?? "",
    now,
    request,
  });
  // The church subscribed to Standard in December 2026.
  const storageRate = now < Date.parse("2027-03-15T00:00:00Z") ? 0.015 : 0.0185;
  const metrics = summarize(usage, { storageRate, recent: usage.recent });
  // Forecasts can warn but never stop a request.
  const reached = (key: string) => metrics.some((m) => m.key === key && m.value >= m.limit * 0.9);
  return {
    pause_put: Number(reached("bytes") || reached("writes")),
    pause_get: Number(reached("reads")),
    level: metrics.every((m) => m.warning === "normal")
      ? "normal"
      : metrics.map((m) => m.warning).join("/"),
    message: report(metrics),
  };
}

async function sendPending(env: Cloudflare.Env, state: State, request: typeof fetch) {
  if (state.delivered === 3) return;
  const recipients = z
    .array(z.string().trim().email())
    .length(2)
    .safeParse(env.R2_ALERT_RECIPIENTS?.split(","));
  if (
    !recipients.success ||
    new Set(recipients.data.map((s) => s.toLowerCase())).size !== 2 ||
    !env.RESEND_API_KEY ||
    !env.EMAIL_FROM
  )
    throw Error("Configuração de aviso R2 incompleta.");
  let failed = false;
  for (const [index, email] of recipients.data.entries()) {
    const bit = 1 << index;
    if (state.delivered & bit) continue;
    try {
      const response = await request("https://api.resend.com/emails", {
        method: "POST",
        redirect: "manual",
        signal: AbortSignal.timeout(10000),
        headers: {
          Authorization: "Bearer " + env.RESEND_API_KEY,
          "Content-Type": "application/json",
          "Idempotency-Key": `ipcc-r2-${state.notice_id}-${index}`,
        },
        body: JSON.stringify({
          from: env.EMAIL_FROM,
          to: [email],
          subject: "IPCC · Consumo do R2 · " + state.level,
          text: state.notice_text,
        }),
      });
      if (
        !response.ok ||
        !z.object({ id: z.string().min(1) }).safeParse(await response.json()).success
      ) {
        failed = true;
        continue;
      }
      await env.DB.prepare(
        "UPDATE r2_guard SET delivered=delivered | ? WHERE singleton=1 AND notice_id=?",
      )
        .bind(bit, state.notice_id)
        .run();
    } catch {
      failed = true;
    }
  }
  if (failed) throw Error("Aviso R2 pendente de confirmação pelo serviço de e-mail.");
}

export async function monitorR2(env: Cloudflare.Env, now: number, request: typeof fetch = fetch) {
  const previous = await getState(env.DB);
  if (!previous) throw Error("Estado do monitor R2 ausente.");
  if (previous.checked_at > now) return;
  if (previous.checked_at === now) return sendPending(env, previous, request);
  const measured = await sample(env, now, request).catch(() => null);
  const current = measured ?? {
    level: "medição indisponível",
    pause_put: previous.pause_put,
    pause_get: previous.pause_get,
    message:
      "Confira o painel da Cloudflare e a permissão de leitura do Analytics. Mantivemos a última decisão sobre as operações.",
  };
  const changed = current.level !== previous.level;
  const notify = changed && !(current.level === "normal" && previous.level === "initial");
  const notice = [
    new Date(now).toISOString(),
    "Boletins no portal · envios " +
      (current.pause_put ? "pausados" : "liberados") +
      ", leituras de PDFs " +
      (current.pause_get ? "pausadas" : "liberadas") +
      ".",
    "O catálogo e os textos alternativos continuam disponíveis.",
    "Leitura preventiva dos últimos 31 dias da conta, com picos de armazenamento por bucket.",
    current.message,
  ].join("\n\n");
  // Persist protection before notifying. Keep a stable body and per-recipient key on retries.
  const updated = await env.DB.prepare(
    `UPDATE r2_guard SET checked_at=?,last_valid_at=?,pause_put=?,pause_get=?,level=?,
    notice_id=CASE WHEN ? THEN ? ELSE notice_id END, notice_text=CASE WHEN ? THEN ? ELSE notice_text END,
    delivered=CASE WHEN ? THEN ? ELSE delivered END
    WHERE singleton=1 AND checked_at=? RETURNING *`,
  )
    .bind(
      now,
      measured ? now : previous.last_valid_at,
      current.pause_put,
      current.pause_get,
      current.level,
      Number(changed),
      now,
      Number(changed),
      notify ? notice : "",
      Number(changed),
      notify ? 0 : 3,
      previous.checked_at,
    )
    .first<State>();
  if (updated) await sendPending(env, updated, request);
}
