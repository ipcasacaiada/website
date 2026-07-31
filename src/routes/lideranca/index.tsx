import { createFileRoute } from "@tanstack/react-router";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Mail, ChevronRight } from "lucide-react";

export const Route = createFileRoute("/lideranca/")({
  component: LiderancaPage,
});

function LiderancaPage() {
  const lideranca = {
    pastor: {
      name: "Rev. Nome do Pastor",
      role: "Pastor Titular",
      bio: "Breve descrição sobre o pastor...",
    },
    presbiteros: [
      { name: "João da Silva", role: "Presbítero" },
      { name: "Marcos Oliveira", role: "Presbítero" },
      { name: "Antônio Santos", role: "Presbítero" },
    ],
    diaconos: [
      { name: "Ricardo Lima", role: "Diácono" },
      { name: "Paulo Souza", role: "Diácono" },
      { name: "Marcelo Costa", role: "Diácono" },
      { name: "Fábio Mendes", role: "Diácono" },
    ],
  };

  return (
    <div className="min-h-screen bg-background">
      <SiteHeader />

      <main className="mx-auto max-w-7xl px-4 py-12 md:px-8">
        <h1 className="font-serif text-4xl font-bold mb-6 text-primary">Liderança</h1>

        <div className="max-w-3xl mb-12">
          <p className="text-lg leading-relaxed text-muted-foreground">
            A Igreja Presbiteriana Conservadora do Centro é governada por um Conselho de presbíteros
            e servida por uma Junta Diaconal, segundo o modelo bíblico de governo presbiteriano.
          </p>
        </div>

        {/* Anchor Nav */}
        <div className="flex gap-4 mb-16 border-b border-border pb-6 text-sm font-medium">
          <a href="#pastor" className="text-muted-foreground hover:text-accent">
            Pastor
          </a>
          <a href="#presbiteros" className="text-muted-foreground hover:text-accent">
            Presbíteros
          </a>
          <a href="#diaconos" className="text-muted-foreground hover:text-accent">
            Diáconos
          </a>
        </div>

        {/* Pastor Section */}
        <section id="pastor" className="scroll-mt-24 mb-24">
          <h2 className="font-serif text-2xl font-bold mb-8 flex items-center gap-2">
            <span className="h-px w-8 bg-accent" /> Pastor Titular
          </h2>
          <Card className="max-w-4xl border-border bg-secondary/10 overflow-hidden">
            <div className="flex flex-col md:flex-row">
              <div className="w-full md:w-80 h-80 bg-muted shrink-0" />
              <div className="p-8 flex flex-col justify-center">
                <h3 className="font-serif text-2xl font-bold mb-1">{lideranca.pastor.name}</h3>
                <p className="text-accent font-bold text-sm uppercase tracking-widest mb-4">
                  {lideranca.pastor.role}
                </p>
                <p className="text-muted-foreground leading-relaxed mb-6">{lideranca.pastor.bio}</p>
                <Button
                  variant="outline"
                  className="w-fit gap-2 border-accent text-accent hover:bg-accent hover:text-white"
                >
                  <Mail className="h-4 w-4" /> Entrar em contato
                </Button>
              </div>
            </div>
          </Card>
        </section>

        {/* Presbíteros Section */}
        <section id="presbiteros" className="scroll-mt-24 mb-24">
          <h2 className="font-serif text-2xl font-bold mb-8 flex items-center gap-2">
            <span className="h-px w-8 bg-accent" /> Presbíteros
          </h2>
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6">
            {lideranca.presbiteros.map((p) => (
              <Card
                key={p.name}
                className="border-border overflow-hidden text-center hover:border-accent/40 transition-colors"
              >
                <div className="h-48 bg-muted" />
                <CardContent className="p-4">
                  <h4 className="font-bold">{p.name}</h4>
                  <p className="text-xs text-muted-foreground uppercase tracking-widest mt-1">
                    Conselho
                  </p>
                  <Button variant="link" size="sm" className="mt-2 text-accent p-0 h-auto">
                    Contato
                  </Button>
                </CardContent>
              </Card>
            ))}
          </div>
        </section>

        {/* Diáconos Section */}
        <section id="diaconos" className="scroll-mt-24">
          <h2 className="font-serif text-2xl font-bold mb-8 flex items-center gap-2">
            <span className="h-px w-8 bg-accent" /> Diáconos
          </h2>
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6">
            {lideranca.diaconos.map((d) => (
              <Card
                key={d.name}
                className="border-border overflow-hidden text-center hover:border-accent/40 transition-colors"
              >
                <div className="h-48 bg-muted" />
                <CardContent className="p-4">
                  <h4 className="font-bold">{d.name}</h4>
                  <p className="text-xs text-muted-foreground uppercase tracking-widest mt-1">
                    Junta Diaconal
                  </p>
                  <Button variant="link" size="sm" className="mt-2 text-accent p-0 h-auto">
                    Contato
                  </Button>
                </CardContent>
              </Card>
            ))}
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
