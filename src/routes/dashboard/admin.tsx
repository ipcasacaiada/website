import { createFileRoute } from "@tanstack/react-router";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Settings, Users, ShieldAlert } from "lucide-react";

export const Route = createFileRoute("/dashboard/admin")({
  component: AdminPage,
});

function AdminPage() {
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

        <div className="grid gap-6 md:grid-cols-3">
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
