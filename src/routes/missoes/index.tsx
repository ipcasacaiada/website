import { createFileRoute, Link } from "@tanstack/react-router";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Globe, Heart, Mail, ChevronRight } from "lucide-react";

export const Route = createFileRoute("/missoes/")({
  component: MissoesPage,
});

function MissoesPage() {
  const projetos = [
    {
      id: "missao-sertao",
      name: "Missão Sertão",
      summary: "Apoio a plantação de igrejas no sertão nordestino.",
      tags: ["Plantação", "Brasil"],
    },
    {
      id: "projeto-ribeirinhos",
      name: "Projeto Ribeirinhos",
      summary: "Assistência espiritual e social às comunidades da Amazônia.",
      tags: ["Social", "Brasil"],
    },
    {
      id: "missao-europa",
      name: "Missão Europa",
      summary: "Revitalização de igrejas reformadas no continente europeu.",
      tags: ["Revitalização", "Global"],
    },
    {
      id: "traducao-biblica",
      name: "Tradução Bíblica",
      summary: "Parceria com agências de tradução para línguas ainda não alcançadas.",
      tags: ["Tradução", "Global"],
    },
  ];

  return (
    <div className="min-h-screen bg-background">
      <SiteHeader />

      <main className="mx-auto max-w-7xl px-4 py-12 md:px-8">
        <h1 className="font-serif text-4xl font-bold mb-6 text-primary">Missões</h1>

        <div className="max-w-3xl mb-12">
          <p className="text-lg leading-relaxed text-muted-foreground">
            A Igreja Presbiteriana de Casa Caiada crê que a Grande Comissão é uma tarefa urgente de
            todo o corpo de Cristo. Dedicamos parte de nossos recursos e orações para a expansão do
            Reino de Deus local e globalmente.
          </p>
        </div>

        <div className="grid md:grid-cols-2 gap-8">
          {projetos.map((p) => (
            <Card
              key={p.name}
              className="group border-border hover:border-accent/40 transition-all overflow-hidden"
            >
              <div className="h-48 bg-muted flex items-center justify-center">
                <Globe className="h-16 w-16 text-accent/30" />
              </div>
              <CardContent className="p-6">
                <div className="flex flex-wrap gap-2 mb-4">
                  {p.tags.map((tag) => (
                    <span
                      key={tag}
                      className="px-2 py-0.5 bg-accent/10 text-accent text-[10px] font-bold uppercase tracking-wider rounded"
                    >
                      {tag}
                    </span>
                  ))}
                </div>
                <h3 className="font-serif text-2xl font-bold mb-3 group-hover:text-accent transition-colors">
                  {p.name}
                </h3>
                <p className="text-muted-foreground mb-6 leading-relaxed">{p.summary}</p>

                <div className="grid grid-cols-3 gap-3">
                  <Button
                    variant="outline"
                    size="sm"
                    className="gap-2 border-accent/20 hover:border-accent hover:bg-accent hover:text-white"
                  >
                    <Heart className="h-3 w-3" /> Orar
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    className="gap-2 border-accent/20 hover:border-accent hover:bg-accent hover:text-white"
                  >
                    <Heart className="h-3 w-3" /> Apoiar
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    className="gap-2 border-accent/20 hover:border-accent hover:bg-accent hover:text-white"
                  >
                    <Mail className="h-3 w-3" /> Contato
                  </Button>
                </div>

                <Button
                  asChild
                  variant="link"
                  className="mt-6 p-0 text-accent group-hover:translate-x-1 transition-transform"
                >
                  <Link to="/missoes/$id" params={{ id: p.id }}>
                    Ver detalhes do projeto <ChevronRight className="h-4 w-4" />
                  </Link>
                </Button>
              </CardContent>
            </Card>
          ))}
        </div>
      </main>

      <SiteFooter />
    </div>
  );
}
