import { secretaryMailto } from "@/features/public-institutional/contact";
import { createFileRoute, Link } from "@tanstack/react-router";
import { churchAddress } from "@/lib/church-info";
import { Button } from "@/components/ui/button";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { Card, CardContent } from "@/components/ui/card";
import { MapPin } from "lucide-react";

export const Route = createFileRoute("/congregacoes/")({
  head: () => ({ meta: [{ title: "Nossas Congregações | IPCC" }] }),
  component: CongregacoesPage,
});

function CongregacoesPage() {
  return (
    <div className="min-h-screen bg-background">
      <SiteHeader skipToContent />

      <main id="main-content" tabIndex={-1} className="mx-auto max-w-7xl px-4 py-12 md:px-8">
        <div className="mb-12">
          <div className="flex items-center gap-3 mb-4">
            <MapPin aria-hidden="true" className="h-8 w-8 text-accent" />
            <h1 className="font-serif text-4xl font-bold text-primary">Nossas Congregações</h1>
          </div>
          <p className="text-lg leading-relaxed text-muted-foreground max-w-3xl">
            Nossa igreja se expande através de frentes missionárias e congregações em diferentes
            regiões, levando a Palavra de Deus e servindo às comunidades locais.
          </p>
        </div>

        <Card className="max-w-3xl border-border bg-secondary/10">
          <CardContent className="space-y-4 p-6">
            <h2 className="font-serif text-2xl font-bold text-primary">Sede em Casa Caiada</h2>
            <p>{churchAddress}</p>
            <p className="text-muted-foreground">
              A lista oficial de congregações ainda não está publicada nesta página. Para confirmar
              locais e horários, fale com a igreja pelo canal institucional.
            </p>
            <div className="flex flex-wrap items-center gap-4">
              <Button asChild variant="outline">
                <a href={secretaryMailto("Informações sobre as congregações")}>
                  {" "}
                  Escrever à Secretaria{" "}
                </a>
              </Button>
              <Link to="/agenda" className="font-medium text-primary underline underline-offset-4">
                Horários da sede
              </Link>
            </div>
          </CardContent>
        </Card>
      </main>

      <SiteFooter />
    </div>
  );
}
