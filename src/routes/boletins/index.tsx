import { createFileRoute } from "@tanstack/react-router";
import { PublicBulletinsPage } from "@/features/bulletins/pages";
import { loadBulletinEntry } from "@/features/bulletins/public-entry";

export const Route = createFileRoute("/boletins/")({
  loader: () => loadBulletinEntry(),
  component: BoletinsRoute,
});

function BoletinsRoute() {
  return <PublicBulletinsPage publicEntry={Route.useLoaderData()} />;
}
