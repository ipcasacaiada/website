import { createFileRoute, Link } from "@tanstack/react-router";
import { Users, MapPin, Clock } from "lucide-react";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { Card, CardContent } from "@/components/ui/card";
import { secretaryMailto } from "@/features/public-institutional/contact";
import { listPublicGroups } from "@/features/public-institutional/small-groups";

export const Route = createFileRoute("/pequenos-grupos/")({
  head: () => ({ meta: [{ title: "Pequenos Grupos | IPCC" }] }),
  loader: () => listPublicGroups(),
  headers: () => ({ "Cache-Control": "private, no-store" }),
  component: PequenosGruposPage,
});

function PequenosGruposPage() {
  const groups = Route.useLoaderData();
  return (
    <div className="min-h-screen bg-background">
      <SiteHeader skipToContent />
      <main id="main-content" tabIndex={-1} className="mx-auto max-w-7xl px-4 py-12 md:px-8">
        <h1 className="font-serif text-4xl font-bold mb-6 text-primary">Pequenos Grupos</h1>
        <p className="max-w-3xl mb-12 text-lg leading-relaxed text-muted-foreground">
          Os Pequenos Grupos são o coração da IP Casa Caiada. São encontros semanais nos lares para
          estudo bíblico, oração e cuidado mútuo, onde fortalecemos nossa caminhada cristã em
          comunidade.
        </p>
        <section aria-labelledby="grupos-disponiveis" className="max-w-3xl space-y-6">
          <h2 id="grupos-disponiveis" className="font-serif text-2xl font-bold text-primary">
            Grupos disponíveis
          </h2>
          {groups === null ? (
            <div role="alert">
              <p>Não foi possível consultar os Pequenos Grupos no momento.</p>
              <Link to="/pequenos-grupos" reloadDocument className="text-primary underline">
                Tentar novamente
              </Link>
            </div>
          ) : groups.length === 0 ? (
            <p className="text-muted-foreground">Nenhum Pequeno Grupo publicado no momento.</p>
          ) : (
            <ul aria-label="Lista de Pequenos Grupos" className="grid gap-6">
              {groups.map((group) => (
                <li key={group.id}>
                  <Card className="border-border">
                    <CardContent className="p-6 space-y-3 break-words">
                      <h3 className="flex gap-2 items-center font-serif text-xl font-bold text-primary">
                        <Users aria-hidden="true" className="h-5 w-5 text-accent" />
                        {group.name}
                      </h3>
                      {group.summary && <p>{group.summary}</p>}
                      {group.region && (
                        <p className="flex gap-2 items-center">
                          <MapPin aria-hidden="true" className="h-4 w-4" />
                          {group.region}
                        </p>
                      )}
                      {group.schedule && (
                        <p className="flex gap-2 items-center">
                          <Clock aria-hidden="true" className="h-4 w-4" />
                          {group.schedule}
                        </p>
                      )}
                      <a
                        href={secretaryMailto(`Participação em Pequeno Grupo — ${group.name}`)}
                        className="text-primary underline"
                      >
                        Consultar participação com a Secretaria
                      </a>
                    </CardContent>
                  </Card>
                </li>
              ))}
            </ul>
          )}
          <a
            href={secretaryMailto("Informações sobre Pequenos Grupos")}
            className="font-medium text-primary underline underline-offset-4"
          >
            Escrever à Secretaria sobre Pequenos Grupos
          </a>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
