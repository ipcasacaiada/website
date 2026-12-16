import { createFileRoute } from "@tanstack/react-router";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { DevotionalDashboardLink } from "@/features/devotionals/editor-page";
import { BookOpen, Calendar, Users2 } from "lucide-react";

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

        <div className="grid gap-6 md:grid-cols-3">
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

          <Card className="border-border/50 hover:border-accent/40 transition-all cursor-pointer">
            <CardHeader>
              <Calendar className="h-8 w-8 text-accent mb-2" />
              <CardTitle>Visitas e Gabinetes</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-sm text-muted-foreground">
                Agendamentos e registros de acompanhamento pastoral.
              </p>
            </CardContent>
          </Card>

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
