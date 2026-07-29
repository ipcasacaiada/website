import { createFileRoute, Link } from "@tanstack/react-router";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Music, BookOpen, Heart, Users, Shield, Globe } from "lucide-react";

export const Route = createFileRoute("/ministerios/")({
  component: MinisteriosPage,
});

function MinisteriosPage() {
  const ministerios = [
    {
      name: "Ensino",
      icon: BookOpen,
      summary: "Dedicado à Escola de Vida e formação teológica da igreja.",
    },
    {
      name: "Música e Louvor",
      icon: Music,
      summary: "Zela pela adoração através da música, salmos e hinos.",
    },
    {
      name: "Ação Social",
      icon: Heart,
      summary: "Cuidado prático com os necessitados e apoio à comunidade.",
    },
    {
      name: "Mulheres",
      icon: Users,
      summary: "Comunhão e edificação mútua entre as irmãs da igreja.",
    },
    { name: "Homens", icon: Shield, summary: "Doutrina e vida cristã para o público masculino." },
    { name: "Infantil", icon: Globe, summary: "Ensino bíblico lúdico e seguro para as crianças." },
  ];

  return (
    <div className="min-h-screen bg-background">
      <SiteHeader />

      <main className="mx-auto max-w-7xl px-4 py-12 md:px-8">
        <h1 className="font-serif text-4xl font-bold mb-4 text-primary">Ministérios</h1>
        <p className="text-muted-foreground max-w-2xl mb-12">
          Cada membro é chamado para servir ao corpo de Cristo segundo os dons concedidos pelo
          Espírito. Conheça as áreas de atuação na IP Casa Caiada.
        </p>

        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-8">
          {ministerios.map((m) => (
            <Card
              key={m.name}
              className="group overflow-hidden border-border hover:border-accent/40 transition-all"
            >
              <div className="h-48 bg-muted flex items-center justify-center">
                <m.icon className="h-16 w-16 text-accent/30" />
              </div>
              <CardContent className="p-6">
                <h3 className="font-serif text-xl font-bold mb-2 group-hover:text-accent transition-colors">
                  {m.name}
                </h3>
                <p className="text-sm text-muted-foreground mb-6 leading-relaxed">{m.summary}</p>
                {m.name === "Ensino" ? (
                  <Button
                    asChild
                    variant="outline"
                    className="w-full border-accent text-accent hover:bg-accent hover:text-white"
                  >
                    <Link to="/edv">Saber mais</Link>
                  </Button>
                ) : (
                  <Button
                    variant="outline"
                    className="w-full border-accent text-accent hover:bg-accent hover:text-white"
                  >
                    Saber mais
                  </Button>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      </main>

      <SiteFooter />
    </div>
  );
}
