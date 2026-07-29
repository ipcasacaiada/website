import { createFileRoute } from "@tanstack/react-router";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { BookOpen, Users, Clock, MapPin } from "lucide-react";

export const Route = createFileRoute("/edv/")({
  component: EDVPage,
});

function EDVPage() {
  const classes = [
    {
      name: "Classe de Adultos",
      teacher: "Rev. Nome do Pastor",
      subject: "Estudo Sistemático da Confissão de Fé",
      time: "Domingo · 11h30",
      location: "Nave do Templo",
    },
    {
      name: "Classe de Jovens",
      teacher: "Presb. Nome do Presbítero",
      subject: "Vida Cristã e Cosmovisão Reformada",
      time: "Domingo · 11h30",
      location: "Sala 02",
    },
    {
      name: "Classe de Adolescentes",
      teacher: "Diác. Nome do Diácono",
      subject: "Fundamentos da Fé Cristã",
      time: "Domingo · 11h30",
      location: "Sala 03",
    },
    {
      name: "Escola Dominical Infantil",
      teacher: "Equipe de Professores",
      subject: "Histórias Bíblicas e Catecismo para Crianças",
      time: "Domingo · 11h30",
      location: "Salas Infantis",
    },
  ];

  return (
    <div className="min-h-screen bg-background">
      <SiteHeader />

      <main className="mx-auto max-w-7xl px-4 py-12 md:px-8">
        <div className="mb-12">
          <div className="flex items-center gap-3 mb-4">
            <BookOpen className="h-8 w-8 text-accent" />
            <h1 className="font-serif text-4xl font-bold text-primary">Escola de Vida (EDV)</h1>
          </div>
          <p className="text-lg leading-relaxed text-muted-foreground max-w-3xl">
            Nossa escola de formação cristã é o espaço dedicado ao aprofundamento bíblico, teológico
            e prático para todas as idades. Acreditamos que o conhecimento de Deus é fundamental
            para uma vida de adoração e serviço.
          </p>
        </div>

        <div className="grid gap-8 md:grid-cols-2">
          {classes.map((c) => (
            <Card key={c.name} className="border-border hover:border-accent/40 transition-colors">
              <CardHeader>
                <CardTitle className="font-serif text-2xl text-primary">{c.name}</CardTitle>
              </CardHeader>
              <CardContent className="space-y-6">
                <div>
                  <p className="text-xs font-bold uppercase tracking-widest text-accent mb-1">
                    Tema Atual
                  </p>
                  <p className="text-lg font-medium">{c.subject}</p>
                </div>

                <div className="grid grid-cols-2 gap-4 pt-4 border-t border-border">
                  <div className="flex items-start gap-2">
                    <Users className="h-4 w-4 text-muted-foreground mt-0.5" />
                    <div>
                      <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                        Professor
                      </p>
                      <p className="text-sm">{c.teacher}</p>
                    </div>
                  </div>
                  <div className="flex items-start gap-2">
                    <Clock className="h-4 w-4 text-muted-foreground mt-0.5" />
                    <div>
                      <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                        Horário
                      </p>
                      <p className="text-sm">{c.time}</p>
                    </div>
                  </div>
                  <div className="flex items-start gap-2">
                    <MapPin className="h-4 w-4 text-muted-foreground mt-0.5" />
                    <div>
                      <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                        Local
                      </p>
                      <p className="text-sm">{c.location}</p>
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>

        <section className="mt-20 p-8 bg-secondary/20 rounded-xl border border-border">
          <div className="max-w-3xl mx-auto text-center">
            <h2 className="font-serif text-2xl font-bold mb-4">Como participar?</h2>
            <p className="text-muted-foreground mb-6">
              A EDV acontece todos os domingos logo após o culto matutino. Não é necessário
              inscrição prévia para as classes regulares. Basta escolher a classe de seu interesse e
              dirigir-se à sala indicada. Visitantes são sempre bem-vindos!
            </p>
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
