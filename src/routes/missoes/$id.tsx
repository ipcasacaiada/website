import { createFileRoute, Link } from "@tanstack/react-router";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Globe, Heart, Mail, ChevronLeft, Download, Eye, FileText } from "lucide-react";

export const Route = createFileRoute("/missoes/$id")({
  component: MissaoDetalhesPage,
});

function MissaoDetalhesPage() {
  const { id } = Route.useParams();

  // Mock data for the missionary/project
  const projeto = {
    id,
    name: id === "missao-sertao" ? "Missão Sertão" : "Projeto Missionário",
    summary:
      "Apoio a plantação de igrejas no sertão nordestino através de obreiros locais e suporte logístico.",
    fullDescription: `
      O projeto de Missões no Sertão tem como objetivo levar o Evangelho a comunidades remotas onde a presença de igrejas cristãs reformadas ainda é escassa.
      Trabalhamos em parceria com obreiros locais que conhecem a realidade da região e estão comprometidos com a sã doutrina.

      Atualmente, o projeto apoia 3 famílias missionárias, mantém um centro de estudos bíblicos e realiza ações sociais periódicas para auxílio em tempos de seca severa.
    `,
    tags: ["Plantação", "Brasil"],
    bulletins: [
      { id: "1", title: "Boletim Ministerial - Abril 2026", date: "15/04/2026" },
      { id: "2", title: "Informativo Campo Sertão - Março 2026", date: "10/03/2026" },
      { id: "3", title: "Relatório de Atividades - Fevereiro 2026", date: "05/02/2026" },
    ],
  };

  return (
    <div className="min-h-screen bg-background">
      <SiteHeader />

      <main className="mx-auto max-w-5xl px-4 py-12 md:px-8">
        <Button asChild variant="ghost" size="sm" className="mb-8 gap-2">
          <Link to="/missoes">
            <ChevronLeft className="h-4 w-4" /> Voltar para Missões
          </Link>
        </Button>

        <div className="grid md:grid-cols-[1fr_300px] gap-12">
          <div>
            <div className="flex flex-wrap gap-2 mb-4">
              {projeto.tags.map((tag) => (
                <span
                  key={tag}
                  className="px-2 py-0.5 bg-accent/10 text-accent text-[10px] font-bold uppercase tracking-wider rounded"
                >
                  {tag}
                </span>
              ))}
            </div>
            <h1 className="font-serif text-4xl font-bold mb-6 text-primary">{projeto.name}</h1>

            <div className="prose prose-stone max-w-none text-muted-foreground leading-relaxed space-y-4">
              <p className="text-lg font-medium text-foreground">{projeto.summary}</p>
              {projeto.fullDescription.split("\n\n").map((para, i) => (
                <p key={i}>{para}</p>
              ))}
            </div>

            {/* Boletim Ministerial Section */}
            <section className="mt-16">
              <div className="flex items-center gap-2 mb-6 text-accent">
                <FileText className="h-6 w-6" />
                <h2 className="font-serif text-2xl font-bold text-foreground">
                  Boletins Ministeriais
                </h2>
              </div>

              <div className="space-y-4">
                {projeto.bulletins.map((b) => (
                  <Card
                    key={b.id}
                    className="border-border hover:border-accent/40 transition-colors"
                  >
                    <CardContent className="p-4 flex items-center justify-between">
                      <div>
                        <p className="font-medium">{b.title}</p>
                        <p className="text-xs text-muted-foreground">{b.date}</p>
                      </div>
                      <div className="flex gap-2">
                        <Button variant="outline" size="sm" className="gap-2">
                          <Eye className="h-4 w-4" /> Visualizar
                        </Button>
                        <Button variant="outline" size="sm" className="gap-2">
                          <Download className="h-4 w-4" /> Baixar
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            </section>
          </div>

          <aside className="space-y-8">
            <Card className="border-accent/20 bg-accent/5">
              <CardContent className="p-6">
                <h3 className="font-serif text-xl font-bold mb-4 text-primary">
                  Apoie este Projeto
                </h3>
                <p className="text-sm text-muted-foreground mb-6">
                  Sua contribuição permite que este trabalho continue avançando. Utilize nossos
                  canais oficiais e identifique sua oferta.
                </p>
                <div className="space-y-3">
                  <Button className="w-full bg-accent text-accent-foreground hover:bg-accent/90 gap-2">
                    <Heart className="h-4 w-4" /> Contribuir
                  </Button>
                  <Button variant="outline" className="w-full gap-2">
                    <Mail className="h-4 w-4" /> Entrar em Contato
                  </Button>
                </div>
              </CardContent>
            </Card>

            <div className="p-6 bg-secondary/10 rounded-xl border border-border">
              <h4 className="text-xs font-bold uppercase tracking-widest text-muted-foreground mb-4 flex items-center gap-2">
                <Globe className="h-3 w-3" /> Região de Atuação
              </h4>
              <div className="aspect-square bg-muted rounded-lg flex items-center justify-center text-muted-foreground text-xs italic">
                [Mapa da Região]
              </div>
            </div>
          </aside>
        </div>
      </main>

      <SiteFooter />
    </div>
  );
}
