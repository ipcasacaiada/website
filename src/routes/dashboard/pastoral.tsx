import { createFileRoute, Link } from "@tanstack/react-router";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { DevotionalDashboardLink } from "@/features/devotionals/editor-page";
import { BookOpen, Calendar, CalendarClock, ClipboardCheck, Users2 } from "lucide-react";

export const Route = createFileRoute("/dashboard/pastoral")({
  component: PastoralPage,
});

function PastoralPage() {
  return (
    <div className="min-h-screen bg-background">
      <SiteHeader />
      <main className="mx-auto max-w-7xl px-4 py-12 md:px-8">
        <div className="mb-8">
          <p className="font-serif text-xs uppercase tracking-[0.3em] text-accent">
            Portal IPCC · Pastoral
          </p>
          <h1 className="mt-2 font-serif text-3xl font-bold text-foreground md:text-4xl">
            Conselho e Pastoral
          </h1>
        </div>

        <DevotionalDashboardLink />

        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-4">
          <Link to="/dashboard/recadastros" className="block">
            <Card className="h-full border-border/50 hover:border-accent/40 transition-all cursor-pointer">
              <CardHeader>
                <ClipboardCheck className="h-8 w-8 text-accent mb-2" />
                <CardTitle>Declarações enviadas</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-sm text-muted-foreground">
                  Revise recadastros adultos, confirme identidade e efetive atualizações na ficha
                  institucional.
                </p>
              </CardContent>
            </Card>
          </Link>

          <Link to="/dashboard/gabinete" search={{ aba: "pastor" }} className="block">
            <Card className="h-full border-border/50 hover:border-accent/40 transition-all cursor-pointer">
              <CardHeader>
                <CalendarClock className="h-8 w-8 text-accent mb-2" />
                <CardTitle>Gabinete pastoral agendável</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-sm text-muted-foreground">
                  Gerencie sua disponibilidade, atendimentos confirmados e anotações confidenciais.
                </p>
              </CardContent>
            </Card>
          </Link>

          <Card className="border-border/50 hover:border-accent/40 transition-all cursor-pointer">
            <CardHeader>
              <Users2 className="h-8 w-8 text-accent mb-2" />
              <CardTitle>Rol de Membros</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-sm text-muted-foreground">
                Lista completa e detalhada de todos os membros vinculados.
              </p>
            </CardContent>
          </Card>

          <Link to="/dashboard/solicitacoes" className="block">
            <Card className="h-full border-border/50 hover:border-accent/40 transition-all cursor-pointer">
              <CardHeader>
                <Calendar className="h-8 w-8 text-accent mb-2" />
                <CardTitle>Visitas e Gabinetes</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-sm text-muted-foreground">
                  Solicitações legadas de visita e acompanhamento pastoral na Central.
                </p>
              </CardContent>
            </Card>
          </Link>

          <Card className="border-border/50 hover:border-accent/40 transition-all cursor-pointer">
            <CardHeader>
              <BookOpen className="h-8 w-8 text-accent mb-2" />
              <CardTitle>Atas do Conselho</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-sm text-muted-foreground">
                Repositório seguro de decisões e atas oficiais.
              </p>
            </CardContent>
          </Card>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
