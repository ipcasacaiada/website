import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { describe, expect, it } from "vitest";
import type { PastoralEditorIdentity } from "@/server/editorial-access";
import {
  libraryLocation,
  libraryQueryFromLocation,
  libraryQuerySuffix,
  parseCatalogueSearch,
  stringifyCatalogueSearch,
} from "./library-location";
import { defaultLibraryQuery, type LibraryPage } from "./library-query";
import type {
  ContentBlock,
  EditorDevotionalDocument,
  EditorDevotionalEntry,
  PublicDevotionalDocument,
} from "./model";
import { createDevotionalService } from "./service.server";

const ORIGIN = "http://localhost:3000";
const REPO_ROOT = path.resolve(import.meta.dirname, "../../..");

const MIGRATIONS = [
  "0001_initial.sql",
  "0002_seed.sql",
  "0003_auth_email.sql",
  "0004_editorial_mfa.sql",
  "0005_bulletins.sql",
  "0006_devotionals.sql",
] as const;

class SqliteD1Statement {
  readonly #db: DatabaseSync;
  readonly #sql: string;
  #params: unknown[] = [];

  constructor(db: DatabaseSync, sql: string) {
    this.#db = db;
    this.#sql = sql;
  }

  bind(...values: unknown[]): this {
    this.#params = values;
    return this;
  }

  async first<T = Record<string, unknown>>(): Promise<T | null> {
    const row = this.#db.prepare(this.#sql).get(...(this.#params as never[]));
    return (row as T | undefined) ?? null;
  }

  async all<T = Record<string, unknown>>(): Promise<{ results: T[] }> {
    const rows = this.#db.prepare(this.#sql).all(...(this.#params as never[]));
    return { results: rows as T[] };
  }

  async run(): Promise<{ success: true; meta: { changes: number } }> {
    const result = this.#db.prepare(this.#sql).run(...(this.#params as never[]));
    return { success: true, meta: { changes: Number(result.changes ?? 0) } };
  }
}

function createMemoryD1() {
  const raw = new DatabaseSync(":memory:");
  raw.exec("PRAGMA foreign_keys = ON;");
  for (const file of MIGRATIONS) {
    raw.exec(fs.readFileSync(path.join(REPO_ROOT, "migrations", file), "utf8"));
  }
  const db = {
    prepare(sql: string) {
      return new SqliteD1Statement(raw, sql);
    },
    async batch(statements: SqliteD1Statement[]) {
      raw.exec("BEGIN IMMEDIATE");
      try {
        const results = [];
        for (const stmt of statements) {
          results.push(await stmt.run());
        }
        raw.exec("COMMIT");
        return results;
      } catch (err) {
        raw.exec("ROLLBACK");
        throw err;
      }
    },
  } as unknown as D1Database;

  return { db, raw };
}

function seedUser(raw: DatabaseSync, id: string, email: string) {
  raw
    .prepare(
      `INSERT INTO users (id, email, password_hash, active, email_verified_at)
       VALUES (?, ?, 'pbkdf2$210000$salt$hash', 1, '2026-01-01T00:00:00.000Z')`,
    )
    .run(id, email);
  raw
    .prepare(
      `INSERT INTO profiles (id, full_name, email, membership_status, active)
       VALUES (?, ?, ?, 'member', 1)`,
    )
    .run(id, `Fictício ${id}`, email);
}

function sampleBlocks(text: string): ContentBlock[] {
  return [
    { id: "11111111-1111-4111-8111-111111111111", type: "paragraph", text },
    {
      id: "22222222-2222-4222-8222-222222222222",
      type: "heading",
      level: 2,
      text: "Aplicação semanal",
    },
    {
      id: "33333333-3333-4333-8333-333333333333",
      type: "list",
      ordered: false,
      items: ["Orar em família", "Ler o texto bíblico"],
    },
    {
      id: "44444444-4444-4444-8444-444444444444",
      type: "link",
      text: "Ver agenda semanal",
      href: "/agenda",
    },
  ];
}

describe("Devocionais e Estudos service (IPCC-0026)", () => {
  it("starts with zero fake public content after migrations 0001..0006", async () => {
    const { db, raw } = createMemoryD1();
    try {
      const service = createDevotionalService({
        db,
        requireEditor: async () => {
          throw new Response(JSON.stringify({ error: "unauthenticated" }), { status: 401 });
        },
      });

      const page = await service.readPublicLibrary(defaultLibraryQuery);
      expect(page.total).toBe(0);
      expect(page.pageCount).toBe(0);
      expect(page.items).toEqual([]);
      expect(page.authors).toEqual([]);
      expect(page.periods).toEqual([]);
    } finally {
      raw.close();
    }
  });

  it("enforces role boundaries, elder own-draft isolation, draft-over-published isolation, CAS conflicts and withdrawal 404", async () => {
    const { db, raw } = createMemoryD1();
    try {
      const pastorId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
      const elderAId = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
      const elderBId = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
      seedUser(raw, pastorId, "pastor@example.invalid");
      seedUser(raw, elderAId, "presbitero-a@example.invalid");
      seedUser(raw, elderBId, "presbitero-b@example.invalid");

      let currentActor: PastoralEditorIdentity | Response = {
        userId: elderAId,
        capabilities: { canEdit: true, canPublish: false, canWithdraw: false },
      };
      let currentNow = new Date("2026-12-10T15:00:00.000Z");

      const service = createDevotionalService({
        db,
        now: () => currentNow,
        requireEditor: async () => {
          if (currentActor instanceof Response) throw currentActor;
          return currentActor;
        },
      });

      // 1. Presbítero A cria rascunho privado
      const createRes = await service.handleEditorCollection(
        new Request(`${ORIGIN}/api/devocionais/editor`, {
          method: "POST",
          headers: { Origin: ORIGIN, "Content-Type": "application/json" },
          body: JSON.stringify({
            expectedRevision: 0,
            draft: {
              kind: "devocional",
              title: "Paz em meio à tempestade",
              summary: "Reflexão fictícia sobre confiança em Deus.",
              authorDisplayName: "Pb. Lucas Fictício",
              bodyBlocks: sampleBlocks("Primeiro texto completo do rascunho v1."),
              attachments: [],
            },
          }),
        }),
      );
      expect(createRes.status).toBe(201);
      const draftV1 = (await createRes.json()) as EditorDevotionalDocument;
      expect(draftV1.status).toBe("draft");
      expect(draftV1.revision).toBe(1);
      expect(draftV1.permissions).toEqual({
        canEdit: true,
        canPublish: false,
        canWithdraw: false,
      });

      // Rascunho NUNCA vaza para anônimos (lista e leitura direta por slug)
      const publicWhileDraft = await service.readPublicLibrary(defaultLibraryQuery);
      expect(publicWhileDraft.total).toBe(0);
      expect(
        (
          await service.handlePublicArticle(
            new Request(`${ORIGIN}/api/devocionais/${draftV1.slug}`),
            draftV1.slug,
          )
        ).status,
      ).toBe(404);

      // 2. Presbítero A NÃO pode publicar nem retirar o próprio rascunho
      const elderPublishRes = await service.handleEditorItem(
        new Request(`${ORIGIN}/api/devocionais/editor/${draftV1.id}`, {
          method: "POST",
          headers: { Origin: ORIGIN, "Content-Type": "application/json" },
          body: JSON.stringify({ action: "publish", expectedRevision: 1 }),
        }),
        draftV1.id,
      );
      expect(elderPublishRes.status).toBe(403);

      // 3. Presbítero B NÃO vê nem lê nem edita rascunho do Presbítero A
      currentActor = {
        userId: elderBId,
        capabilities: { canEdit: true, canPublish: false, canWithdraw: false },
      };
      const elderBList = (await (
        await service.handleEditorCollection(new Request(`${ORIGIN}/api/devocionais/editor`))
      ).json()) as { items: EditorDevotionalEntry[] };
      expect(elderBList.items).toEqual([]);

      const elderBGet = await service.handleEditorItem(
        new Request(`${ORIGIN}/api/devocionais/editor/${draftV1.id}`),
        draftV1.id,
      );
      expect(elderBGet.status).toBe(403);

      const elderBEdit = await service.handleEditorItem(
        new Request(`${ORIGIN}/api/devocionais/editor/${draftV1.id}`, {
          method: "PUT",
          headers: { Origin: ORIGIN, "Content-Type": "application/json" },
          body: JSON.stringify({
            expectedRevision: 1,
            draft: {
              kind: "devocional",
              title: "Tentativa indevida",
              summary: "Resumo",
              authorDisplayName: "Outro",
              bodyBlocks: sampleBlocks("Texto"),
              attachments: [],
            },
          }),
        }),
        draftV1.id,
      );
      expect(elderBEdit.status).toBe(403);

      // 4. Pastor vê o rascunho do Presbítero A e publica explicitamente
      currentActor = {
        userId: pastorId,
        capabilities: { canEdit: true, canPublish: true, canWithdraw: true },
      };
      currentNow = new Date("2026-12-10T16:00:00.000Z");

      const pastorList = (await (
        await service.handleEditorCollection(new Request(`${ORIGIN}/api/devocionais/editor`))
      ).json()) as { items: EditorDevotionalEntry[] };
      expect(pastorList.items.map((item) => item.id)).toEqual([draftV1.id]);

      const publishV1Res = await service.handleEditorItem(
        new Request(`${ORIGIN}/api/devocionais/editor/${draftV1.id}`, {
          method: "POST",
          headers: { Origin: ORIGIN, "Content-Type": "application/json" },
          body: JSON.stringify({ action: "publish", expectedRevision: 1 }),
        }),
        draftV1.id,
      );
      expect(publishV1Res.status).toBe(200);
      const publishedV1 = (await publishV1Res.json()) as EditorDevotionalDocument;
      expect(publishedV1.status).toBe("published");
      expect(publishedV1.revision).toBe(2);
      expect(publishedV1.publishedVersion).toBe(1);
      expect(publishedV1.publicationRevision).toBe(2);
      expect(publishedV1.hasUnpublishedChanges).toBe(false);

      // Anônimo agora lê o artigo publicado v1
      const anonV1Res = await service.handlePublicArticle(
        new Request(`${ORIGIN}/api/devocionais/${draftV1.slug}`),
        draftV1.slug,
      );
      expect(anonV1Res.status).toBe(200);
      const anonV1 = (await anonV1Res.json()) as PublicDevotionalDocument;
      expect(anonV1.title).toBe("Paz em meio à tempestade");
      expect(anonV1.publicationRevision).toBe(2);
      expect(anonV1.attachments).toEqual([]);

      // 5. Presbítero A edita novo rascunho SOBRE O ITEM JÁ PUBLICADO (sem vazar!)
      currentActor = {
        userId: elderAId,
        capabilities: { canEdit: true, canPublish: false, canWithdraw: false },
      };
      currentNow = new Date("2026-12-10T16:30:00.000Z");

      // Escrita obsoleta (revisão 1 quando atual é 2) é recusada com 409
      const staleSaveRes = await service.handleEditorItem(
        new Request(`${ORIGIN}/api/devocionais/editor/${draftV1.id}`, {
          method: "PUT",
          headers: { Origin: ORIGIN, "Content-Type": "application/json" },
          body: JSON.stringify({
            expectedRevision: 1,
            draft: {
              kind: "devocional",
              title: "Rascunho obsoleto",
              summary: "Resumo",
              authorDisplayName: "Pb. Lucas Fictício",
              bodyBlocks: sampleBlocks("Texto obsoleto"),
              attachments: [],
            },
          }),
        }),
        draftV1.id,
      );
      expect(staleSaveRes.status).toBe(409);

      // Escrita com revisão 2 salva novo rascunho v3 preservando v1 publicada!
      const saveV2Res = await service.handleEditorItem(
        new Request(`${ORIGIN}/api/devocionais/editor/${draftV1.id}`, {
          method: "PUT",
          headers: { Origin: ORIGIN, "Content-Type": "application/json" },
          body: JSON.stringify({
            expectedRevision: 2,
            draft: {
              kind: "devocional",
              title: "RASCUNHO SECRETO EM REVISÃO",
              summary: "Texto privado que nunca deve vazar antes de publicar.",
              authorDisplayName: "Pb. Lucas Fictício",
              bodyBlocks: sampleBlocks("Palavra-secreta-somente-rascunho-v2."),
              attachments: [],
            },
          }),
        }),
        draftV1.id,
      );
      expect(saveV2Res.status).toBe(200);
      const editedOverPublished = (await saveV2Res.json()) as EditorDevotionalDocument;
      expect(editedOverPublished.status).toBe("published");
      expect(editedOverPublished.revision).toBe(3);
      expect(editedOverPublished.workingVersion).toBe(3);
      expect(editedOverPublished.publishedVersion).toBe(1);
      expect(editedOverPublished.hasUnpublishedChanges).toBe(true);
      expect(editedOverPublished.publishedSnapshot?.title).toBe("Paz em meio à tempestade");

      // Anônimo CONTINUA vendo exclusivamente a v1 publicada e busca por palavra do rascunho v2 retorna 0!
      const anonStillV1 = (await (
        await service.handlePublicArticle(
          new Request(`${ORIGIN}/api/devocionais/${draftV1.slug}`),
          draftV1.slug,
        )
      ).json()) as PublicDevotionalDocument;
      expect(anonStillV1.title).toBe("Paz em meio à tempestade");
      expect(JSON.stringify(anonStillV1)).not.toContain("RASCUNHO SECRETO");

      const searchSecretDraft = await service.readPublicLibrary({
        ...defaultLibraryQuery,
        search: "secreto",
      });
      expect(searchSecretDraft.total).toBe(0);

      // 6. Pastor tenta publicar com revisão obsoleta (2) -> 409; com revisão atual (3) -> publica v2!
      currentActor = {
        userId: pastorId,
        capabilities: { canEdit: true, canPublish: true, canWithdraw: true },
      };
      const stalePublish = await service.handleEditorItem(
        new Request(`${ORIGIN}/api/devocionais/editor/${draftV1.id}`, {
          method: "POST",
          headers: { Origin: ORIGIN, "Content-Type": "application/json" },
          body: JSON.stringify({ action: "publish", expectedRevision: 2 }),
        }),
        draftV1.id,
      );
      expect(stalePublish.status).toBe(409);

      currentNow = new Date("2026-12-10T17:00:00.000Z");
      const publishV2 = await service.handleEditorItem(
        new Request(`${ORIGIN}/api/devocionais/editor/${draftV1.id}`, {
          method: "POST",
          headers: { Origin: ORIGIN, "Content-Type": "application/json" },
          body: JSON.stringify({ action: "publish", expectedRevision: 3 }),
        }),
        draftV1.id,
      );
      expect(publishV2.status).toBe(200);
      const publishedV2 = (await publishV2.json()) as EditorDevotionalDocument;
      expect(publishedV2.revision).toBe(4);
      expect(publishedV2.publishedVersion).toBe(3);
      expect(publishedV2.hasUnpublishedChanges).toBe(false);

      const anonV2 = (await (
        await service.handlePublicArticle(
          new Request(`${ORIGIN}/api/devocionais/${draftV1.slug}`),
          draftV1.slug,
        )
      ).json()) as PublicDevotionalDocument;
      expect(anonV2.title).toBe("RASCUNHO SECRETO EM REVISÃO");
      expect(anonV2.publicationRevision).toBe(4);

      // Republicar a mesma versão sem alteração falha com 409
      const duplicatePublish = await service.handleEditorItem(
        new Request(`${ORIGIN}/api/devocionais/editor/${draftV1.id}`, {
          method: "POST",
          headers: { Origin: ORIGIN, "Content-Type": "application/json" },
          body: JSON.stringify({ action: "publish", expectedRevision: 4 }),
        }),
        draftV1.id,
      );
      expect(duplicatePublish.status).toBe(409);

      // 7. Presbítero A NÃO pode retirar; Pastor retira -> 404 para anônimos e rascunho preservado!
      currentActor = {
        userId: elderAId,
        capabilities: { canEdit: true, canPublish: false, canWithdraw: false },
      };
      const elderWithdraw = await service.handleEditorItem(
        new Request(`${ORIGIN}/api/devocionais/editor/${draftV1.id}`, {
          method: "POST",
          headers: { Origin: ORIGIN, "Content-Type": "application/json" },
          body: JSON.stringify({ action: "withdraw", expectedRevision: 4 }),
        }),
        draftV1.id,
      );
      expect(elderWithdraw.status).toBe(403);

      currentActor = {
        userId: pastorId,
        capabilities: { canEdit: true, canPublish: true, canWithdraw: true },
      };
      const withdrawRes = await service.handleEditorItem(
        new Request(`${ORIGIN}/api/devocionais/editor/${draftV1.id}`, {
          method: "POST",
          headers: { Origin: ORIGIN, "Content-Type": "application/json" },
          body: JSON.stringify({ action: "withdraw", expectedRevision: 4 }),
        }),
        draftV1.id,
      );
      expect(withdrawRes.status).toBe(200);
      const withdrawn = (await withdrawRes.json()) as EditorDevotionalDocument;
      expect(withdrawn.status).toBe("withdrawn");
      expect(withdrawn.revision).toBe(5);
      expect(withdrawn.publishedVersion).toBeNull();
      expect(withdrawn.publishedSnapshot).toBeNull();
      expect(withdrawn.draft.title).toBe("RASCUNHO SECRETO EM REVISÃO");

      // Retirada devolve 404 para anônimos e some da biblioteca
      expect(
        (
          await service.handlePublicArticle(
            new Request(`${ORIGIN}/api/devocionais/${draftV1.slug}`),
            draftV1.slug,
          )
        ).status,
      ).toBe(404);
      expect((await service.readPublicLibrary(defaultLibraryQuery)).total).toBe(0);

      // Falha de validação: anexos não vazios, URL insegura e Cross-Origin são rejeitados
      const rejectAttachments = await service.handleEditorCollection(
        new Request(`${ORIGIN}/api/devocionais/editor`, {
          method: "POST",
          headers: { Origin: ORIGIN, "Content-Type": "application/json" },
          body: JSON.stringify({
            expectedRevision: 0,
            draft: {
              kind: "estudo",
              title: "Com anexo",
              summary: "Teste",
              authorDisplayName: "Rev. Teste",
              bodyBlocks: sampleBlocks("Corpo"),
              attachments: [{ id: "fake" }],
            },
          }),
        }),
      );
      expect(rejectAttachments.status).toBe(400);

      const rejectJavascriptUrl = await service.handleEditorCollection(
        new Request(`${ORIGIN}/api/devocionais/editor`, {
          method: "POST",
          headers: { Origin: ORIGIN, "Content-Type": "application/json" },
          body: JSON.stringify({
            expectedRevision: 0,
            draft: {
              kind: "estudo",
              title: "Link malicioso",
              summary: "Teste",
              authorDisplayName: "Rev. Teste",
              bodyBlocks: [
                {
                  id: "55555555-5555-4555-8555-555555555555",
                  type: "link",
                  text: "Clique",
                  href: "javascript:alert(1)",
                },
              ],
              attachments: [],
            },
          }),
        }),
      );
      expect(rejectJavascriptUrl.status).toBe(400);

      const rejectCrossOrigin = await service.handleEditorCollection(
        new Request(`${ORIGIN}/api/devocionais/editor`, {
          method: "POST",
          headers: { Origin: "https://evil.invalid", "Content-Type": "application/json" },
          body: JSON.stringify({ expectedRevision: 0, draft: {} }),
        }),
      );
      expect(rejectCrossOrigin.status).toBe(403);
    } finally {
      raw.close();
    }
  });

  it("matches reference search, Recife month bucketing, ordering, pagination, slug regex and search param codec", async () => {
    const { db, raw } = createMemoryD1();
    try {
      const pastorId = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
      seedUser(raw, pastorId, "pastor2@example.invalid");

      let currentNow = new Date("2026-12-01T01:30:00.000Z"); // 2026-11-30 22:30 em America/Recife!
      const service = createDevotionalService({
        db,
        now: () => currentNow,
        requireEditor: async () => ({
          userId: pastorId,
          capabilities: { canEdit: true, canPublish: true, canWithdraw: true },
        }),
      });

      const createAndPublish = async (
        isoTime: string,
        kind: "devocional" | "estudo" | "editorial",
        title: string,
        summary: string,
        author: string,
      ) => {
        currentNow = new Date(isoTime);
        const created = (await (
          await service.handleEditorCollection(
            new Request(`${ORIGIN}/api/devocionais/editor`, {
              method: "POST",
              headers: { Origin: ORIGIN, "Content-Type": "application/json" },
              body: JSON.stringify({
                expectedRevision: 0,
                draft: {
                  kind,
                  title,
                  summary,
                  authorDisplayName: author,
                  bodyBlocks: sampleBlocks(`Corpo completo de ${title}.`),
                  attachments: [],
                },
              }),
            }),
          )
        ).json()) as EditorDevotionalDocument;

        const published = (await (
          await service.handleEditorItem(
            new Request(`${ORIGIN}/api/devocionais/editor/${created.id}`, {
              method: "POST",
              headers: { Origin: ORIGIN, "Content-Type": "application/json" },
              body: JSON.stringify({ action: "publish", expectedRevision: 1 }),
            }),
            created.id,
          )
        ).json()) as EditorDevotionalDocument;
        return published;
      };

      // Publicado às 01:30 UTC de 1º dez -> deve cair em 2026-11 no fuso America/Recife!
      const novItem = await createAndPublish(
        "2026-12-01T01:30:00.000Z",
        "devocional",
        "Oração que transforma",
        "Meditação sobre perseverança em oração.",
        "Rev. André Fictício",
      );
      const decStudy = await createAndPublish(
        "2026-12-05T14:00:00.000Z",
        "estudo",
        "Graça soberana em Romanos",
        "Estudo expositivo para a igreja.",
        "Rev. Beatriz Fictícia",
      );
      const decEditorial = await createAndPublish(
        "2026-12-09T18:00:00.000Z",
        "editorial",
        "Comunhão e Palavra",
        "Carta pastoral de dezembro.",
        "Rev. André Fictício",
      );

      // Ordenação: mais recente primeiro; períodos DESC; autores por última publicação DESC
      const fullRes = await service.handlePublicLibrary(
        new Request(`${ORIGIN}/api/devocionais`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ...defaultLibraryQuery, pageSize: 2, page: 1 }),
        }),
      );
      expect(fullRes.status).toBe(200);
      const page1 = ((await fullRes.json()) as { outcome: string; payload: LibraryPage }).payload;
      expect(page1.total).toBe(3);
      expect(page1.pageCount).toBe(2);
      expect(page1.items.map((item) => item.id)).toEqual([decEditorial.id, decStudy.id]);
      expect(page1.periods).toEqual([
        { value: "2026-12", label: "dezembro de 2026" },
        { value: "2026-11", label: "novembro de 2026" },
      ]);
      expect(page1.authors).toEqual(["Rev. André Fictício", "Rev. Beatriz Fictícia"]);

      // Página 2
      const page2 = await service.readPublicLibrary({
        ...defaultLibraryQuery,
        pageSize: 2,
        page: 2,
      });
      expect(page2.items.map((item) => item.id)).toEqual([novItem.id]);

      // Filtro por mês em America/Recife (2026-11 captura 2026-12-01T01:30:00.000Z)
      const novOnly = await service.readPublicLibrary({
        ...defaultLibraryQuery,
        period: "2026-11",
      });
      expect(novOnly.items.map((item) => item.id)).toEqual([novItem.id]);
      // Facetas permanecem com o corpus publicado completo
      expect(novOnly.periods).toHaveLength(2);

      // Busca pt-BR case-insensitive com acentos
      const searchPtBr = await service.readPublicLibrary({
        ...defaultLibraryQuery,
        search: "GRAÇA",
      });
      expect(searchPtBr.items.map((item) => item.id)).toEqual([decStudy.id]);

      const searchAccent = await service.readPublicLibrary({
        ...defaultLibraryQuery,
        search: "oração",
      });
      expect(searchAccent.items.map((item) => item.id)).toEqual([novItem.id]);

      // Filtro por tipo
      const studyOnly = await service.readPublicLibrary({
        ...defaultLibraryQuery,
        kind: "estudo",
      });
      expect(studyOnly.items.map((item) => item.id)).toEqual([decStudy.id]);

      // Slug inválido retorna 404
      expect(
        (
          await service.handlePublicArticle(
            new Request(`${ORIGIN}/api/devocionais/BAD_SLUG`),
            "BAD_SLUG",
          )
        ).status,
      ).toBe(404);
      expect(
        (
          await service.handlePublicArticle(
            new Request(`${ORIGIN}/api/devocionais/${"a".repeat(121)}`),
            "a".repeat(121),
          )
        ).status,
      ).toBe(404);

      // Codec de URL preserva buscas literais numéricas e parâmetros de retorno
      const parsedSearch = parseCatalogueSearch(
        "?buscaPastoral=123&tipo=estudo&periodo=2026-12&pagina=2",
      );
      const validated = libraryLocation(parsedSearch);
      expect(validated).toEqual({
        buscaPastoral: "123",
        tipo: "estudo",
        autoriaPastoral: undefined,
        periodo: "2026-12",
        pagina: 2,
      });
      const query = libraryQueryFromLocation(validated);
      expect(libraryQuerySuffix(query)).toBe(
        "?buscaPastoral=123&tipo=estudo&periodo=2026-12&pagina=2",
      );
      expect(stringifyCatalogueSearch({ buscaPastoral: "123", tipo: "estudo" })).toBe(
        "?buscaPastoral=123&tipo=estudo",
      );
    } finally {
      raw.close();
    }
  });
});
