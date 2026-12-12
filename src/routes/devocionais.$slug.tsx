import { createFileRoute } from "@tanstack/react-router";
import { libraryLocation, libraryQueryFromLocation } from "@/features/devotionals/library-location";
import { loadPublicArticleEntry } from "@/features/devotionals/public-entry";
import { PublicDevotionalArticlePage } from "@/features/devotionals/public-pages";

export const Route = createFileRoute("/devocionais/$slug")({
  validateSearch: libraryLocation,
  loader: ({ params }) => loadPublicArticleEntry(params.slug),
  head: ({ loaderData }) => ({
    meta: [
      {
        title: loaderData
          ? `${loaderData.title} — Devocionais e estudos · IP Casa Caiada`
          : "Devocionais e estudos — IP Casa Caiada",
      },
      { name: "referrer", content: "same-origin" },
    ],
  }),
  component: DevotionalDetailRoute,
  notFoundComponent: MissingDevotionalRoute,
});

function DevotionalDetailRoute() {
  const article = Route.useLoaderData();
  const libraryQuery = libraryQueryFromLocation(Route.useSearch());
  return <PublicDevotionalArticlePage article={article} libraryQuery={libraryQuery} />;
}

function MissingDevotionalRoute() {
  const libraryQuery = libraryQueryFromLocation(Route.useSearch());
  return <PublicDevotionalArticlePage article={null} libraryQuery={libraryQuery} />;
}
