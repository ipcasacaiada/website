import { createFileRoute, Link } from "@tanstack/react-router";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useAuth } from "@/contexts/AuthContext";
import { CalendarClock, Settings, Users, ShieldAlert } from "lucide-react";

export const Route = createFileRoute("/dashboard/admin")({
  component: AdminPage,
});

function AdminPage() {
  const { hasRole } = useAuth();

  if (!hasRole("admin")) {
    return (
      <div className="min-h-screen bg-background">
        <SiteHeader />
        <main className="mx-auto max-w-7xl px-4 py-12 md:px-8">
          <h1 className="font-serif text-3xl font-bold text-foreground">
            Área exclusiva da administração.
          </h1>
          <Link
            to="/dashboard"
            className="mt-4 inline-flex text-sm font-medium text-primary underline underline-offset-4"
          >
            Voltar ao portal
          </Link>
        </main>
        <SiteFooter />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <SiteHeader />
      <main className="mx-auto max-w-7xl px-4 py-12 md:px-8">
        <div className="mb-8">
          <p className="font-serif text-xs uppercase tracking-[0.3em] text-accent">
            Portal IPCC · Administração
          </p>
          <h1 className="mt-2 font-serif text-3xl font-bold text-foreground md:text-4xl">
            Gestão Administrativa
          </h1>
        </div>

        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-4">
          <Card className="border-border/50 hover:border-accent/40 transition-all cursor-pointer">
            <CardHeader>
              <Users className="h-8 w-8 text-accent mb-2" />
              <CardTitle>Usuários e Perfis</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-sm text-muted-foreground">
                Gerencie quem tem acesso ao portal e seus respectivos papéis.
              </p>
            </CardContent>
          </Card>

          <Link to="/dashboard/gabinete" search={{ aba: "configuracao" }} className="block">
            <Card className="h-full border-border/50 hover:border-accent/40 transition-all cursor-pointer">
              <CardHeader>
                <CalendarClock aria-hidden="true" className="h-8 w-8 text-accent mb-2" />
                <CardTitle>Prazo do gabinete</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-sm text-muted-foreground">
                  Defina até quando a pessoa pode cancelar ou remarcar pelo portal.
                </p>
              </CardContent>
            </Card>
          </Link>

          <Card className="border-border/50 hover:border-accent/40 transition-all cursor-pointer">
            <CardHeader>
              <Settings className="h-8 w-8 text-accent mb-2" />
              <CardTitle>Configurações</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-sm text-muted-foreground">
                Ajustes globais do sistema e integrações do portal.
              </p>
            </CardContent>
          </Card>

          <Card className="border-border/50 hover:border-accent/40 transition-all cursor-pointer">
            <CardHeader>
              <ShieldAlert className="h-8 w-8 text-accent mb-2" />
              <CardTitle>Logs de Auditoria</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-sm text-muted-foreground">
                Acompanhe todas as ações críticas realizadas no sistema.
              </p>
            </CardContent>
          </Card>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
