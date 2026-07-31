import { createFileRoute } from "@tanstack/react-router";
import { DashboardPlaceholder } from "@/components/dashboard/DashboardPlaceholders";
import { Button } from "@/components/ui/button";
import { Link } from "@tanstack/react-router";
import { ArrowLeft, Clock, User, CheckCircle2 } from "lucide-react";

export const Route = createFileRoute("/dashboard/solicitacao/$id")({
  component: RequestDetail,
});

function RequestDetail() {
  const { id } = Route.useParams();

  return (
    <div className="container mx-auto py-10 px-4">
      <Link
        to="/dashboard"
        className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-accent mb-8 transition-colors"
      >
        <ArrowLeft className="h-4 w-4" />
        Voltar para o Dashboard
      </Link>

      <div className="grid gap-8 lg:grid-cols-3">
        <div className="lg:col-span-2 space-y-6">
          <div className="bg-card border border-border rounded-xl p-6">
            <div className="flex justify-between items-start mb-6">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-widest text-accent mb-2 block">
                  Solicitação #{id.slice(0, 8)}
                </span>
                <h1 className="font-serif text-3xl font-bold">Solicitação de Vínculo de Membro</h1>
              </div>
              <div className="px-3 py-1 bg-yellow-100 text-yellow-700 text-xs font-bold rounded-full uppercase tracking-wider">
                Em Análise
              </div>
            </div>

            <div className="grid gap-6 md:grid-cols-2 mb-8">
              <div className="flex items-center gap-3">
                <div className="bg-muted p-2 rounded-lg">
                  <Clock className="h-5 w-5 text-muted-foreground" />
                </div>
                <div>
                  <p className="text-xs text-muted-foreground uppercase tracking-tight">
                    Data do Pedido
                  </p>
                  <p className="font-medium text-sm">24 de Maio, 2024</p>
                </div>
              </div>
              <div className="flex items-center gap-3">
                <div className="bg-muted p-2 rounded-lg">
                  <User className="h-5 w-5 text-muted-foreground" />
                </div>
                <div>
                  <p className="text-xs text-muted-foreground uppercase tracking-tight">
                    Responsável Atual
                  </p>
                  <p className="font-medium text-sm">Pr. Arthur Luiz</p>
                </div>
              </div>
            </div>

            <div className="space-y-4">
              <h3 className="font-serif text-xl font-bold border-b border-border pb-2">Detalhes</h3>
              <p className="text-sm text-muted-foreground leading-relaxed">
                Solicitação realizada para início do processo de membresia por transferência. O
                usuário anexou a carta de recomendação da igreja anterior.
              </p>
            </div>
          </div>

          <div className="bg-card border border-border rounded-xl p-6">
            <h3 className="font-serif text-xl font-bold mb-6">Histórico de Mudanças</h3>
            <div className="space-y-6">
              {[
                {
                  date: "24/05/2024 - 10:30",
                  action: "Solicitação criada pelo usuário",
                  icon: Clock,
                },
                {
                  date: "24/05/2024 - 14:15",
                  action: "Status alterado para 'Em Análise'",
                  icon: CheckCircle2,
                },
                { date: "25/05/2024 - 09:00", action: "Atribuído ao Pr. Arthur Luiz", icon: User },
              ].map((item, i) => (
                <div key={i} className="flex gap-4 relative">
                  {i !== 2 && (
                    <div className="absolute left-[11px] top-6 bottom-0 w-px bg-border" />
                  )}
                  <div className="bg-muted p-1.5 rounded-full z-10">
                    <item.icon className="h-3 w-3 text-muted-foreground" />
                  </div>
                  <div>
                    <p className="text-sm font-medium">{item.action}</p>
                    <p className="text-xs text-muted-foreground">{item.date}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="space-y-6">
          <div className="bg-card border border-border rounded-xl p-6">
            <h3 className="font-serif text-lg font-bold mb-4">Ações Disponíveis</h3>
            <div className="space-y-3">
              <Button className="w-full bg-accent hover:bg-accent/90">Atualizar Dados</Button>
              <Button
                variant="outline"
                className="w-full text-red-600 hover:text-red-700 hover:bg-red-50 border-red-100"
              >
                Cancelar Solicitação
              </Button>
            </div>
          </div>

          <div className="bg-muted/50 rounded-xl p-6 border border-dashed border-border">
            <p className="text-xs text-muted-foreground italic">
              "Observação para o usuário: Seu processo está seguindo o cronograma normal do
              Conselho. Aguarde o contato para a entrevista."
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
