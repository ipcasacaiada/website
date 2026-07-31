import { createFileRoute } from "@tanstack/react-router";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { Card, CardContent } from "@/components/ui/card";
import { Clock, Calendar, MapPin, ChevronRight } from "lucide-react";

export const Route = createFileRoute("/agenda/")({
  component: AgendaPage,
});

function AgendaPage() {
  const regularSchedule = [
    { title: "Culto Matutino", day: "Domingo", time: "10h00" },
    { title: "Escola de Vida (EDV)", day: "Domingo", time: "11h30" },
    { title: "Culto Vespertino", day: "Domingo", time: "18h00" },
    { title: "Oração e Estudo", day: "Quarta-feira", time: "20h00" },
  ];

  return (
    <div className="min-h-screen bg-background">
      <SiteHeader />

      <main className="mx-auto max-w-7xl px-4 py-12 md:px-8">
        <h1 className="font-serif text-4xl font-bold mb-12 text-primary">Agenda</h1>

        <div className="grid lg:grid-cols-3 gap-12">
          {/* Horários Regulares */}
          <div className="lg:col-span-1">
            <div className="flex items-center gap-2 mb-6 text-accent">
              <Clock className="h-5 w-5" />
              <h2 className="font-serif text-2xl font-bold text-foreground">Horários Regulares</h2>
            </div>
            <div className="space-y-4">
              {regularSchedule.map((item) => (
                <div
                  key={item.title}
                  className="p-4 bg-card rounded-lg border border-border flex justify-between items-center"
                >
                  <div>
                    <p className="font-bold">{item.title}</p>
                    <p className="text-sm text-muted-foreground">{item.day}</p>
                  </div>
                  <span className="font-serif font-bold text-accent">{item.time}</span>
                </div>
              ))}
            </div>
            <div className="mt-8 p-6 bg-secondary/30 rounded-lg border border-border/50">
              <h3 className="font-serif text-lg font-bold mb-2">Visite-nos</h3>
              <p className="text-sm text-muted-foreground leading-relaxed">
                Nossas reuniões são abertas a todos. Ficaremos honrados com sua presença em qualquer
                uma de nossas programações.
              </p>
            </div>
          </div>

          {/* Calendário e Próximos Eventos */}
          <div className="lg:col-span-2 space-y-12">
            {/* Calendário placeholder */}
            <section>
              <div className="flex items-center gap-2 mb-6 text-accent">
                <Calendar className="h-5 w-5" />
                <h2 className="font-serif text-2xl font-bold text-foreground">Calendário Mensal</h2>
              </div>
              <Card className="border-border">
                <CardContent className="p-8 text-center text-muted-foreground">
                  <div className="aspect-[16/9] md:aspect-auto flex items-center justify-center border-2 border-dashed border-border rounded-lg">
                    [Módulo de Calendário Interativo]
                  </div>
                </CardContent>
              </Card>
            </section>

            {/* Próximos Eventos */}
            <section>
              <h2 className="font-serif text-2xl font-bold mb-6">Próximos Eventos</h2>
              <div className="grid gap-6">
                {[1, 2].map((i) => (
                  <Card
                    key={i}
                    className="group overflow-hidden border-border hover:border-accent/40 transition-all cursor-pointer"
                  >
                    <div className="flex flex-col md:flex-row">
                      <div className="w-full md:w-64 h-48 bg-muted shrink-0" />
                      <div className="p-6 flex flex-col justify-between">
                        <div>
                          <div className="flex items-center gap-4 text-xs font-bold uppercase tracking-wider text-accent mb-3">
                            <span className="bg-accent/10 px-2 py-1 rounded">24 Mai · 19h30</span>
                            <span className="flex items-center gap-1 text-muted-foreground">
                              <MapPin className="h-3 w-3" /> Salão Social
                            </span>
                          </div>
                          <h3 className="font-serif text-xl font-bold mb-2 group-hover:text-accent transition-colors">
                            Título do Evento Especial
                          </h3>
                          <p className="text-sm text-muted-foreground line-clamp-2 leading-relaxed">
                            Uma descrição mais detalhada sobre o evento, seu propósito e quem pode
                            participar. Descrição que pode ocupar até duas linhas no layout.
                          </p>
                        </div>
                        <div className="mt-4 flex items-center gap-1 text-accent font-medium text-sm">
                          Ver detalhes completos{" "}
                          <ChevronRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
                        </div>
                      </div>
                    </div>
                  </Card>
                ))}
              </div>
            </section>
          </div>
        </div>
      </main>

      <SiteFooter />
    </div>
  );
}
