import { createFileRoute } from "@tanstack/react-router";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Users, MapPin, Clock, ChevronRight } from "lucide-react";

export const Route = createFileRoute("/pequenos-grupos/")({
  component: PequenosGruposPage,
});

function PequenosGruposPage() {
  const grupos = [
    {
      name: "PG Centro",
      leader: "Presb. João Silva",
      region: "Centro / República",
      time: "Terça-feira · 20h00",
    },
    {
      name: "PG Oeste",
      leader: "Diác. Marcos Souza",
      region: "Pinheiros",
      time: "Quinta-feira · 19h30",
    },
    { name: "PG Sul", leader: "Irmão Carlos Lima", region: "Santo Amaro", time: "Sábado · 18h00" },
  ];

  return (
    <div className="min-h-screen bg-background">
      <SiteHeader />

      <main className="mx-auto max-w-7xl px-4 py-12 md:px-8">
        <h1 className="font-serif text-4xl font-bold mb-6 text-primary">Pequenos Grupos</h1>

        <div className="max-w-3xl mb-12">
          <p className="text-lg leading-relaxed text-muted-foreground">
            Os Pequenos Grupos são o coração da IP Casa Caiada. São encontros semanais nos lares
            para estudo bíblico, oração e cuidado mútuo, onde fortalecemos nossa caminhada cristã em
            comunidade.
          </p>
        </div>

        <div className="grid gap-6">
          {grupos.map((g) => (
            <Card
              key={g.name}
              className="group border-border hover:border-accent/40 transition-all cursor-pointer"
            >
              <CardContent className="p-6">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
                  <div className="flex gap-4">
                    <div className="h-12 w-12 rounded-full bg-accent/10 flex items-center justify-center shrink-0">
                      <Users className="h-6 w-6 text-accent" />
                    </div>
                    <div>
                      <h3 className="font-serif text-xl font-bold group-hover:text-accent transition-colors">
                        {g.name}
                      </h3>
                      <p className="text-sm text-muted-foreground font-medium">Líder: {g.leader}</p>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-x-8 gap-y-2">
                    <div className="flex items-center gap-2 text-sm text-muted-foreground">
                      <MapPin className="h-4 w-4 text-accent" />
                      {g.region}
                    </div>
                    <div className="flex items-center gap-2 text-sm text-muted-foreground">
                      <Clock className="h-4 w-4 text-accent" />
                      {g.time}
                    </div>
                  </div>

                  <Button
                    variant="outline"
                    className="gap-2 border-accent text-accent hover:bg-accent hover:text-white"
                  >
                    Solicitar participação <ChevronRight className="h-4 w-4" />
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>

        <div className="mt-16 p-8 bg-secondary/30 rounded-xl border border-border/50 text-center max-w-4xl mx-auto">
          <h2 className="font-serif text-2xl font-bold mb-4">Como participar?</h2>
          <p className="text-muted-foreground leading-relaxed mb-6">
            Se você deseja se conectar a um grupo ou quer saber qual o PG mais próximo da sua
            residência, clique no botão abaixo e nossa equipe entrará em contato.
          </p>
          <Button className="bg-accent text-accent-foreground hover:bg-accent/90">
            Falar com a coordenação
          </Button>
        </div>
      </main>

      <SiteFooter />
    </div>
  );
}
