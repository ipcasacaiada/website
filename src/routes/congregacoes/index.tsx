import { createFileRoute } from "@tanstack/react-router";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { MapPin, Phone, Clock, User } from "lucide-react";

export const Route = createFileRoute("/congregacoes/")({
  component: CongregacoesPage,
});

function CongregacoesPage() {
  const congregacoes = [
    {
      name: "Congregação Exemplo Leste",
      address: "Rua das Flores, 456 - Bairro Novo, Cidade - UF",
      pastor: "Ev. Nome do Evangelista",
      phone: "(11) 99999-9999",
      services: [
        { day: "Domingo", time: "18h00" },
        { day: "Quarta-feira", time: "19h30" },
      ],
    },
    {
      name: "Congregação Exemplo Norte",
      address: "Av. Principal, 789 - Vila Clara, Cidade - UF",
      pastor: "Presb. Nome do Responsável",
      phone: "(11) 88888-8888",
      services: [
        { day: "Domingo", time: "09h00" },
        { day: "Sexta-feira", time: "20h00" },
      ],
    },
  ];

  return (
    <div className="min-h-screen bg-background">
      <SiteHeader />

      <main className="mx-auto max-w-7xl px-4 py-12 md:px-8">
        <div className="mb-12">
          <div className="flex items-center gap-3 mb-4">
            <MapPin className="h-8 w-8 text-accent" />
            <h1 className="font-serif text-4xl font-bold text-primary">Nossas Congregações</h1>
          </div>
          <p className="text-lg leading-relaxed text-muted-foreground max-w-3xl">
            Nossa igreja se expande através de frentes missionárias e congregações em diferentes
            regiões, levando a Palavra de Deus e servindo às comunidades locais. Conheça nossos
            endereços e horários.
          </p>
        </div>

        <div className="grid gap-8 lg:grid-cols-2">
          {congregacoes.map((c) => (
            <Card key={c.name} className="border-border overflow-hidden">
              <div className="h-48 bg-muted relative">
                {/* Placeholder para mapa ou foto da frente da congregação */}
                <div className="absolute inset-0 flex items-center justify-center text-muted-foreground italic">
                  [Mapa / Foto da Congregação]
                </div>
              </div>
              <CardHeader>
                <CardTitle className="font-serif text-2xl text-primary">{c.name}</CardTitle>
              </CardHeader>
              <CardContent className="space-y-6">
                <div className="space-y-4">
                  <div className="flex items-start gap-3">
                    <MapPin className="h-5 w-5 text-accent mt-0.5" />
                    <p className="text-sm leading-relaxed">{c.address}</p>
                  </div>
                  <div className="flex items-center gap-3">
                    <User className="h-5 w-5 text-accent" />
                    <p className="text-sm font-medium">{c.pastor}</p>
                  </div>
                  <div className="flex items-center gap-3">
                    <Phone className="h-5 w-5 text-accent" />
                    <p className="text-sm">{c.phone}</p>
                  </div>
                </div>

                <div className="pt-6 border-t border-border">
                  <div className="flex items-center gap-2 mb-4 text-accent">
                    <Clock className="h-4 w-4" />
                    <p className="text-xs font-bold uppercase tracking-widest">Horários de Culto</p>
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    {c.services.map((s) => (
                      <div
                        key={s.day}
                        className="p-3 bg-secondary/10 rounded border border-border/50 text-center"
                      >
                        <p className="text-xs text-muted-foreground font-bold">{s.day}</p>
                        <p className="font-serif text-lg font-bold text-primary">{s.time}</p>
                      </div>
                    ))}
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      </main>

      <SiteFooter />
    </div>
  );
}
