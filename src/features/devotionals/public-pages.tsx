import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Link, useHydrated } from "@tanstack/react-router";
import { ArrowLeft, ArrowRight, BookOpen, Calendar, Search, User } from "lucide-react";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  libraryLocation,
  libraryQueryFromLocation,
  libraryQueryLocation,
  libraryQuerySuffix,
  librarySearchMaxLength,
} from "./library-location";
import {
  defaultLibraryQuery,
  parseLibraryPage,
  type LibraryPage,
  type LibraryQuery,
} from "./library-query";
import {
  formatRecifeDate,
  PASTORAL_KIND_LABELS,
  safeTextLink,
  type ContentBlock,
  type PastoralKind,
  type PublicDevotionalDocument,
} from "./model";

export interface LibraryVisit {
  entryQuery: LibraryQuery;
  replaceQuery: (query: LibraryQuery) => void;
  query?: LibraryQuery;
  returnSlug?: string;
}

const API_BASE = "/api/devocionais";

function libraryHref(query: LibraryQuery): string {
  return `/devocionais${libraryQuerySuffix(query)}`;
}

async function fetchPublicLibrary(query: LibraryQuery, signal: AbortSignal): Promise<LibraryPage> {
  const response = await fetch(API_BASE, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(query),
    cache: "no-store",
    credentials: "omit",
    signal,
  });
  if (!response.ok) {
    throw new Error("Não foi possível carregar as publicações.");
  }
  const envelope = (await response.json()) as { outcome?: unknown; payload?: unknown };
  if (envelope?.outcome !== "ok") {
    throw new Error("Não foi possível carregar as publicações.");
  }
  return parseLibraryPage(envelope.payload, query);
}

export function DevotionalArticleBody({
  kind,
  title,
  summary,
  authorDisplayName,
  publishedAt,
  bodyBlocks,
  preview = false,
}: {
  kind: PastoralKind;
  title: string;
  summary: string;
  authorDisplayName: string;
  publishedAt: string | null;
  bodyBlocks: readonly ContentBlock[];
  preview?: boolean;
}) {
  return (
    <article className="mx-auto max-w-3xl">
      {preview && (
        <div
          role="status"
          className="mb-6 rounded-lg border border-accent/40 bg-accent/10 px-4 py-2.5 text-sm font-medium text-primary"
        >
          Prévia restrita do editor
        </div>
      )}

      <header className="border-b border-border pb-8">
        <p className="font-serif text-xs uppercase tracking-[0.25em] text-accent">
          {PASTORAL_KIND_LABELS[kind]}
        </p>
        <h1 className="mt-3 font-serif text-3xl font-bold leading-tight text-primary md:text-5xl">
          {title || "Título do conteúdo"}
        </h1>
        {summary && <p className="mt-4 text-lg leading-relaxed text-muted-foreground">{summary}</p>}
        <div className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-muted-foreground">
          <span className="inline-flex items-center gap-1.5">
            <User className="h-4 w-4 text-accent" aria-hidden="true" />
            Por {authorDisplayName || "Autoria a informar"}
          </span>
          <span aria-hidden="true">·</span>
          <span className="inline-flex items-center gap-1.5">
            <Calendar className="h-4 w-4 text-accent" aria-hidden="true" />
            <time dateTime={publishedAt || undefined}>{formatRecifeDate(publishedAt)}</time>
          </span>
        </div>
      </header>

      <div className="mt-8 space-y-5 text-base leading-relaxed text-foreground md:text-lg md:leading-8">
        {bodyBlocks.map((block) => {
          if (block.type === "heading") {
            return block.level === 3 ? (
              <h3
                key={block.id}
                className="pt-4 font-serif text-xl font-bold text-primary md:text-2xl"
              >
                {block.text}
              </h3>
            ) : (
              <h2
                key={block.id}
                className="pt-6 font-serif text-2xl font-bold text-primary md:text-3xl"
              >
                {block.text}
              </h2>
            );
          }

          if (block.type === "list") {
            const ListTag = block.ordered ? "ol" : "ul";
            return (
              <ListTag
                key={block.id}
                className={
                  block.ordered
                    ? "list-decimal space-y-2 pl-6 marker:text-accent"
                    : "list-disc space-y-2 pl-6 marker:text-accent"
                }
              >
                {block.items.map((item, idx) => (
                  <li key={`${block.id}-${idx}`} className="whitespace-pre-line">
                    {item}
                  </li>
                ))}
              </ListTag>
            );
          }

          if (block.type === "link") {
            const href = safeTextLink(block.href);
            return (
              <p key={block.id}>
                {href ? (
                  <a
                    href={href}
                    target={href.startsWith("/") ? undefined : "_blank"}
                    rel={href.startsWith("/") ? undefined : "noopener noreferrer"}
                    className="font-medium text-accent underline decoration-accent/40 underline-offset-4 hover:decoration-accent"
                  >
                    {block.text}
                  </a>
                ) : (
                  block.text
                )}
              </p>
            );
          }

          return (
            <p key={block.id} className="whitespace-pre-line">
              {block.text}
            </p>
          );
        })}
      </div>
    </article>
  );
}

export function PublicDevotionalsLibraryPage({
  visit,
  initialPage,
}: {
  visit: LibraryVisit;
  initialPage?: LibraryPage | null;
}) {
  const hydrated = useHydrated();
  const awaitingHydration = !hydrated;

  const activeQuery = visit.entryQuery ?? defaultLibraryQuery;
  const [pageData, setPageData] = useState<LibraryPage | null>(() => initialPage ?? null);
  const [loading, setLoading] = useState<boolean>(() => initialPage === undefined);
  const [error, setError] = useState<string>(() =>
    initialPage === null ? "Não foi possível carregar as publicações." : "",
  );
  const [cachedFacets, setCachedFacets] = useState<{
    authors: string[];
    periods: LibraryPage["periods"];
  }>(() => ({
    authors: initialPage?.authors ?? [],
    periods: initialPage?.periods ?? [],
  }));
  const [retryCount, setRetryCount] = useState(0);

  const formRef = useRef<HTMLFormElement>(null);
  const mainRef = useRef<HTMLElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const resultCountRef = useRef<HTMLParagraphElement>(null);
  const initialQueryKeyRef = useRef<string | null>(
    initialPage ? libraryQuerySuffix(initialPage.query) : null,
  );
  const skipFirstFetchRef = useRef<boolean>(Boolean(initialPage));

  // Se o visitante mexeu nos controles nativos antes da hidratação concluir, sincroniza o filtro.
  useLayoutEffect(() => {
    if (!hydrated || !formRef.current?.elements.namedItem("tipo")) return;
    const formData = new FormData(formRef.current);
    const native = libraryQueryFromLocation(libraryLocation(Object.fromEntries(formData)));
    if (
      native.search !== activeQuery.search ||
      native.kind !== activeQuery.kind ||
      native.author !== activeQuery.author ||
      native.period !== activeQuery.period
    ) {
      visit.replaceQuery(native);
    }
  }, [hydrated]);

  const queryKey = libraryQuerySuffix(activeQuery);

  const loadLibrary = useCallback((query: LibraryQuery, signal: AbortSignal) => {
    setLoading(true);
    setError("");
    fetchPublicLibrary(query, signal)
      .then((next) => {
        if (signal.aborted) return;
        setPageData(next);
        setCachedFacets({ authors: next.authors, periods: next.periods });
        setLoading(false);
        setError("");
      })
      .catch(() => {
        if (signal.aborted) return;
        setLoading(false);
        setError("Não foi possível carregar as publicações.");
      });
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    visit.query = activeQuery;

    if (skipFirstFetchRef.current && initialQueryKeyRef.current === queryKey && retryCount === 0) {
      skipFirstFetchRef.current = false;
      return;
    }
    skipFirstFetchRef.current = false;

    const controller = new AbortController();
    loadLibrary(activeQuery, controller.signal);
    return () => controller.abort();
  }, [hydrated, queryKey, retryCount, loadLibrary]);

  // Recarrega suavemente ao voltar para a página (bfcache / retorno no celular) preservando a query.
  useEffect(() => {
    if (!hydrated) return;
    const handlePageShow = (event: PageTransitionEvent) => {
      if (event.persisted) {
        setRetryCount((value) => value + 1);
      }
    };
    window.addEventListener("pageshow", handlePageShow);
    return () => window.removeEventListener("pageshow", handlePageShow);
  }, [hydrated]);

  // Restaura foco no card clicado ao retornar do artigo.
  useLayoutEffect(() => {
    const returnSlug = visit.returnSlug;
    if (!hydrated || !returnSlug || loading || error) return;
    visit.returnSlug = undefined;
    const cards = mainRef.current?.querySelectorAll<HTMLElement>("[data-publication-slug]");
    const matchedCard = Array.from(cards ?? []).find(
      (card) => card.dataset.publicationSlug === returnSlug,
    );
    matchedCard?.querySelector<HTMLAnchorElement>("h2 a")?.focus();
  }, [hydrated, visit, loading, error, pageData]);

  const updateQuery = (partial: Partial<LibraryQuery>) => {
    const next: LibraryQuery = { ...activeQuery, ...partial, page: 1 };
    visit.replaceQuery(next);
  };

  const changePage = (nextPage: number) => {
    const next: LibraryQuery = { ...activeQuery, page: nextPage };
    visit.replaceQuery(next);
    window.setTimeout(() => {
      resultCountRef.current?.focus();
    }, 0);
  };

  const clearFilters = () => {
    searchRef.current?.focus();
    visit.replaceQuery(defaultLibraryQuery);
  };

  const entries = pageData?.items ?? [];
  const total = pageData?.total ?? 0;
  const pageCount = pageData?.pageCount ?? 0;
  const periods = pageData?.periods ?? cachedFacets.periods;
  const authors = pageData?.authors ?? cachedFacets.authors;
  const hasFilters =
    activeQuery.search !== "" ||
    activeQuery.kind !== "all" ||
    activeQuery.author !== "all" ||
    activeQuery.period !== "all";
  const pageUnavailable = Boolean(pageData && total > 0 && activeQuery.page > pageCount);

  function renderPageControl(label: string, targetPage: number, available: boolean) {
    if (awaitingHydration && available) {
      return (
        <a
          href={libraryHref({ ...activeQuery, page: targetPage })}
          className="inline-flex items-center justify-center rounded-md border border-border bg-background px-4 py-2 text-sm font-medium text-foreground transition-colors hover:border-accent hover:text-accent"
        >
          {label}
        </a>
      );
    }
    return (
      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={!available}
        onClick={() => changePage(targetPage)}
      >
        {label}
      </Button>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <SiteHeader />

      <section className="bg-primary text-primary-foreground">
        <div className="mx-auto max-w-7xl px-4 py-14 md:px-8 md:py-20">
          <p className="mb-3 font-serif text-xs uppercase tracking-[0.3em] text-accent">
            Palavra e vida
          </p>
          <h1 className="font-serif text-4xl font-bold leading-tight md:text-5xl">
            Devocionais e estudos
          </h1>
          <p className="mt-4 max-w-2xl text-base leading-relaxed text-primary-foreground/80 md:text-lg">
            Reflexões pastorais e estudos bíblicos preparados para ler com calma, guardar no coração
            e viver durante a semana.
          </p>
        </div>
      </section>

      <main
        ref={mainRef}
        id="main-content"
        tabIndex={-1}
        className="mx-auto max-w-7xl px-4 py-10 md:px-8 md:py-14"
      >
        <form
          ref={formRef}
          method="get"
          action="/devocionais"
          aria-label="Encontrar publicações"
          className="mb-8 space-y-4 rounded-xl border border-border bg-card p-4 shadow-xs md:p-6"
          onSubmit={(event) => {
            if (!awaitingHydration) event.preventDefault();
          }}
        >
          {awaitingHydration ? (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <label className="grid gap-1 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Tipo de publicação
                <select
                  name="tipo"
                  defaultValue={activeQuery.kind}
                  className="h-10 rounded-md border border-input bg-background px-3 text-sm font-normal text-foreground"
                >
                  <option value="all">Todos os tipos</option>
                  {(["devocional", "estudo", "editorial"] as const).map((value) => (
                    <option key={value} value={value}>
                      {PASTORAL_KIND_LABELS[value]}
                    </option>
                  ))}
                </select>
              </label>

              <label className="grid gap-1 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Buscar publicações
                <input
                  ref={searchRef}
                  name="buscaPastoral"
                  type="search"
                  maxLength={librarySearchMaxLength}
                  defaultValue={activeQuery.search}
                  placeholder="Buscar por assunto"
                  className="h-10 rounded-md border border-input bg-background px-3 text-sm font-normal text-foreground"
                />
              </label>

              <label className="grid gap-1 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Filtrar por período
                <select
                  name="periodo"
                  defaultValue={activeQuery.period}
                  className="h-10 rounded-md border border-input bg-background px-3 text-sm font-normal text-foreground"
                >
                  <option value="all">Todos os períodos</option>
                  {activeQuery.period !== "all" &&
                    !periods.some((item) => item.value === activeQuery.period) && (
                      <option value={activeQuery.period}>{activeQuery.period}</option>
                    )}
                  {periods.map((item) => (
                    <option key={item.value} value={item.value}>
                      {item.label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="grid gap-1 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Filtrar por autoria
                <select
                  name="autoriaPastoral"
                  defaultValue={activeQuery.author}
                  className="h-10 rounded-md border border-input bg-background px-3 text-sm font-normal text-foreground"
                >
                  <option value="all">Todas as autorias</option>
                  {activeQuery.author !== "all" && !authors.includes(activeQuery.author) && (
                    <option value={activeQuery.author}>{activeQuery.author}</option>
                  )}
                  {authors.map((authorName) => (
                    <option key={authorName} value={authorName}>
                      {authorName}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          ) : (
            <>
              <div
                className="flex flex-wrap items-center gap-2"
                role="group"
                aria-label="Tipo de publicação"
              >
                {(["all", "devocional", "estudo", "editorial"] as const).map((value) => {
                  const selected = activeQuery.kind === value;
                  return (
                    <button
                      key={value}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => updateQuery({ kind: value })}
                      className={
                        selected
                          ? "rounded-full bg-primary px-4 py-1.5 text-sm font-medium text-primary-foreground transition-colors"
                          : "rounded-full border border-border bg-background px-4 py-1.5 text-sm font-medium text-foreground/80 transition-colors hover:border-accent hover:text-accent"
                      }
                    >
                      {value === "all" ? "Todos" : PASTORAL_KIND_LABELS[value]}
                    </button>
                  );
                })}
              </div>

              <div className="grid gap-3 md:grid-cols-[1.4fr_1fr_1fr]">
                <label className="relative flex items-center">
                  <Search
                    className="pointer-events-none absolute left-3 h-4 w-4 text-muted-foreground"
                    aria-hidden="true"
                  />
                  <span className="sr-only">Buscar publicações</span>
                  <input
                    ref={searchRef}
                    name="buscaPastoral"
                    type="search"
                    maxLength={librarySearchMaxLength}
                    value={activeQuery.search}
                    onChange={(event) => updateQuery({ search: event.target.value })}
                    placeholder="Buscar por assunto"
                    className="h-10 w-full rounded-md border border-input bg-background pl-9 pr-3 text-sm text-foreground"
                  />
                </label>

                <label className="block">
                  <span className="sr-only">Filtrar por período</span>
                  <select
                    name="periodo"
                    value={activeQuery.period}
                    onChange={(event) => updateQuery({ period: event.target.value })}
                    className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm text-foreground"
                  >
                    <option value="all">Todos os períodos</option>
                    {activeQuery.period !== "all" &&
                      !periods.some((item) => item.value === activeQuery.period) && (
                        <option value={activeQuery.period}>{activeQuery.period}</option>
                      )}
                    {periods.map((item) => (
                      <option key={item.value} value={item.value}>
                        {item.label}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block">
                  <span className="sr-only">Filtrar por autoria</span>
                  <select
                    name="autoriaPastoral"
                    value={activeQuery.author}
                    onChange={(event) => updateQuery({ author: event.target.value })}
                    className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm text-foreground"
                  >
                    <option value="all">Todas as autorias</option>
                    {activeQuery.author !== "all" && !authors.includes(activeQuery.author) && (
                      <option value={activeQuery.author}>{activeQuery.author}</option>
                    )}
                    {authors.map((authorName) => (
                      <option key={authorName} value={authorName}>
                        {authorName}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            </>
          )}

          <div className="flex flex-wrap items-center gap-3">
            {awaitingHydration && (
              <Button type="submit" variant="secondary" size="sm">
                Aplicar filtros
              </Button>
            )}
            {hasFilters &&
              (awaitingHydration ? (
                <a
                  href="/devocionais"
                  className="inline-flex items-center justify-center rounded-md border border-border bg-background px-3 py-1.5 text-sm font-medium text-foreground hover:border-accent hover:text-accent"
                >
                  Limpar filtros
                </a>
              ) : (
                <Button type="button" variant="outline" size="sm" onClick={clearFilters}>
                  Limpar filtros
                </Button>
              ))}
          </div>
        </form>

        {loading && !pageData ? (
          <p role="status" className="py-10 text-center text-sm text-muted-foreground">
            Carregando publicações…
          </p>
        ) : error ? (
          <div
            role="alert"
            className="rounded-xl border border-destructive/30 bg-destructive/5 p-8 text-center"
          >
            <p className="text-sm font-medium text-destructive">{error}</p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="mt-4"
              onClick={() => setRetryCount((value) => value + 1)}
            >
              Tentar novamente
            </Button>
          </div>
        ) : (
          <>
            <p
              ref={resultCountRef}
              tabIndex={-1}
              aria-live="polite"
              className="mb-6 text-sm font-medium text-muted-foreground"
            >
              {pageUnavailable && <span className="sr-only">Página indisponível. </span>}
              {!pageUnavailable && pageCount > 1 && (
                <span>
                  Página {activeQuery.page} de {pageCount} ·{" "}
                </span>
              )}
              {total} {total === 1 ? "publicação" : "publicações"}
            </p>

            {pageUnavailable ? (
              <div
                role="status"
                className="rounded-xl border border-border bg-card p-10 text-center space-y-4"
              >
                <p className="text-sm text-muted-foreground">
                  Esta página não está mais disponível.
                </p>
                {renderPageControl("Voltar à última página", pageCount, true)}
              </div>
            ) : entries.length > 0 ? (
              <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
                {entries.map((item) => (
                  <Card
                    key={item.id}
                    data-publication-slug={item.slug}
                    className="flex flex-col border-border bg-card transition-colors hover:border-accent/50"
                  >
                    <CardContent className="flex flex-1 flex-col p-6">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <Badge variant="secondary" className="font-medium text-accent">
                          {PASTORAL_KIND_LABELS[item.kind]}
                        </Badge>
                        <time
                          dateTime={item.publishedAt}
                          className="text-muted-foreground whitespace-nowrap"
                        >
                          {formatRecifeDate(item.publishedAt)}
                        </time>
                      </div>

                      <h2 className="mt-4 font-serif text-xl font-bold leading-snug text-primary">
                        <Link
                          to="/devocionais/$slug"
                          params={{ slug: item.slug }}
                          search={libraryQueryLocation(activeQuery)}
                          className="hover:text-accent transition-colors"
                        >
                          {item.title}
                        </Link>
                      </h2>

                      {item.summary && (
                        <p className="mt-3 flex-1 text-sm leading-relaxed text-muted-foreground">
                          {item.summary}
                        </p>
                      )}

                      <div className="mt-6 flex items-center justify-between gap-3 border-t border-border/60 pt-4 text-sm">
                        <span className="truncate text-xs text-muted-foreground">
                          Por {item.authorDisplayName}
                        </span>
                        <Link
                          to="/devocionais/$slug"
                          params={{ slug: item.slug }}
                          search={libraryQueryLocation(activeQuery)}
                          aria-label={`Ler ${item.title}`}
                          className="inline-flex shrink-0 items-center gap-1 font-semibold text-accent hover:underline"
                        >
                          Ler texto
                          <ArrowRight className="h-4 w-4" aria-hidden="true" />
                        </Link>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            ) : (
              <div className="rounded-xl border border-border bg-card p-10 text-center">
                <BookOpen className="mx-auto mb-3 h-8 w-8 text-muted-foreground/60" />
                <p className="text-sm text-muted-foreground">
                  {hasFilters
                    ? "Nenhuma publicação encontrada. Experimente outro assunto ou filtro."
                    : "Ainda não há publicações."}
                </p>
              </div>
            )}

            {!pageUnavailable && pageCount > 1 && (
              <nav
                aria-label="Páginas da biblioteca"
                className="mt-10 flex flex-wrap items-center justify-center gap-4"
              >
                {renderPageControl("Anterior", activeQuery.page - 1, activeQuery.page > 1)}
                <span className="text-sm text-muted-foreground">
                  Página {activeQuery.page} de {pageCount}
                </span>
                {renderPageControl("Próxima", activeQuery.page + 1, activeQuery.page < pageCount)}
              </nav>
            )}
          </>
        )}
      </main>

      <SiteFooter />
    </div>
  );
}

export function PublicDevotionalArticlePage({
  article,
  libraryQuery,
}: {
  article: PublicDevotionalDocument | null;
  libraryQuery: LibraryQuery;
}) {
  return (
    <div className="min-h-screen bg-background">
      <SiteHeader />

      <main
        id="main-content"
        tabIndex={-1}
        className="mx-auto max-w-4xl px-4 py-10 md:px-8 md:py-14"
      >
        <div className="mb-8 flex items-center justify-between gap-4">
          <Link
            to="/devocionais"
            search={libraryQueryLocation(libraryQuery)}
            className="inline-flex items-center gap-2 text-sm font-medium text-muted-foreground transition-colors hover:text-accent"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Devocionais e estudos
          </Link>
        </div>

        {!article ? (
          <div className="mx-auto max-w-xl rounded-xl border border-border bg-card p-10 text-center">
            <h1 className="font-serif text-2xl font-bold text-primary">Conteúdo indisponível</h1>
            <p className="mt-3 text-sm text-muted-foreground">
              Este endereço não corresponde a uma publicação disponível.
            </p>
            <div className="mt-6">
              <Button asChild variant="outline">
                <Link to="/devocionais" search={libraryQueryLocation(libraryQuery)}>
                  Voltar para Devocionais e estudos
                </Link>
              </Button>
            </div>
          </div>
        ) : (
          <DevotionalArticleBody
            kind={article.kind}
            title={article.title}
            summary={article.summary}
            authorDisplayName={article.authorDisplayName}
            publishedAt={article.publishedAt}
            bodyBlocks={article.bodyBlocks}
          />
        )}
      </main>

      <SiteFooter />
    </div>
  );
}
