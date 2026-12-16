import type { ReactNode } from "react";
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  RouterProvider,
} from "@tanstack/react-router";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/contexts/AuthContext", () => ({
  useAuth: () => ({
    user: null,
    session: null,
    profile: null,
    roles: [],
    loading: false,
    isAuthenticated: false,
    hasRole: () => false,
    signIn: async () => ({ ok: false as const, error: "" }),
    signUp: async () => ({ ok: false as const, error: "" }),
    signOut: async () => {},
    refreshSession: async () => {},
  }),
}));

import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";
import {
  libraryLocation,
  libraryQueryFromLocation,
  parseCatalogueSearch,
  stringifyCatalogueSearch,
} from "./library-location";
import { buildLibraryPage, defaultLibraryQuery } from "./library-query";
import type { PublicDevotionalDocument, PublicDevotionalSummary } from "./model";
import { PublicDevotionalArticlePage, PublicDevotionalsLibraryPage } from "./public-pages";

async function renderAtPath(initialUrl: string, renderComponent: () => ReactNode) {
  const rootRoute = createRootRoute({
    loader: () => ({ schedule: [] }),
    component: () => <Outlet />,
  });

  const catchAllRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: "$",
    component: () => <>{renderComponent()}</>,
  });

  const indexRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: "/",
    component: () => <>{renderComponent()}</>,
  });

  const router = createRouter({
    routeTree: rootRoute.addChildren([indexRoute, catchAllRoute]),
    history: createMemoryHistory({ initialEntries: [initialUrl] }),
    parseSearch: parseCatalogueSearch,
    stringifySearch: stringifyCatalogueSearch,
  });

  await router.load();
  return renderToStaticMarkup(<RouterProvider router={router} />);
}

describe("SSR HTML sem JavaScript e navegação de Devocionais (IPCC-0026)", () => {
  it("renders initial HTML for /devocionais with native GET form, cards, return links and pagination", async () => {
    const corpus: PublicDevotionalSummary[] = [
      {
        id: "11111111-1111-4111-8111-111111111111",
        slug: "conteudo-11111111-1111-4111-8111-111111111111",
        kind: "devocional",
        title: "Esperança viva no Evangelho",
        summary: "Meditação fictícia sobre esperança em Cristo.",
        authorDisplayName: "Rev. Paulo Fictício",
        publishedAt: "2026-12-10T15:00:00.000Z",
      },
      {
        id: "22222222-2222-4222-8222-222222222222",
        slug: "conteudo-22222222-2222-4222-8222-222222222222",
        kind: "devocional",
        title: "Esperança diária na oração",
        summary: "Segunda meditação fictícia.",
        authorDisplayName: "Rev. Paulo Fictício",
        publishedAt: "2026-12-08T15:00:00.000Z",
      },
    ];

    const query = {
      ...defaultLibraryQuery,
      search: "esperança",
      kind: "devocional" as const,
      period: "2026-12",
      page: 1,
      pageSize: 1,
    };
    const page = buildLibraryPage(corpus, query);

    const html = await renderAtPath(
      "/devocionais?buscaPastoral=esperan%C3%A7a&tipo=devocional&periodo=2026-12",
      () => (
        <PublicDevotionalsLibraryPage
          visit={{ entryQuery: query, replaceQuery: () => {} }}
          initialPage={page}
        />
      ),
    );

    // Formulário nativo sem JS
    expect(html).toContain('method="get"');
    expect(html).toContain('action="/devocionais"');
    expect(html).toContain('name="tipo"');
    expect(html).toContain('name="buscaPastoral"');
    expect(html).toContain('name="periodo"');
    expect(html).toContain('name="autoriaPastoral"');
    expect(html).toContain("Aplicar filtros");
    expect(html).toContain("Limpar filtros");

    // Conteúdo inicial presente no HTML
    expect(html).toContain("Esperança viva no Evangelho");
    expect(html).toContain("Meditação fictícia sobre esperança em Cristo.");
    expect(html).toContain("Por Rev. Paulo Fictício");
    expect(html).toContain("Página 1 de 2");
    expect(html).toContain("2 publicações");

    // Link para artigo carrega query da lista para retorno no celular
    expect(html).toContain(
      "/devocionais/conteudo-11111111-1111-4111-8111-111111111111?buscaPastoral=esperan%C3%A7a&amp;tipo=devocional&amp;periodo=2026-12",
    );
    // Paginação nativa em link <a> sem JS
    expect(html).toContain(
      'href="/devocionais?buscaPastoral=esperan%C3%A7a&amp;tipo=devocional&amp;periodo=2026-12&amp;pagina=2"',
    );
  });

  it("renders initial HTML for /devocionais/$slug with full article, safe links, back link preserving filters and 404 fallback", async () => {
    const libraryQuery = libraryQueryFromLocation(
      libraryLocation({
        buscaPastoral: "graça",
        tipo: "estudo",
        periodo: "2026-12",
        pagina: 2,
      }),
    );

    const article: PublicDevotionalDocument = {
      id: "33333333-3333-4333-8333-333333333333",
      slug: "conteudo-33333333-3333-4333-8333-333333333333",
      kind: "estudo",
      title: "Graça e fidelidade em Salmos",
      summary: "Resumo completo do estudo fictício.",
      authorDisplayName: "Rev. Marcos Fictício",
      publishedAt: "2026-12-09T14:00:00.000Z",
      publicationRevision: 2,
      bodyBlocks: [
        {
          id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
          type: "paragraph",
          text: "Primeiro parágrafo do estudo completo.",
        },
        {
          id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
          type: "heading",
          level: 2,
          text: "Reflexão principal",
        },
        {
          id: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
          type: "list",
          ordered: true,
          items: ["Passo um", "Passo dois"],
        },
        {
          id: "dddddddd-dddd-4ddd-8ddd-dddddddddddd",
          type: "link",
          text: "Agenda da igreja",
          href: "/agenda",
        },
        {
          id: "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee",
          type: "link",
          text: "Link bloqueado",
          href: "javascript:alert(1)",
        },
      ],
      attachments: [],
    };

    const html = await renderAtPath(
      `/devocionais/${article.slug}?buscaPastoral=gra%C3%A7a&tipo=estudo&periodo=2026-12&pagina=2`,
      () => <PublicDevotionalArticlePage article={article} libraryQuery={libraryQuery} />,
    );

    expect(html).toContain("Graça e fidelidade em Salmos");
    expect(html).toContain("Primeiro parágrafo do estudo completo.");
    expect(html).toContain("<h2");
    expect(html).toContain("Reflexão principal");
    expect(html).toContain("<ol");
    expect(html).toContain(">Passo um</li>");
    expect(html).toContain(">Passo dois</li>");
    expect(html).toContain('href="/agenda"');
    // Link inseguro nunca vira href executável
    expect(html).not.toContain("javascript:");
    expect(html).toContain("Link bloqueado");
    // Link de retorno conserva busca, tipo, período e página
    expect(html).toContain(
      'href="/devocionais?buscaPastoral=gra%C3%A7a&amp;tipo=estudo&amp;periodo=2026-12&amp;pagina=2"',
    );

    const missingHtml = await renderAtPath("/devocionais/nao-existe", () => (
      <PublicDevotionalArticlePage article={null} libraryQuery={defaultLibraryQuery} />
    ));
    expect(missingHtml).toContain("Conteúdo indisponível");
    expect(missingHtml).toContain('href="/devocionais"');
  });

  it("exposes Devocionais in header and footer while preserving Boletins", async () => {
    const html = await renderAtPath("/", () => (
      <>
        <SiteHeader />
        <SiteFooter />
      </>
    ));

    expect(html).toContain('href="/devocionais"');
    expect(html).toContain(">Devocionais<");
    expect(html).toContain('href="/boletins"');
    expect(html).toContain(">Boletins<");
  });
});
