import { createFileRoute } from "@tanstack/react-router";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { Card, CardContent } from "@/components/ui/card";
import { Briefcase, Mail, ChevronRight, Lock } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { Link } from "@tanstack/react-router";

export const Route = createFileRoute("/servicos-membros/")({
  component: ServicosMembrosPage,
});

function ServicosMembrosPage() {
  const { isAuthenticated } = useAuth();

  // Mock de serviços
  const servicos = [
    {
      name: "José Silva",
      service: "Contabilidade",
      summary: "Assessoria contábil completa para empresas e pessoas físicas.",
      contact: "contato@exemplo.com",
    },
    {
      name: "Maria Oliveira",
      service: "Advocacia",
      summary: "Especialista em direito civil e família.",
      contact: "juridico@exemplo.com",
    },
    {
      name: "Carlos Santos",
      service: "Manutenção Residencial",
      summary: "Elétrica, hidráulica e pequenos reparos.",
      contact: "(11) 99999-9999",
    },
  ];

  if (!isAuthenticated) {
    return (
      <div className="min-h-screen bg-background">
        <SiteHeader />
        <main className="mx-auto max-w-7xl px-4 py-32 md:px-8 text-center">
          <div className="max-w-md mx-auto">
            <Lock className="h-16 w-16 text-accent mx-auto mb-6 opacity-20" />
            <h1 className="font-serif text-3xl font-bold mb-4">Acesso Restrito</h1>
            <p className="text-muted-foreground mb-8">
              Esta página é exclusiva para membros da IP Casa Caiada. Por favor, faça login para
              visualizar os serviços profissionais de nossa comunidade.
            </p>
            <div className="flex justify-center gap-4">
              <Button asChild className="bg-accent text-accent-foreground hover:bg-accent/90">
                <Link to="/login">Entrar</Link>
              </Button>
              <Button asChild variant="outline">
                <Link to="/">Voltar ao início</Link>
              </Button>
            </div>
          </div>
        </main>
        <SiteFooter />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <SiteHeader />

      <main className="mx-auto max-w-7xl px-4 py-12 md:px-8">
        <h1 className="font-serif text-4xl font-bold mb-4 text-primary">Serviços Profissionais</h1>
        <p className="text-muted-foreground max-w-2xl mb-12">
          Promovemos a mútua cooperação entre os membros de nossa igreja, facilitando o contato para
          serviços e parcerias profissionais.
        </p>

        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-8">
          {servicos.map((s) => (
            <Card
              key={s.name}
              className="group border-border hover:border-accent/40 transition-all"
            >
              <CardContent className="p-6">
                <div className="h-12 w-12 rounded-full bg-accent/10 flex items-center justify-center mb-6">
                  <Briefcase className="h-6 w-6 text-accent" />
                </div>
                <h3 className="font-serif text-xl font-bold mb-1 group-hover:text-accent transition-colors">
                  {s.service}
                </h3>
                <p className="text-sm font-medium text-muted-foreground mb-4">{s.name}</p>
                <p className="text-sm text-muted-foreground mb-6 leading-relaxed">{s.summary}</p>
                <Button
                  variant="outline"
                  className="w-full border-accent text-accent hover:bg-accent hover:text-white gap-2"
                >
                  <Mail className="h-4 w-4" /> Entrar em contato
                </Button>
              </CardContent>
            </Card>
          ))}
        </div>
      </main>

      <SiteFooter />
    </div>
  );
}
