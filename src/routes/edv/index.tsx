import { sundaySchoolId, weekdays, displayTime } from "@/features/agenda/published";
import { AgendaReadError } from "@/features/agenda/PublicAgenda";
import { createFileRoute, Link, useLoaderData } from "@tanstack/react-router";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { BookOpen, Clock } from "lucide-react";

export const Route = createFileRoute("/edv/")({
  head: () => ({ meta: [{ title: "Escola de Vida (EDV) | IPCC" }] }),
  component: EDVPage,
});

function EDVPage() {
  const { schedule } = useLoaderData({ from: "__root__" });
  const school = schedule?.find(({ id }) => id === sundaySchoolId);

  return (
    <div className="min-h-screen bg-background">
      <SiteHeader skipToContent />

      <main id="main-content" tabIndex={-1} className="mx-auto max-w-7xl px-4 py-12 md:px-8">
        <div className="mb-12">
          <div className="mb-4 flex items-center gap-3">
            <BookOpen aria-hidden="true" className="h-8 w-8 text-accent" />
            <h1 className="font-serif text-4xl font-bold text-primary">Escola de Vida (EDV)</h1>
          </div>
          <p className="max-w-3xl text-lg leading-relaxed text-muted-foreground">
            Nossa escola de formação cristã é o espaço dedicado ao aprofundamento bíblico, teológico
            e prático para todas as idades. Acreditamos que o conhecimento de Deus é fundamental
            para uma vida de adoração e serviço.
          </p>
        </div>

        <section
          aria-labelledby="horario-edv"
          tabIndex={-1}
          data-agenda-retry-focus
          className="max-w-3xl"
        >
          <Card className="border-border">
            <CardContent className="space-y-4 p-6">
              <h2
                id="horario-edv"
                className="flex items-center gap-2 font-serif text-2xl font-bold text-primary"
              >
                <Clock aria-hidden="true" className="h-5 w-5 text-accent" /> Horário da Escola
                Dominical
              </h2>
              {school ? (
                <p className="font-medium">
                  {weekdays[school.weekday]} · {displayTime(school.time)}
                </p>
              ) : schedule !== null ? (
                <p className="text-muted-foreground">
                  O horário da Escola Dominical ainda não está publicado.
                </p>
              ) : (
                <AgendaReadError />
              )}
              <Link to="/agenda" className="font-medium text-primary underline underline-offset-4">
                Consultar Agenda
              </Link>
            </CardContent>
          </Card>
        </section>

        <section className="mt-12 rounded-xl border border-border bg-secondary/20 p-8">
          <div className="mx-auto max-w-3xl text-center">
            <h2 className="mb-4 font-serif text-2xl font-bold">Como participar?</h2>
            <p className="mb-6 text-muted-foreground">
              Visitantes são sempre bem-vindos! A lista de turmas, responsáveis e salas ainda não
              está publicada. Para saber onde e como participar, fale com a igreja pelo canal
              institucional.
            </p>
            <Button asChild variant="outline">
              <Link to="/contato">Contato institucional</Link>
            </Button>
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
