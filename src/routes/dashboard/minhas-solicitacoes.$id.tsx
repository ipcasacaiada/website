import { createFileRoute, Link, useParams } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ArrowLeft, Clock, User, History, MessageCircle, FileText } from "lucide-react";

export const Route = createFileRoute("/dashboard/minhas-solicitacoes/$id")({
  component: MyRequestDetail,
});

function MyRequestDetail() {
  const { id } = useParams({ from: "/dashboard/minhas-solicitacoes/$id" });

  const request = {
    id,
    type: "Vínculo de Membro",
    status: "Em Análise",
    dataAbertura: "24/05/2024",
    responsavel: "Pr. Arthur Luiz",
    descricao: "Solicitação de vínculo por transferência.",
    mensagens: [
      {
        sender: "Igreja",
        content:
          "Seu processo está seguindo o cronograma normal do Conselho. Aguarde o contato para a entrevista.",
        date: "25/05/2024",
      },
    ],
    historico: [
      { date: "24/05/2024", action: "Solicitação criada" },
      { date: "24/05/2024", action: "Encaminhado para análise" },
    ],
  };

  return (
    <div className="container mx-auto py-10 px-4">
      <Link
        to="/dashboard/minhas-solicitacoes"
        className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-accent mb-8 transition-colors"
      >
        <ArrowLeft className="h-4 w-4" />
        Voltar para minhas solicitações
      </Link>

      <div className="grid gap-8 lg:grid-cols-3">
        <div className="lg:col-span-2 space-y-6">
          <div className="bg-card border border-border rounded-xl p-6 shadow-sm">
            <div className="flex justify-between items-start mb-6">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-widest text-accent mb-2 block">
                  {request.type}
                </span>
                <h1 className="font-serif text-2xl font-bold">Solicitação #{id.slice(0, 8)}</h1>
              </div>
              <Badge variant="secondary" className="bg-yellow-100 text-yellow-700">
                {request.status}
              </Badge>
            </div>

            <div className="grid grid-cols-2 gap-4 mb-8 bg-muted/20 p-4 rounded-lg">
              <div>
                <p className="text-[10px] text-muted-foreground uppercase font-bold mb-1">Data</p>
                <div className="flex items-center gap-2">
                  <Clock className="h-3 w-3 text-muted-foreground" />
                  <span className="text-sm font-medium">{request.dataAbertura}</span>
                </div>
              </div>
              <div>
                <p className="text-[10px] text-muted-foreground uppercase font-bold mb-1">
                  Responsável
                </p>
                <div className="flex items-center gap-2">
                  <User className="h-3 w-3 text-muted-foreground" />
                  <span className="text-sm font-medium">{request.responsavel}</span>
                </div>
              </div>
            </div>

            <div className="space-y-6">
              <h3 className="font-serif text-lg font-bold border-b pb-2">Mensagens e Respostas</h3>
              {request.mensagens.map((msg, i) => (
                <div
                  key={i}
                  className="bg-accent/5 border border-accent/10 rounded-lg p-4 space-y-2"
                >
                  <div className="flex justify-between items-center">
                    <span className="text-xs font-bold text-accent flex items-center gap-2">
                      <MessageCircle className="h-3 w-3" /> {msg.sender}
                    </span>
                    <span className="text-[10px] text-muted-foreground">{msg.date}</span>
                  </div>
                  <p className="text-sm italic text-foreground/80 leading-relaxed">
                    "{msg.content}"
                  </p>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-card border border-border rounded-xl p-6 shadow-sm">
            <h3 className="font-serif text-lg font-bold mb-4 flex items-center gap-2">
              <History className="h-5 w-5 text-muted-foreground" />
              Histórico do Processo
            </h3>
            <div className="space-y-4">
              {request.historico.map((item, i) => (
                <div
                  key={i}
                  className="flex items-center justify-between text-sm py-2 border-b last:border-0 border-dashed"
                >
                  <span className="text-muted-foreground">{item.date}</span>
                  <span className="font-medium">{item.action}</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="space-y-6">
          <div className="bg-card border border-border rounded-xl p-6 shadow-sm">
            <h3 className="font-serif text-lg font-bold mb-4">Ações</h3>
            <Button
              variant="outline"
              className="w-full text-red-600 hover:text-red-700 hover:bg-red-50 border-red-100 text-xs font-bold uppercase tracking-wider"
            >
              Cancelar Solicitação
            </Button>
            <p className="text-[10px] text-muted-foreground mt-4 text-center">
              Você só pode cancelar solicitações que ainda não foram concluídas.
            </p>
          </div>

          <div className="bg-accent/5 border border-accent/10 rounded-xl p-6">
            <div className="flex items-center gap-3 mb-4 text-accent">
              <FileText className="h-5 w-5" />
              <h4 className="font-bold text-sm">Resumo da Solicitação</h4>
            </div>
            <p className="text-xs text-muted-foreground leading-relaxed">{request.descricao}</p>
          </div>
        </div>
      </div>
    </div>
  );
}
