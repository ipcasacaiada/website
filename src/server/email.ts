import { env } from "cloudflare:workers";

interface EmailInput {
  to: string;
  subject: string;
  html: string;
  text: string;
}

interface EmailLinkInput {
  to: string;
  name: string;
  url: string;
}

const RESEND_ENDPOINT = "https://api.resend.com/emails";

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => {
    switch (character) {
      case "&":
        return "&amp;";
      case "<":
        return "&lt;";
      case ">":
        return "&gt;";
      case '"':
        return "&quot;";
      default:
        return "&#39;";
    }
  });
}

async function sendEmail({ to, subject, html, text }: EmailInput): Promise<void> {
  const apiKey = env.RESEND_API_KEY;
  const from = env.EMAIL_FROM;

  if (!apiKey || !from) {
    throw new Error("Serviço de e-mail não configurado (RESEND_API_KEY/EMAIL_FROM).");
  }

  const response = await fetch(RESEND_ENDPOINT, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ from, to: [to], subject, html, text }),
  });

  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    console.error("[email] Resend retornou erro:", response.status, detail);
    throw new Error("Não foi possível enviar o e-mail.");
  }
}

function emailLayout(title: string, body: string): string {
  return `<!doctype html>
<html lang="pt-BR">
  <body style="margin:0;background:#f4f1ea;padding:32px 16px;font-family:Arial,Helvetica,sans-serif;color:#1f2a37;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background:#ffffff;border-radius:12px;padding:32px;">
            <tr>
              <td>
                <p style="margin:0 0 8px;font-size:11px;letter-spacing:0.18em;text-transform:uppercase;color:#8a6d3b;">IP Casa Caiada</p>
                <h1 style="margin:0 0 24px;font-size:24px;line-height:1.25;color:#132238;">${title}</h1>
                ${body}
                <p style="margin:32px 0 0;font-size:12px;line-height:1.6;color:#6b7280;">Igreja Presbiteriana de Casa Caiada — Olinda, PE.</p>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;
}

export async function sendConfirmationEmail({ to, name, url }: EmailLinkInput): Promise<void> {
  const safeName = escapeHtml(name);
  const safeUrl = escapeHtml(url);

  await sendEmail({
    to,
    subject: "Confirme seu e-mail — IP Casa Caiada",
    text: [
      `Olá, ${name}!`,
      "",
      "Recebemos seu cadastro no portal da IP Casa Caiada.",
      "Confirme seu e-mail para ativar sua conta:",
      url,
      "",
      "O link expira em 24 horas.",
      "Se você não criou esta conta, ignore esta mensagem.",
    ].join("\n"),
    html: emailLayout(
      "Confirme seu e-mail",
      `<p style="margin:0 0 16px;font-size:16px;line-height:1.6;">Olá, ${safeName}!</p>
       <p style="margin:0 0 16px;font-size:16px;line-height:1.6;">Recebemos seu cadastro no portal da IP Casa Caiada. Confirme seu e-mail para ativar sua conta.</p>
       <p style="margin:0 0 24px;"><a href="${safeUrl}" style="display:inline-block;background:#132238;color:#ffffff;text-decoration:none;padding:12px 20px;border-radius:8px;font-size:15px;font-weight:bold;">Confirmar e-mail</a></p>
       <p style="margin:0 0 8px;font-size:14px;line-height:1.6;color:#4b5563;">O link expira em 24 horas.</p>
       <p style="margin:0;font-size:14px;line-height:1.6;color:#4b5563;">Se você não criou esta conta, ignore esta mensagem.</p>`,
    ),
  });
}

export async function sendPasswordResetEmail({ to, name, url }: EmailLinkInput): Promise<void> {
  const safeName = escapeHtml(name);
  const safeUrl = escapeHtml(url);

  await sendEmail({
    to,
    subject: "Redefinição de senha — IP Casa Caiada",
    text: [
      `Olá, ${name}!`,
      "",
      "Recebemos um pedido para redefinir a senha da sua conta no portal da IP Casa Caiada.",
      "Escolha uma nova senha pelo link abaixo:",
      url,
      "",
      "O link expira em 1 hora e só pode ser usado uma vez.",
      "Se você não fez este pedido, ignore esta mensagem; sua senha atual continua válida.",
    ].join("\n"),
    html: emailLayout(
      "Redefinição de senha",
      `<p style="margin:0 0 16px;font-size:16px;line-height:1.6;">Olá, ${safeName}!</p>
       <p style="margin:0 0 16px;font-size:16px;line-height:1.6;">Recebemos um pedido para redefinir a senha da sua conta no portal da IP Casa Caiada.</p>
       <p style="margin:0 0 24px;"><a href="${safeUrl}" style="display:inline-block;background:#132238;color:#ffffff;text-decoration:none;padding:12px 20px;border-radius:8px;font-size:15px;font-weight:bold;">Escolher nova senha</a></p>
       <p style="margin:0 0 8px;font-size:14px;line-height:1.6;color:#4b5563;">O link expira em 1 hora e só pode ser usado uma vez.</p>
       <p style="margin:0;font-size:14px;line-height:1.6;color:#4b5563;">Se você não fez este pedido, ignore esta mensagem; sua senha atual continua válida.</p>`,
    ),
  });
}
