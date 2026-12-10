import { notFound } from "@tanstack/react-router";
import { createIsomorphicFn } from "@tanstack/react-start";
import { setResponseHeader, setResponseStatus } from "@tanstack/react-start/server";
import type { LibraryPage, LibraryQuery } from "./library-query";
import { isValidSlug, type PublicDevotionalDocument } from "./model";

export const loadPublicLibraryEntry = createIsomorphicFn()
  .client((_query: LibraryQuery): LibraryPage | undefined => undefined)
  .server(async (query: LibraryQuery): Promise<LibraryPage | null> => {
    setResponseHeader("Cache-Control", "private, no-store");
    try {
      const { getDevotionalService } = await import("./runtime.server");
      return await getDevotionalService().readPublicLibrary(query);
    } catch {
      return null;
    }
  });

export const loadPublicArticleEntry = createIsomorphicFn()
  .client(async (slug: string): Promise<PublicDevotionalDocument | null> => {
    if (!isValidSlug(slug)) {
      throw notFound();
    }
    const response = await fetch(`/api/devocionais/${encodeURIComponent(slug)}`, {
      cache: "no-store",
      credentials: "omit",
    });
    if (response.status === 404) {
      throw notFound();
    }
    if (!response.ok) {
      return null;
    }
    return (await response.json()) as PublicDevotionalDocument;
  })
  .server(async (slug: string): Promise<PublicDevotionalDocument | null> => {
    setResponseHeader("Cache-Control", "private, no-store");
    if (!isValidSlug(slug)) {
      setResponseStatus(404);
      throw notFound();
    }
    let article: PublicDevotionalDocument | null;
    try {
      const { getDevotionalService } = await import("./runtime.server");
      article = await getDevotionalService().readPublicArticle(slug);
    } catch {
      return null;
    }
    if (!article) {
      setResponseStatus(404);
      throw notFound();
    }
    return article;
  });
