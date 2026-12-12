import { useHydrated } from "@tanstack/react-router";
import { ChevronLeft, ChevronRight, ExternalLink, Megaphone, Radio } from "lucide-react";
import { useId, useState, type KeyboardEvent } from "react";
import type { Highlight, HomePublications, LiveNotice, PublicNotice } from "./public-entry";
type Space = "banner" | "aviso";

export function HighlightCard({ space, content }: { space: Space; content: Highlight }) {
  return (
    <section
      aria-label={space === "banner" ? "Banner" : "Aviso"}
      className="border-b border-accent/30 bg-accent/5 px-4 py-8 md:px-8"
    >
      <div className="mx-auto max-w-7xl rounded-lg border border-accent/30 bg-card p-6 shadow-sm md:p-8">
        <p className="text-xs font-bold uppercase tracking-widest text-accent">
          {space === "banner" ? "Banner" : "Aviso"}
        </p>
        <h2 className="mt-2 break-words font-serif text-2xl font-bold text-primary">
          {content.title}
        </h2>
        <p className="mt-2 max-w-2xl whitespace-pre-line break-words text-sm text-muted-foreground">
          {content.body}
        </p>
      </div>
    </section>
  );
}

export function PublicLiveNotice({ live }: { live: LiveNotice | null | undefined }) {
  const headingId = useId();
  if (!live) return null;

  return (
    <section
      aria-labelledby={headingId}
      className="border-b border-red-600/25 bg-red-600/10 px-4 py-5 md:px-8"
    >
      <div className="mx-auto flex max-w-7xl flex-col gap-4 rounded-lg border border-red-600/30 bg-card p-5 shadow-sm md:flex-row md:items-center md:justify-between md:p-6">
        <div className="min-w-0">
          <div className="inline-flex items-center gap-2 rounded-full bg-red-600 px-3 py-1 text-xs font-bold uppercase tracking-wider text-white">
            <Radio className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Ao vivo agora</span>
          </div>
          <h2
            id={headingId}
            className="mt-2 break-words font-serif text-xl font-bold text-primary md:text-2xl"
          >
            {live.title}
          </h2>
          {live.description && (
            <p className="mt-1 max-w-2xl break-words text-sm text-muted-foreground">
              {live.description}
            </p>
          )}
        </div>
        <a
          href={live.url}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex shrink-0 items-center justify-center gap-2 rounded-md bg-red-600 px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-red-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600"
        >
          <span>Assistir ao vivo no YouTube</span>
          <ExternalLink className="h-4 w-4" aria-hidden="true" />
          <span className="sr-only"> (abre em nova aba)</span>
        </a>
      </div>
    </section>
  );
}

export function PublicNoticesCarousel({ notices }: { notices: PublicNotice[] }) {
  const headingId = useId();
  const hydrated = useHydrated();
  const [activeIndex, setActiveIndex] = useState(0);
  const [navigated, setNavigated] = useState(false);

  const count = notices.length;
  const safeIndex = count === 0 ? 0 : Math.min(activeIndex, count - 1);

  if (count === 0) return null;

  const current = notices[safeIndex];
  const multiple = count > 1;

  function goTo(index: number) {
    const normalized = ((index % count) + count) % count;
    setActiveIndex(normalized);
    setNavigated(true);
  }

  function handleKeyDown(event: KeyboardEvent<HTMLElement>) {
    if (!multiple || !hydrated) return;
    if (event.key === "ArrowLeft") {
      event.preventDefault();
      goTo(safeIndex - 1);
    } else if (event.key === "ArrowRight") {
      event.preventDefault();
      goTo(safeIndex + 1);
    } else if (event.key === "Home") {
      event.preventDefault();
      goTo(0);
    } else if (event.key === "End") {
      event.preventDefault();
      goTo(count - 1);
    }
  }

  return (
    <section
      aria-roledescription="carousel"
      aria-labelledby={headingId}
      onKeyDown={handleKeyDown}
      className="border-b border-accent/30 bg-accent/5 px-4 py-10 md:px-8"
    >
      <div className="mx-auto max-w-7xl">
        <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="inline-flex items-center gap-2 font-serif text-xs uppercase tracking-[0.25em] text-accent">
              <Megaphone className="h-4 w-4" aria-hidden="true" />
              <span>Mural de Avisos</span>
            </p>
            <h2
              id={headingId}
              className="mt-1 font-serif text-2xl font-bold text-primary md:text-3xl"
            >
              Avisos da Igreja
            </h2>
          </div>

          {multiple && (
            <div className="flex items-center gap-3">
              <p
                className="text-sm font-medium text-muted-foreground"
                aria-live={navigated ? "polite" : "off"}
                aria-atomic="true"
              >
                Aviso {safeIndex + 1} de {count}
              </p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  aria-label="Aviso anterior"
                  disabled={!hydrated}
                  onClick={() => goTo(safeIndex - 1)}
                  className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-border bg-card text-foreground shadow-sm transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                >
                  <ChevronLeft className="h-5 w-5" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  aria-label="Próximo aviso"
                  disabled={!hydrated}
                  onClick={() => goTo(safeIndex + 1)}
                  className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-border bg-card text-foreground shadow-sm transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                >
                  <ChevronRight className="h-5 w-5" aria-hidden="true" />
                </button>
              </div>
            </div>
          )}
        </div>

        <article
          key={current.id}
          role="group"
          aria-roledescription="slide"
          aria-label={`Aviso ${safeIndex + 1} de ${count}: ${current.title}`}
          className="rounded-lg border border-accent/30 bg-card p-6 shadow-sm md:p-8"
        >
          {current.label && (
            <p className="text-xs font-bold uppercase tracking-widest text-accent">
              {current.label}
            </p>
          )}
          <h3 className="mt-2 break-words font-serif text-2xl font-bold text-primary">
            {current.title}
          </h3>
          <p className="mt-3 max-w-3xl whitespace-pre-line break-words text-sm leading-relaxed text-muted-foreground md:text-base">
            {current.body}
          </p>
        </article>

        {multiple && (
          <noscript>
            {notices.slice(1).map((notice) => (
              <article key={notice.id} className="mt-4 rounded-lg border p-6">
                <h3 className="font-serif text-xl font-bold">{notice.title}</h3>
                <p className="mt-2 whitespace-pre-line">{notice.body}</p>
              </article>
            ))}
          </noscript>
        )}

        {multiple && (
          <nav
            aria-label="Selecionar aviso"
            className="mt-4 flex flex-wrap items-center justify-center gap-2"
          >
            {notices.map((notice, index) => {
              const active = index === safeIndex;
              return (
                <button
                  key={notice.id}
                  type="button"
                  aria-label={`Ir para o aviso ${index + 1}: ${notice.title}`}
                  aria-current={active ? "true" : undefined}
                  disabled={!hydrated}
                  onClick={() => goTo(index)}
                  className={
                    active
                      ? "h-3 w-8 rounded-full bg-accent transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                      : "h-3 w-3 rounded-full bg-border transition-all hover:bg-accent/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                  }
                />
              );
            })}
          </nav>
        )}
      </div>
    </section>
  );
}

export function PublicHomeSpaces({ entry }: { entry: HomePublications | null }) {
  if (!entry) return null;
  return (
    <>
      <PublicLiveNotice live={entry.live} />
      {entry.banner && <HighlightCard space="banner" content={entry.banner} />}
      <PublicNoticesCarousel notices={entry.notices} />
      {entry.notice && <HighlightCard space="aviso" content={entry.notice} />}
    </>
  );
}
