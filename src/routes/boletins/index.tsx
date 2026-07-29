import { createFileRoute } from "@tanstack/react-router";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { FileText, Download, Eye, Calendar } from "lucide-react";

export const Route = createFileRoute("/boletins/")({
  component: BoletinsPage,
});

function BoletinsPage() {
  const previousBoletins = [
    { date: "18 de Maio de 2026" },
    { date: "11 de Maio de 2026" },
    { date: "04 de Maio de 2026" },
    { date: "27 de Abril de 2026" },
    { date: "20 de Abril de 2026" },
  ];

  return (
    <div className="min-h-screen bg-background">
      <SiteHeader />

      <main className="mx-auto max-w-7xl px-4 py-12 md:px-8">
        <h1 className="font-serif text-4xl font-bold mb-12 text-primary">Boletim</h1>

        <div className="grid lg:grid-cols-3 gap-12">
          {/* Boletim em Destaque */}
          <div className="lg:col-span-2">
            <h2 className="font-serif text-2xl font-bold mb-6 text-foreground">Edição Atual</h2>
            <Card className="border-border overflow-hidden">
              <div className="bg-muted p-8 flex flex-col items-center justify-center text-center">
                <FileText className="h-16 w-16 text-accent mb-4 opacity-50" />
                <h3 className="font-serif text-xl font-bold">Boletim Dominical</h3>
                <p className="text-muted-foreground mb-6">25 de Maio de 2026</p>
                <div className="flex gap-4">
                  <Button className="bg-accent text-accent-foreground hover:bg-accent/90 gap-2">
                    <Eye className="h-4 w-4" /> Visualizar
                  </Button>
                  <Button variant="outline" className="gap-2">
                    <Download className="h-4 w-4" /> Baixar PDF
                  </Button>
                </div>
              </div>
              <CardContent className="p-8">
                <div className="aspect-[1/1.41] border border-border rounded-lg bg-card flex items-center justify-center text-muted-foreground italic text-sm">
                  [Prévia do Boletim - Visualizador de PDF]
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Arquivo */}
          <div className="lg:col-span-1">
            <div className="flex items-center gap-2 mb-6 text-accent">
              <Calendar className="h-5 w-5" />
              <h2 className="font-serif text-2xl font-bold text-foreground">Arquivo</h2>
            </div>
            <div className="space-y-2">
              {previousBoletins.map((item) => (
                <button
                  key={item.date}
                  className="w-full text-left p-4 rounded-lg border border-border hover:border-accent hover:bg-accent/5 transition-all group flex items-center justify-between"
                >
                  <span className="text-sm font-medium">{item.date}</span>
                  <Download className="h-4 w-4 text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity" />
                </button>
              ))}
            </div>
            <div className="mt-8">
              <Button variant="link" className="text-accent p-0">
                Ver anos anteriores
              </Button>
            </div>
          </div>
        </div>
      </main>

      <SiteFooter />
    </div>
  );
}
