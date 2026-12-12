import { secretaryMailto } from "@/features/public-institutional/contact";
import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { ChevronLeft, Mail } from "lucide-react";

const title = "Projeto missionário indisponível";

export const Route = createFileRoute("/missoes/$id")({
  loader: () => {
    throw notFound();
  },
  head: () => ({ meta: [{ title }] }),
  notFoundComponent: MissingMissionProject,
});

function MissingMissionProject() {
  return (
    <div className="min-h-screen bg-background">
      <SiteHeader skipToContent />

      <main id="main-content" tabIndex={-1} className="mx-auto max-w-5xl px-4 py-12 md:px-8">
        <Button asChild variant="ghost" size="sm" className="mb-8 gap-2">
          <Link to="/missoes">
            <ChevronLeft aria-hidden="true" className="h-4 w-4" /> Voltar para Missões
          </Link>
        </Button>
        <Card className="max-w-3xl border-border bg-secondary/10">
          <CardContent className="space-y-4 p-6">
            <h1 className="font-serif text-3xl font-bold text-primary">{title}</h1>
            <p className="text-muted-foreground">
              Este endereço não corresponde a um projeto publicado. Para informações sobre missões,
              fale com a igreja pelo canal institucional.
            </p>
            <Button asChild variant="outline" className="gap-2">
              <a href={secretaryMailto("Informações sobre missões")}>
                {" "}
                <Mail aria-hidden="true" className="h-4 w-4" /> Escrever à Secretaria{" "}
              </a>
            </Button>
          </CardContent>
        </Card>
      </main>

      <SiteFooter />
    </div>
  );
}
