import { secretaryMailto } from "@/features/public-institutional/contact";
import { createFileRoute } from "@tanstack/react-router";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Globe, Mail } from "lucide-react";

export const Route = createFileRoute("/missoes/")({
  head: () => ({ meta: [{ title: "Missões" }] }),
  component: MissoesPage,
});

function MissoesPage() {
  return (
    <div className="min-h-screen bg-background">
      <SiteHeader skipToContent />

      <main id="main-content" tabIndex={-1} className="mx-auto max-w-7xl px-4 py-12 md:px-8">
        <h1 className="font-serif text-4xl font-bold mb-6 text-primary">Missões</h1>

        <div className="max-w-3xl mb-12">
          <p className="text-lg leading-relaxed text-muted-foreground">
            A Igreja Presbiteriana de Casa Caiada crê que a Grande Comissão é uma tarefa urgente de
            todo o corpo de Cristo.
          </p>
        </div>

        <Card className="max-w-3xl border-border bg-secondary/10">
          <CardContent className="space-y-4 p-6">
            <h2 className="flex items-center gap-2 font-serif text-2xl font-bold text-primary">
              <Globe aria-hidden="true" className="h-6 w-6 text-accent" /> Projetos missionários
            </h2>
            <p className="text-muted-foreground">
              A lista de projetos missionários ainda não está publicada. Para informações sobre
              missões, fale com a igreja pelo canal institucional.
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
