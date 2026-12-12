import { readInstitutionalSlots } from "@/features/public-institutional/institutional-slots";
import { createFileRoute, Link } from "@tanstack/react-router";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { ChevronRight, Target, Shield, MapPin, Globe, History } from "lucide-react";

export const Route = createFileRoute("/nossa-igreja/")({
  loader: () => readInstitutionalSlots(),
  headers: () => ({ "Cache-Control": "private, no-store" }),
  component: NossaIgrejaPage,
});

function NossaIgrejaPage() {
  const slots = Route.useLoaderData();
  const sections = [
    { id: "missao", title: "Missão e Visão", icon: Target },
    { id: "cremos", title: "O Que Cremos", icon: Shield },
    { id: "missoes", title: "Missões", icon: Globe },
    { id: "congregacoes", title: "Congregações", icon: MapPin },
    ...(slots.historia_narrativa
      ? [{ id: "historia", title: "Nossa História", icon: History }]
      : []),
  ];

  return (
    <div className="min-h-screen bg-background">
      <SiteHeader skipToContent />

      <main id="main-content" tabIndex={-1} className="mx-auto max-w-7xl px-4 py-12 md:px-8">
        <h1 className="font-serif text-4xl font-bold mb-6 text-primary">Nossa Igreja</h1>

        <div className="max-w-3xl">
          <p className="text-lg leading-relaxed text-muted-foreground mb-12">
            {slots.apresentacao ??
              "A Igreja Presbiteriana de Casa Caiada (IP Casa Caiada) é uma comunidade cristã herdeira da Reforma Protestante, comprometida com a soberania de Deus, a autoridade das Escrituras e a proclamação do Evangelho em Olinda."}
          </p>
        </div>

        {/* Anchor Menu */}
        <div className="flex flex-wrap gap-4 mb-16 border-b border-border pb-6">
          {sections.map((s) => (
            <a
              key={s.id}
              href={`#${s.id}`}
              className="flex items-center gap-2 px-4 py-2 rounded-full border border-border hover:border-accent hover:text-accent transition-all text-sm font-medium"
            >
              <s.icon className="h-4 w-4" />
              {s.title}
            </a>
          ))}
        </div>

        {/* Content Sections */}
        <div className="space-y-24 mb-20">
          {/* Missão e Visão */}
          <section id="missao" className="scroll-mt-24">
            <div className="grid md:grid-cols-3 gap-8">
              <div className="bg-card p-8 rounded-lg border border-border">
                <h3 className="font-serif text-xl font-bold mb-4 text-accent uppercase tracking-wider">
                  Missão
                </h3>
                <p className="text-muted-foreground leading-relaxed">
                  {slots.missao ??
                    "Glorificar a Deus através da adoração reverente, pregação fiel da Sua Palavra e o cuidado com o próximo."}
                </p>
              </div>
              <div className="bg-card p-8 rounded-lg border border-border">
                <h3 className="font-serif text-xl font-bold mb-4 text-accent uppercase tracking-wider">
                  Visão
                </h3>
                <p className="text-muted-foreground leading-relaxed">
                  {slots.visao ??
                    "Ser uma igreja de referência na sã doutrina e no amor fraterno, impactando a cidade com o Evangelho de Cristo."}
                </p>
              </div>
              <div className="bg-card p-8 rounded-lg border border-border">
                <h3 className="font-serif text-xl font-bold mb-4 text-accent uppercase tracking-wider">
                  Valores
                </h3>
                {slots.valores ? (
                  <p className="whitespace-pre-line text-muted-foreground">{slots.valores}</p>
                ) : (
                  <ul className="text-muted-foreground space-y-2">
                    <li className="flex items-center gap-2">
                      <ChevronRight className="h-4 w-4 text-accent" /> Soberania de Deus
                    </li>
                    <li className="flex items-center gap-2">
                      <ChevronRight className="h-4 w-4 text-accent" /> Supremacia das Escrituras
                    </li>
                    <li className="flex items-center gap-2">
                      <ChevronRight className="h-4 w-4 text-accent" /> Culto Racional
                    </li>
                    <li className="flex items-center gap-2">
                      <ChevronRight className="h-4 w-4 text-accent" /> Zelo Doutrinário
                    </li>
                  </ul>
                )}
              </div>
            </div>
          </section>

          {/* O Que Cremos */}
          <section id="cremos" className="scroll-mt-24">
            <div className="mb-8">
              <h2 className="font-serif text-3xl font-bold mb-4">O Que Cremos</h2>
              <p className="text-muted-foreground max-w-3xl">
                {slots.cremos_intro ??
                  "Cremos na Bíblia como única regra de fé e prática. Somos uma igreja confessional que subscreve integralmente os Símbolos de Fé de Westminster."}
              </p>
            </div>

            <div className="grid gap-6">
              {[
                {
                  name: "Confissão de Fé",
                  desc: "A exposição sistemática da doutrina bíblica adotada por igrejas presbiterianas ao redor do mundo.",
                },
                {
                  name: "Catecismo Maior",
                  desc: "Instrução doutrinária detalhada em formato de perguntas e respostas para adultos.",
                },
                {
                  name: "Catecismo Menor",
                  desc: "Resumo conciso das verdades fundamentais, ideal para o ensino de crianças e novos membros.",
                },
              ].map((doc) => (
                <div
                  key={doc.name}
                  className="flex flex-col md:flex-row md:items-center justify-between p-6 bg-card rounded-lg border border-border gap-6"
                >
                  <div>
                    <h4 className="font-bold text-lg mb-1">{doc.name}</h4>
                    <p className="text-sm text-muted-foreground">{doc.desc}</p>
                  </div>
                </div>
              ))}
            </div>

            <div className="mt-12 pt-8 border-t border-border">
              <h4 className="font-serif text-lg font-bold mb-4 text-muted-foreground uppercase tracking-widest">
                Credos Históricos
              </h4>
              <div className="flex flex-wrap gap-4 text-sm font-medium">
                <span className="px-3 py-1 bg-secondary rounded text-secondary-foreground">
                  Credo Apostólico
                </span>
                <span className="px-3 py-1 bg-secondary rounded text-secondary-foreground">
                  Credo Niceno-Constantinopolitano
                </span>
                <span className="px-3 py-1 bg-secondary rounded text-secondary-foreground">
                  Credo de Atanásio
                </span>
              </div>
            </div>
          </section>

          {/* Missões e Congregações Cards */}
          <div className="grid md:grid-cols-2 gap-12">
            <section id="missoes" className="scroll-mt-24">
              <h2 className="font-serif text-3xl font-bold mb-6">Missões</h2>
              <Card className="group overflow-hidden hover:border-accent/40 transition-colors">
                <div className="h-48 bg-muted" />
                <CardContent className="p-6">
                  <h3 className="font-bold text-xl mb-2">Visão Missionária</h3>
                  <p className="text-muted-foreground mb-4 line-clamp-2">
                    Nossa igreja está empenhada em levar o Evangelho a todos os povos, apoiando
                    obreiros e projetos em diversos lugares.
                  </p>
                  <Button
                    asChild
                    variant="link"
                    className="p-0 text-accent group-hover:translate-x-1 transition-transform"
                  >
                    <Link to="/missoes">Saiba mais →</Link>
                  </Button>
                </CardContent>
              </Card>
            </section>

            <section id="congregacoes" className="scroll-mt-24">
              <h2 className="font-serif text-3xl font-bold mb-6">Congregações</h2>
              <Card className="group overflow-hidden hover:border-accent/40 transition-colors">
                <div className="h-48 bg-muted" />
                <CardContent className="p-6">
                  <h3 className="font-bold text-xl mb-2">Presença na Região</h3>
                  <p className="text-muted-foreground mb-4 line-clamp-2">
                    Confira o endereço da sede e como consultar locais e horários.
                  </p>
                  <Button
                    asChild
                    variant="link"
                    className="p-0 text-accent group-hover:translate-x-1 transition-transform"
                  >
                    <Link to="/congregacoes">Ver informações de visita →</Link>
                  </Button>
                </CardContent>
              </Card>
            </section>
          </div>

          {slots.historia_narrativa && (
            <section id="historia" className="scroll-mt-24 max-w-3xl">
              <h2 className="font-serif text-3xl font-bold mb-6">Nossa História</h2>
              <p className="whitespace-pre-line leading-relaxed text-muted-foreground">
                {slots.historia_narrativa}
              </p>
            </section>
          )}
        </div>
      </main>

      <SiteFooter />
    </div>
  );
}
