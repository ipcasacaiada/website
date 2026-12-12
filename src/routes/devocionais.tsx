import { createFileRoute, Outlet, useHydrated, useRouterState } from "@tanstack/react-router";
import { useLayoutEffect, useMemo, useRef } from "react";
import {
  libraryLocation,
  libraryQueryFromLocation,
  libraryQueryLocation,
} from "@/features/devotionals/library-location";
import type { LibraryQuery } from "@/features/devotionals/library-query";
import { loadPublicLibraryEntry } from "@/features/devotionals/public-entry";
import {
  PublicDevotionalsLibraryPage,
  type LibraryVisit,
} from "@/features/devotionals/public-pages";

function isLibraryIndex(pathname: string): boolean {
  return /^\/devocionais\/?$/.test(pathname);
}

export const Route = createFileRoute("/devocionais")({
  headers: () => ({ "Cache-Control": "private, no-store" }),
  validateSearch: libraryLocation,
  loaderDeps: ({ search }) => libraryQueryFromLocation(search),
  loader: ({ location, deps }) =>
    isLibraryIndex(location.pathname) ? loadPublicLibraryEntry(deps) : undefined,
  head: () => ({
    meta: [
      { title: "Devocionais e estudos — IP Casa Caiada" },
      { name: "referrer", content: "same-origin" },
    ],
  }),
  component: DevocionaisRoute,
});

function DevocionaisRoute() {
  const pathname = useRouterState({
    select: (state) => state.location.pathname,
  });
  const initialPage = Route.useLoaderData();
  const hydrated = useHydrated();
  const search = Route.useSearch();
  const entryQuery = useMemo(() => libraryQueryFromLocation(libraryLocation(search)), [search]);
  const navigate = Route.useNavigate();

  const lastQueryRef = useRef<LibraryQuery | undefined>(undefined);
  const returnSlugRef = useRef<string | undefined>(undefined);

  const visit = useMemo<LibraryVisit>(
    () => ({
      entryQuery,
      get query() {
        return lastQueryRef.current;
      },
      set query(value: LibraryQuery | undefined) {
        lastQueryRef.current = value;
      },
      get returnSlug() {
        return returnSlugRef.current;
      },
      set returnSlug(value: string | undefined) {
        returnSlugRef.current = value;
      },
      replaceQuery(query) {
        void navigate({
          to: "/devocionais",
          search: libraryQueryLocation(query),
          replace: true,
          resetScroll: false,
        });
      },
    }),
    [entryQuery, navigate],
  );

  useLayoutEffect(() => {
    if (lastQueryRef.current) {
      const articleMatch = /^\/devocionais\/([a-z0-9][a-z0-9-]{0,119})\/?$/.exec(pathname);
      if (articleMatch) {
        returnSlugRef.current = articleMatch[1];
      }
    }
  }, [pathname]);

  return isLibraryIndex(pathname) ? (
    <PublicDevotionalsLibraryPage visit={visit} initialPage={hydrated ? undefined : initialPage} />
  ) : (
    <Outlet />
  );
}
