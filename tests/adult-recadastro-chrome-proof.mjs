#!/usr/bin/env node
/**
 * Prova integrada reutilizável (IPCC-0007 · Recadastramento Adulto)
 * Executa o Worker compilado (.cloudflare/output/v1/workers/default) no Miniflare com D1 local
 * e percorre o fluxo completo no Google Chrome real via CDP com sessões fictícias efêmeras.
 *
 * Sem dados reais, sem segredos compartilhados (senhas/chaves geradas por execução) e sem rede externa.
 * Uso:
 *   npm run build
 *   node tests/adult-recadastro-chrome-proof.mjs
 */

import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Miniflare } from "miniflare";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "..");
const WORKER_OUT = path.join(REPO_ROOT, ".cloudflare/output/v1/workers/default");
const BUNDLE_DIR = path.join(WORKER_OUT, "bundle");
const ASSETS_DIR = path.join(WORKER_OUT, "assets");
const MIGRATIONS_DIR = path.join(REPO_ROOT, "migrations");

const CHROME_CANDIDATES = [
  process.env.CHROME_PATH,
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
].filter(Boolean);

function findChrome() {
  for (const candidate of CHROME_CANDIDATES) {
    if (fs.existsSync(candidate)) return candidate;
  }
  throw new Error("Google Chrome não encontrado. Defina CHROME_PATH.");
}

function splitSqlStatements(sql) {
  const cleaned = sql
    .split(/\r?\n/)
    .filter((line) => !line.trim().startsWith("--"))
    .join("\n");

  const statements = [];
  let current = "";
  let inTriggerBody = false;

  for (const line of cleaned.split("\n")) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    if (/^CREATE\s+TRIGGER\b/i.test(trimmed)) inTriggerBody = true;
    current += (current ? "\n" : "") + line;
    if (inTriggerBody) {
      if (/^END\s*;\s*$/i.test(trimmed)) {
        const stmt = current.trim().replace(/;$/, "");
        if (stmt && !/^PRAGMA\b/i.test(stmt)) statements.push(stmt);
        current = "";
        inTriggerBody = false;
      }
    } else if (trimmed.endsWith(";")) {
      const stmt = current.trim().replace(/;$/, "");
      if (stmt && !/^PRAGMA\b/i.test(stmt)) statements.push(stmt);
      current = "";
    }
  }
  const tail = current.trim().replace(/;$/, "");
  if (tail && !/^PRAGMA\b/i.test(tail)) statements.push(tail);
  return statements;
}

function collectWorkerModules(rootDir, currentDir = rootDir, out = {}) {
  for (const entry of fs.readdirSync(currentDir, { withFileTypes: true })) {
    const abs = path.join(currentDir, entry.name);
    if (entry.isDirectory()) {
      collectWorkerModules(rootDir, abs, out);
    } else if (entry.name.endsWith(".js") || entry.name.endsWith(".mjs")) {
      const rel = path.relative(rootDir, abs).split(path.sep).join("/");
      out[rel] = { type: "esm", contents: fs.readFileSync(abs, "utf8") };
    }
  }
  return out;
}

async function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  const derived = await new Promise((resolve, reject) => {
    crypto.pbkdf2(password, salt, 210_000, 32, "sha256", (err, key) => {
      if (err) reject(err);
      else resolve(key);
    });
  });
  return `pbkdf2$210000$${salt.toString("base64")}$${derived.toString("base64")}`;
}

class CdpClient {
  constructor(ws) {
    this.ws = ws;
    this.nextId = 1;
    this.pending = new Map();
    ws.addEventListener("message", (event) => {
      const msg = JSON.parse(String(event.data));
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(`CDP error ${msg.error.code}: ${msg.error.message}`));
        else resolve(msg.result);
      }
    });
  }

  static async connect(wsUrl) {
    const ws = new WebSocket(wsUrl);
    await new Promise((resolve, reject) => {
      ws.addEventListener("open", resolve, { once: true });
      ws.addEventListener("error", reject, { once: true });
    });
    return new CdpClient(ws);
  }

  send(method, params = {}, sessionId = undefined) {
    const id = this.nextId++;
    const payload = sessionId ? { id, method, params, sessionId } : { id, method, params };
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify(payload));
    });
  }

  close() {
    this.ws.close();
  }
}

class BrowserActor {
  constructor(cdp, browserContextId, targetId, sessionId, origin) {
    this.cdp = cdp;
    this.browserContextId = browserContextId;
    this.targetId = targetId;
    this.sessionId = sessionId;
    this.origin = origin;
  }

  async evalJs(expression) {
    const res = await this.cdp.send(
      "Runtime.evaluate",
      {
        expression: `(async () => { ${expression} })()`,
        awaitPromise: true,
        returnByValue: true,
      },
      this.sessionId,
    );
    if (res.exceptionDetails) {
      throw new Error(
        `Browser JS exception: ${res.exceptionDetails.exception?.description || res.exceptionDetails.text}`,
      );
    }
    return res.result?.value;
  }

  async goto(pathname) {
    const url = `${this.origin}${pathname}`;
    await this.cdp.send("Page.navigate", { url }, this.sessionId);
    await this.waitFor(
      () => `return document.readyState === 'complete'`,
      15_000,
      `load ${pathname}`,
    );
  }

  async reload() {
    await this.cdp.send("Page.reload", { ignoreCache: true }, this.sessionId);
    await this.waitFor(() => `return document.readyState === 'complete'`, 15_000, "reload");
  }

  async waitFor(predicateJs, timeoutMs = 15_000, label = "condition") {
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
      const ok = await this.evalJs(predicateJs());
      if (ok) return ok;
      await new Promise((r) => setTimeout(r, 120));
    }
    const snapshot = await this.evalJs(
      `return { href: location.href, text: document.body?.innerText?.slice(0, 800) || "" };`,
    );
    throw new Error(`Timeout aguardando ${label}. Estado atual: ${JSON.stringify(snapshot)}`);
  }

  async waitForText(substr, timeoutMs = 15_000) {
    return this.waitFor(
      () => `return (document.body?.innerText || "").includes(${JSON.stringify(substr)});`,
      timeoutMs,
      `texto "${substr}"`,
    );
  }

  async fillById(id, value) {
    await this.waitFor(
      () => `return Boolean(document.getElementById(${JSON.stringify(id)}));`,
      10_000,
      `#${id}`,
    );
    await this.evalJs(`
      const el = document.getElementById(${JSON.stringify(id)});
      const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
      const setter = Object.getOwnPropertyDescriptor(proto, 'value').set;
      setter.call(el, ${JSON.stringify(value)});
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
    `);
  }

  async fillInputByLabel(labelSubstring, value) {
    await this.waitFor(
      () => `
        const labels = Array.from(document.querySelectorAll('label'));
        return labels.some((l) => l.innerText.includes(${JSON.stringify(labelSubstring)}));
      `,
      10_000,
      `label "${labelSubstring}"`,
    );
    await this.evalJs(`
      const labels = Array.from(document.querySelectorAll('label'));
      const label = labels.find((l) => l.innerText.includes(${JSON.stringify(labelSubstring)}));
      const el = label.control || label.querySelector('input, textarea');
      if (!el) throw new Error('Input não encontrado para label');
      const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
      const setter = Object.getOwnPropertyDescriptor(proto, 'value').set;
      setter.call(el, ${JSON.stringify(value)});
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
    `);
  }

  async selectById(id, value) {
    await this.waitFor(
      () => `return Boolean(document.getElementById(${JSON.stringify(id)}));`,
      10_000,
      `select #${id}`,
    );
    await this.evalJs(`
      const el = document.getElementById(${JSON.stringify(id)});
      const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set;
      setter.call(el, ${JSON.stringify(value)});
      el.dispatchEvent(new Event('change', { bubbles: true }));
    `);
  }

  async selectByLabel(labelSubstring, value) {
    await this.waitFor(
      () => `
        const labels = Array.from(document.querySelectorAll('label'));
        const l = labels.find((x) => x.innerText.includes(${JSON.stringify(labelSubstring)}));
        const s = l?.control || l?.querySelector('select');
        return Boolean(s && Array.from(s.options).some((o) => o.value === ${JSON.stringify(value)}));
      `,
      10_000,
      `select "${labelSubstring}" -> "${value}"`,
    );
    await this.evalJs(`
      const labels = Array.from(document.querySelectorAll('label'));
      const label = labels.find((l) => l.innerText.includes(${JSON.stringify(labelSubstring)}));
      const el = label.control || label.querySelector('select');
      const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set;
      setter.call(el, ${JSON.stringify(value)});
      el.dispatchEvent(new Event('change', { bubbles: true }));
    `);
  }

  async checkByLabel(labelSubstring) {
    await this.waitFor(
      () => `
        const labels = Array.from(document.querySelectorAll('label'));
        return labels.some((l) => l.innerText.includes(${JSON.stringify(labelSubstring)}));
      `,
      10_000,
      `checkbox "${labelSubstring}"`,
    );
    await this.evalJs(`
      const labels = Array.from(document.querySelectorAll('label'));
      const label = labels.find((l) => l.innerText.includes(${JSON.stringify(labelSubstring)}));
      const input = label.control || label.querySelector('input[type="checkbox"]');
      if (!input.checked) input.click();
    `);
  }

  async clickButton(textSubstring) {
    const target = textSubstring.toLowerCase();
    await this.waitFor(
      () => `
        const buttons = Array.from(document.querySelectorAll('button'));
        return buttons.some((b) => !b.disabled && b.innerText.toLowerCase().includes(${JSON.stringify(target)}));
      `,
      15_000,
      `botão "${textSubstring}"`,
    );
    await this.evalJs(`
      const buttons = Array.from(document.querySelectorAll('button'));
      const btn = buttons.find((b) => !b.disabled && b.innerText.toLowerCase().includes(${JSON.stringify(target)}));
      btn.click();
    `);
  }

  async clickButtonInsidePersonCard(personId, buttonText) {
    await this.waitFor(
      () => `
        const card = document.querySelector('[data-person-id="' + ${JSON.stringify(personId)} + '"]');
        return Boolean(card && card.querySelector('button'));
      `,
      10_000,
      `card Pessoa ${personId}`,
    );
    await this.evalJs(`
      const card = document.querySelector('[data-person-id="' + ${JSON.stringify(personId)} + '"]');
      const btn = Array.from(card.querySelectorAll('button')).find((b) => b.innerText.includes(${JSON.stringify(buttonText)}));
      btn.click();
    `);
  }

  async clickLink(textSubstring) {
    const target = textSubstring.toLowerCase();
    await this.waitFor(
      () => `
        const links = Array.from(document.querySelectorAll('a'));
        return links.some((a) => a.innerText.toLowerCase().includes(${JSON.stringify(target)}));
      `,
      15_000,
      `link "${textSubstring}"`,
    );
    await this.evalJs(`
      const links = Array.from(document.querySelectorAll('a'));
      const a = links.find((x) => x.innerText.toLowerCase().includes(${JSON.stringify(target)}));
      a.click();
    `);
  }

  async login(email, password) {
    await this.goto("/login");
    await this.fillById("email", email);
    await this.fillById("password", password);
    await this.clickButton("Entrar");
    await this.waitFor(
      () =>
        `return location.pathname.startsWith('/dashboard') && document.body.innerText.toLowerCase().includes('portal ipcc');`,
      15_000,
      `login ${email}`,
    );
  }
}

async function createActor(cdp, origin, sharedContextId) {
  const browserContextId =
    sharedContextId ?? (await cdp.send("Target.createBrowserContext")).browserContextId;
  const { targetId } = await cdp.send("Target.createTarget", {
    url: "about:blank",
    browserContextId,
  });
  const { sessionId } = await cdp.send("Target.attachToTarget", { targetId, flatten: true });
  await cdp.send("Page.enable", {}, sessionId);
  await cdp.send("Runtime.enable", {}, sessionId);
  return new BrowserActor(cdp, browserContextId, targetId, sessionId, origin);
}

async function launchChrome(userDataDir) {
  const chromeBin = findChrome();
  const proc = spawn(
    chromeBin,
    [
      "--headless=new",
      "--remote-debugging-port=0",
      "--no-first-run",
      "--no-default-browser-check",
      "--disable-gpu",
      "--disable-background-networking",
      "--disable-component-update",
      "--no-proxy-server",
      "--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1",
      `--user-data-dir=${userDataDir}`,
      "about:blank",
    ],
    { stdio: ["ignore", "pipe", "pipe"] },
  );

  const wsUrl = await new Promise((resolve, reject) => {
    let stderr = "";
    const timer = setTimeout(() => {
      reject(new Error(`Chrome não iniciou CDP em 15s. stderr=${stderr}`));
    }, 15_000);
    proc.stderr.on("data", (chunk) => {
      stderr += chunk.toString();
      const match = stderr.match(/DevTools listening on (ws:\/\/[^\s]+)/);
      if (match) {
        clearTimeout(timer);
        resolve(match[1]);
      }
    });
    proc.once("exit", (code) => {
      clearTimeout(timer);
      reject(new Error(`Chrome saiu cedo com código ${code}. stderr=${stderr}`));
    });
  });

  return { proc, wsUrl };
}

async function main() {
  if (!fs.existsSync(path.join(BUNDLE_DIR, "index.js"))) {
    throw new Error("Bundle compilado não encontrado. Execute `npm run build` antes desta prova.");
  }

  const ephemeralMfaKey = crypto.randomBytes(32).toString("base64");
  const ephemeralPasswords = {
    memberA: `FictA1!${crypto.randomBytes(6).toString("hex")}`,
    memberB: `FictB1!${crypto.randomBytes(6).toString("hex")}`,
    pastor: `FictP1!${crypto.randomBytes(6).toString("hex")}`,
  };

  const modules = collectWorkerModules(BUNDLE_DIR);
  const mf = new Miniflare({
    host: "127.0.0.1",
    port: 0,
    workers: [
      {
        config: {
          name: "ipcasacaiada",
          compatibilityDate: "2026-12-07",
          manifest: {
            mainModule: "index.js",
            modulesRoot: BUNDLE_DIR,
            modules,
          },
          assets: {
            directory: ASSETS_DIR,
            hasUserWorker: true,
          },
          env: {
            DB: { type: "d1", name: "website-chrome-proof" },
            BULLETINS_BUCKET: { type: "r2", name: "ipcc-bulletins-private-proof" },
            EDITORIAL_MFA_ENCRYPTION_KEY: { type: "text", value: ephemeralMfaKey },
            RESEND_API_KEY: { type: "text", value: "" },
            EMAIL_FROM: {
              type: "text",
              value: "Igreja Presbiteriana de Casa Caiada <nao-responda@send.ipcasacaiada.org.br>",
            },
          },
        },
      },
    ],
  });

  const chromeProfileDir = fs.mkdtempSync(path.join(os.tmpdir(), "ipcc-chrome-proof-"));
  let chromeProc = null;
  let cdp = null;

  try {
    const workerUrl = await mf.ready;
    const origin = workerUrl.origin;
    const db = await mf.getD1Database("DB");

    // 1) Aplica todas as migrações 0001..0008 em D1 local real
    const migrationFiles = fs
      .readdirSync(MIGRATIONS_DIR)
      .filter((f) => f.endsWith(".sql"))
      .sort();
    assert.ok(migrationFiles.includes("0008_adult_recadastro.sql"), "Migração 0008 ausente");
    for (const file of migrationFiles) {
      const sql = fs.readFileSync(path.join(MIGRATIONS_DIR, file), "utf8");
      for (const stmt of splitSqlStatements(sql)) {
        await db.prepare(stmt).run();
      }
    }

    // 2) Semeia contas fictícias com senhas PBKDF2 efêmeras e dois homônimos institucionais
    const memberAId = "50000000-0000-4000-8000-000000000001";
    const memberBId = "50000000-0000-4000-8000-000000000002";
    const pastorId = "50000000-0000-4000-8000-000000000003";
    const personAId = "60000000-0000-4000-8000-000000000001";
    const personBId = "60000000-0000-4000-8000-000000000002";

    const accounts = [
      {
        id: memberAId,
        email: "maria.a.ficticia@example.invalid",
        name: "Maria Silva Fictícia",
        password: ephemeralPasswords.memberA,
        membershipStatus: "visitor",
        role: "visitor",
      },
      {
        id: memberBId,
        email: "maria.b.ficticia@example.invalid",
        name: "Maria Silva Fictícia",
        password: ephemeralPasswords.memberB,
        membershipStatus: "member",
        role: "member",
      },
      {
        id: pastorId,
        email: "pastor.ficticio@example.invalid",
        name: "Rev. Paulo Fictício",
        password: ephemeralPasswords.pastor,
        membershipStatus: "member",
        role: "pastor",
      },
    ];

    for (const acc of accounts) {
      const hash = await hashPassword(acc.password);
      await db
        .prepare(
          `INSERT INTO users (id, email, password_hash, active, email_verified_at)
           VALUES (?, ?, ?, 1, '2026-10-01T12:00:00.000Z')`,
        )
        .bind(acc.id, acc.email, hash)
        .run();
      await db
        .prepare(
          `INSERT INTO profiles (id, full_name, email, membership_status, active)
           VALUES (?, ?, ?, ?, 1)`,
        )
        .bind(acc.id, acc.name, acc.email, acc.membershipStatus)
        .run();
      await db
        .prepare(`INSERT INTO user_roles (id, user_id, role, active) VALUES (?, ?, ?, 1)`)
        .bind(crypto.randomUUID(), acc.id, acc.role)
        .run();
    }

    // Dois homônimos no rol com mesmo nome e datas de nascimento distintas
    for (const p of [
      { id: personAId, name: "Maria Silva Fictícia", birth: "1985-03-10" },
      { id: personBId, name: "Maria Silva Fictícia", birth: "1992-07-22" },
    ]) {
      await db
        .prepare(`INSERT INTO persons (id, full_name, birth_date, created_by) VALUES (?, ?, ?, ?)`)
        .bind(p.id, p.name, p.birth, pastorId)
        .run();
      await db
        .prepare(
          `INSERT INTO person_membership (person_id, status, confirmed_by, confirmed_at)
           VALUES (?, ?, ?, ?)`,
        )
        .bind(
          p.id,
          p.id === personAId ? "a_conferir" : "ativo",
          p.id === personAId ? null : pastorId,
          p.id === personAId ? null : "2026-10-01T12:00:00.000Z",
        )
        .run();
      await db
        .prepare(
          `INSERT INTO person_communicant_status (person_id, official_status, confirmed_by, confirmed_at)
           VALUES (?, 'comungante', ?, '2026-10-01T12:00:00.000Z')`,
        )
        .bind(p.id, pastorId)
        .run();
    }
    await db
      .prepare(
        `INSERT INTO person_adult_details (person_id, sex, cpf, mobile, no_phone, full_address, marital_status, children_count)
         VALUES (?, 'Feminino', '52998224725', '81988887777', 0, 'Rua Original Fictícia, 10', 'Solteiro(a)', 0)`,
      )
      .bind(personAId)
      .run();

    // 3) Inicia Chrome headless real com 3 contextos isolados (sessões cookie reais)
    const launched = await launchChrome(chromeProfileDir);
    chromeProc = launched.proc;
    cdp = await CdpClient.connect(launched.wsUrl);

    const actorA = await createActor(cdp, origin);
    const actorB = await createActor(cdp, origin);
    const actorPastor = await createActor(cdp, origin);

    await actorA.login("maria.a.ficticia@example.invalid", ephemeralPasswords.memberA);
    await actorB.login("maria.b.ficticia@example.invalid", ephemeralPasswords.memberB);
    await actorPastor.login("pastor.ficticio@example.invalid", ephemeralPasswords.pastor);

    // Two tabs in the same Chrome profile share the session cookie.
    await actorA.goto("/dashboard/recadastro");
    await actorA.waitForText("Começar recadastro");
    await actorA.fillById("rec-full-name", "Rascunho temporário da primeira conta");
    // Retain a real response briefly to check the state during and after a focus refresh.
    await actorA.evalJs(`
      const originalFetch = window.fetch;
      window.fetch = async (...args) => {
        const response = await originalFetch.apply(window, args);
        if (new URL(response.url).pathname.replace(/\\/$/, '') === '/api/recadastro/me') {
          window.fetch = originalFetch;
          await new Promise(resolve => { window.releaseRecadastroRead = resolve; });
        }
        return response;
      };
      window.dispatchEvent(new Event('focus'));
    `);
    await actorA.waitForText("Verificando sua conta");
    await actorA.waitFor(() => "return typeof window.releaseRecadastroRead === 'function'");
    assert.equal(
      await actorA.evalJs("return document.getElementById('rec-full-name') === null;"),
      true,
    );
    await actorA.evalJs("window.releaseRecadastroRead();");
    await actorA.waitFor(
      () =>
        "return document.getElementById('rec-full-name')?.value === 'Rascunho temporário da primeira conta'",
    );
    const switcher = await createActor(cdp, origin, actorA.browserContextId);
    await switcher.goto("/dashboard");
    await switcher.clickButton("Sair");
    await switcher.waitFor(() => "return location.pathname === '/login'");
    await switcher.login("maria.b.ficticia@example.invalid", ephemeralPasswords.memberB);
    await actorA.clickButton("Salvar rascunho");
    await actorA.waitFor(
      () =>
        `return document.body.innerText.includes('Rascunho salvo.') || document.getElementById('rec-full-name')?.value === ''`,
    );
    assert.equal(
      (await db.prepare("SELECT COUNT(*) AS n FROM adult_declarations").first()).n,
      0,
      "A mudança de conta na outra aba exige descartar o formulário anterior",
    );
    await switcher.clickButton("Sair");
    await switcher.waitFor(() => "return location.pathname === '/login'");
    await actorA.login("maria.a.ficticia@example.invalid", ephemeralPasswords.memberA);

    // 4) Antes da efetivação: ambas contas (inclusive com homônimo e mesmo CPF) sem acesso a Meus Dados;
    // Member B sem acesso à área pastoral
    await actorA.goto("/dashboard/meus-dados");
    await actorA.waitForText("A consulta exige um vínculo confirmado");

    await actorB.goto("/dashboard/meus-dados");
    await actorB.waitForText("A consulta exige um vínculo confirmado");

    await actorB.goto("/dashboard/recadastros");
    await actorB.waitForText("Acesso restrito");

    // 5) Member A acessa Recadastramento pelo caminho normal do portal, salva rascunho, retoma e envia v1
    await actorA.goto("/dashboard");
    await actorA.clickLink("Recadastramento");
    await actorA.waitForText("Recadastramento individual de adulto");
    await actorA.waitForText("Precisa de ajuda para preencher?");

    await actorA.fillById("rec-full-name", "Maria Silva Fictícia");
    await actorA.fillById("rec-birth", "1985-03-10");
    await actorA.selectById("rec-sex", "Feminino");
    await actorA.fillById("rec-cpf", "529.982.247-25");
    await actorA.fillById("rec-mobile", "(81) 99911-2233");
    await actorA.selectById("rec-marital", "Casado(a)");
    await actorA.fillById("rec-children", "2");
    await actorA.fillById("rec-address", "Rua Provisória V1, 100");
    await actorA.clickButton("Salvar rascunho");
    await actorA.waitForText("Rascunho salvo.");

    // Retoma após recarregar página
    await actorA.reload();
    await actorA.waitForText("Meu rascunho");
    const resumedAddress = await actorA.evalJs(
      `return document.getElementById('rec-address').value;`,
    );
    assert.equal(resumedAddress, "Rua Provisória V1, 100");

    await actorA.clickButton("Revisar envio");
    await actorA.waitForText("Confira antes de enviar");
    await actorA.clickButton("Confirmar envio provisório");
    await actorA.waitForText("Versão enviada 1");
    await actorA.waitForText("Prazo informativo da conferência (60 dias desde o primeiro envio)");

    // Meus Dados segue bloqueado antes da efetivação pastoral!
    await actorA.goto("/dashboard/meus-dados");
    await actorA.waitForText("A consulta exige um vínculo confirmado");

    // Outra conta (Member B, mesmo nome!) não vê o rascunho/envio de Member A
    await actorB.goto("/dashboard/recadastro");
    await actorB.waitForText("Começar recadastro");

    // 6) Pastor abre Declarações enviadas pelo portal, assume e examina v1 (testando obsolescência!)
    await actorPastor.goto("/dashboard");
    await actorPastor.clickLink("Declarações enviadas");
    await actorPastor.waitForText("Fila de conferência");
    await actorPastor.clickButton("Ver envio de Maria Silva Fictícia");
    await actorPastor.waitForText("Última versão enviada");
    await actorPastor.clickButton("Assumir para mim");
    await actorPastor.waitForText("Você é o responsável por esta declaração.");

    // Busca homônimos e confirma que AMBOS aparecem com nascimentos distintos
    await actorPastor.fillInputByLabel("Buscar Pessoa pelo nome", "Maria");
    await actorPastor.clickButton("Buscar no rol");
    await actorPastor.waitForText('2 Pessoa(s) encontradas para "Maria".');
    await actorPastor.waitForText("10/03/1985");
    await actorPastor.waitForText("22/07/1992");

    // Examina personA (1985-03-10) contra v1
    await actorPastor.clickButtonInsidePersonCard(personAId, "Conferir esta Pessoa");
    await actorPastor.clickButton("Examinar ficha institucional atual");
    await actorPastor.waitForText("Rua Provisória V1, 100");

    await actorPastor.waitForText("Alterar situação no rol");
    await actorPastor.evalJs(
      `Array.from(document.querySelectorAll('summary')).find(s => s.textContent.includes('Alterar situação no rol')).click();`,
    );
    await actorPastor.selectByLabel("Nova situação no rol", "ativo");
    await actorPastor.checkByLabel("Conferi a identidade e a nova situação desta Pessoa");
    await actorPastor.clickButton("Confirmar alteração no rol");
    await actorPastor.waitForText("Situação atualizada no rol.");
    assert.equal(
      (
        await db
          .prepare("SELECT count(*) AS n FROM person_account_links WHERE status='confirmed'")
          .first()
      ).n,
      0,
    );
    await actorPastor.clickButton("Examinar ficha institucional atual");
    await actorPastor.waitForText("Rua Original Fictícia, 10");

    // 7) DISPUTA / OBSOLESCÊNCIA: Member A envia v2 ANTES de Pastor confirmar v1!
    await actorA.goto("/dashboard/recadastro");
    await actorA.clickButton("Criar correção");
    await actorA.fillById("rec-address", "Rua Efetivada V2, 250");
    await actorA.clickButton("Revisar envio");
    await actorA.clickButton("Reenviar correção");
    await actorA.waitForText("Versão enviada 2");

    // Pastor tenta concluir usando o exame obsoleto de v1 -> bloqueado sem gravar decisão!
    await actorPastor.selectByLabel("Método de conferência de identidade", "document_checked");
    await actorPastor.selectByLabel("Resultado institucional", "fechado_como_membro");
    await actorPastor.checkByLabel("Confirmar vínculo da conta declarante");
    await actorPastor.checkByLabel("Confirmei explicitamente a identidade da Pessoa correta");
    await actorPastor.clickButton("Confirmar conclusão deste ciclo");
    await actorPastor.waitForText("A declaração mudou antes da conclusão");

    const decisionsAfterStale = await db
      .prepare("SELECT COUNT(*) AS n FROM adult_conference_decisions")
      .first();
    assert.equal(decisionsAfterStale.n, 0, "Decisão obsoleta não pode gravar no banco");

    // 8) Pastor reexamina v2 sobre o homônimo CORRETO (personA, 1985-03-10) e conclui explicitamente!
    await actorPastor.waitForText("Rua Efetivada V2, 250");
    await actorPastor.fillInputByLabel("Buscar Pessoa pelo nome", "Maria");
    await actorPastor.clickButton("Buscar no rol");
    await actorPastor.clickButtonInsidePersonCard(personAId, "Conferir esta Pessoa");
    await actorPastor.clickButton("Examinar ficha institucional atual");
    await actorPastor.waitForText("Rua Original Fictícia, 10");
    await actorPastor.selectByLabel("Método de conferência de identidade", "document_checked");
    await actorPastor.selectByLabel("Resultado institucional", "fechado_como_membro");
    await actorPastor.checkByLabel("Confirmar vínculo da conta declarante");
    await actorPastor.checkByLabel("Confirmei explicitamente a identidade da Pessoa correta");
    await actorPastor.clickButton("Confirmar conclusão deste ciclo");
    await actorPastor.waitForText("Conferência concluída");

    // 9) EFEITO APÓS CONFIRMAÇÃO: Meus Dados de Member A reflete a ficha certa;
    // Member B (homônimo!) segue sem acesso e personB permanece intacta!
    await actorA.goto("/dashboard/meus-dados");
    await actorA.waitForText("Ficha oficial");
    await actorA.waitForText("Rua Efetivada V2, 250");
    await actorA.waitForText("81999112233");
    await actorA.waitForText("Membro ativo");
    await actorA.waitForText("10/03/1985");

    // Aviso interno D36 presente para Member A
    await actorA.goto("/dashboard/avisos");
    await actorA.waitForText("Cadastro institucional atualizado");

    await actorA.evalJs(`
      const originalFetch = window.fetch;
      window.fetch = (...args) => {
        if (new URL(args[0], location.href).pathname === '/api/recadastro/notices') {
          window.fetch = originalFetch;
          return Promise.resolve(new Response(null, { status: 503 }));
        }
        return originalFetch.apply(window, args);
      };
      window.dispatchEvent(new Event('focus'));
    `);
    await actorA.waitForText("Não foi possível consultar os avisos cadastrais.");
    await actorA.clickButton("Atualizar avisos");
    await actorA.clickButton("Cadastro institucional atualizado");
    await actorA.waitForText("Ficha oficial");
    await actorA.goto("/dashboard/avisos");
    await actorA.waitForText("Lido");
    // Member B segue sem acesso (negativa entre duas contas mesmo com homônimo)
    await actorB.goto("/dashboard/meus-dados");
    await actorB.waitForText("A consulta exige um vínculo confirmado");

    const personBDetails = await db
      .prepare("SELECT * FROM person_adult_details WHERE person_id = ?")
      .bind(personBId)
      .first();
    assert.equal(personBDetails, null, "Homônimo B não pode sofrer alteração");

    await db
      .prepare("UPDATE user_roles SET active = 0 WHERE user_id = ? AND role = 'pastor'")
      .bind(pastorId)
      .run();
    await actorPastor.evalJs("window.dispatchEvent(new Event('focus'));");
    await actorPastor.waitForText("Acesso restrito");
    assert.equal(
      await actorPastor.evalJs("return document.body.innerText.includes('Maria Silva Fictícia');"),
      false,
    );

    // 10) SESSÃO EXPIRADA no Chrome: expira sessões no D1 e valida bloqueio imediato (UI + 401)
    await db
      .prepare("DELETE FROM sessions WHERE user_id IN (?, ?)")
      .bind(pastorId, memberAId)
      .run();

    await actorA.goto("/dashboard/meus-dados");
    const expiredAStatus = await actorA.evalJs(`
      const res = await fetch('/api/recadastro/me/official', { credentials: 'same-origin' });
      return res.status;
    `);
    assert.equal(expiredAStatus, 401, "Sessão expirada de Member A deve receber 401");

    await actorPastor.goto("/dashboard/recadastros");
    const expiredPStatus = await actorPastor.evalJs(`
      const res = await fetch('/api/recadastro/pastoral/queue', { credentials: 'same-origin' });
      return res.status;
    `);
    assert.equal(expiredPStatus, 401, "Sessão expirada de Pastor deve receber 401");

    // 11) Smoke de regressão dos demais fluxos públicos no Worker compilado
    const [boletinsRes, devocionaisRes, gabineteDeniedRes] = await Promise.all([
      fetch(`${origin}/boletins`),
      fetch(`${origin}/devocionais`),
      fetch(`${origin}/api/gabinete/access`),
    ]);
    assert.equal(boletinsRes.status, 200, "Rota /boletins preservada");
    assert.equal(devocionaisRes.status, 200, "Rota /devocionais preservada");
    assert.equal(gabineteDeniedRes.status, 401, "API /api/gabinete/access exige sessão");

    console.log(
      JSON.stringify(
        {
          ok: true,
          workerOrigin: origin,
          migrationsApplied: migrationFiles,
          checks: [
            "active_account_keeps_unsaved_form_after_focus_check",
            "notice_retry_and_read_after_opening_official_record",
            "account_change_in_another_tab_discards_previous_form",
            "pastoral_role_revoked_on_return_hides_queue",
            "before_confirmation_meus_dados_denied_both_homonym_accounts",
            "member_b_pastoral_denied_and_declaration_isolated",
            "draft_save_resume_and_provisional_submit_v1_with_60d_deadline",
            "pastoral_homonym_disambiguation_two_persons_same_name",
            "membership_confirmed_as_separate_act_without_linking_account",
            "stale_v1_conclusion_blocked_after_v2_resubmission_zero_partial_writes",
            "explicit_v2_conclusion_updates_right_person_and_links_account",
            "meus_dados_reflects_change_only_after_confirmation_and_d36_notice",
            "homonym_account_b_remains_denied_and_person_b_untouched",
            "expired_sessions_rejected_with_401_for_member_and_pastor",
            "public_routes_boletins_devocionais_and_gabinete_preserved",
          ],
        },
        null,
        2,
      ),
    );
  } finally {
    if (cdp) cdp.close();
    if (chromeProc) chromeProc.kill("SIGTERM");
    await mf.dispose();
    fs.rmSync(chromeProfileDir, { recursive: true, force: true });
  }
}

main().catch((error) => {
  console.error("[chrome-proof] FALHA:", error);
  process.exit(1);
});
