import { createFileRoute, Link, useParams } from "@tanstack/react-router";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  ArrowLeft,
  Clock,
  User,
  CheckCircle2,
  MessageCircle,
  Lock,
  Send,
  History,
  Check,
  X,
  RefreshCcw,
  UserCircle,
} from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

export const Route = createFileRoute("/dashboard/solicitacoes/$id")({
  component: RequestDetail,
});

function RequestDetail() {
  const { id } = useParams({ from: "/dashboard/solicitacoes/$id" });
  const [response, setResponse] = useState("");
  const [internalNote, setInternalNote] = useState("");

  // Dados mockados baseados no ID ou tipo
  const requestData: Record<string, any> = {
    "novo-membro": {
      type: "Vínculo de Membro",
      title: "Solicitação de Vínculo de Membro",
      solicitante: "João Silva",
      status: "Em Análise",
      descricao:
        "Gostaria de solicitar meu vínculo como membro da IPCC. Estou vindo da Igreja Presbiteriana de Belo Horizonte e já possuo a carta de recomendação.",
      atendimento: [
        {
          user: "Pr. Arthur Luiz",
          content:
            "Recebemos sua solicitação, João. Favor enviar a cópia da carta para a secretaria.",
          date: "24/05/2024 - 14:30",
          isInternal: false,
        },
      ],
    },
    "visita-pastoral": {
      type: "Contato Pastoral",
      title: "Pedido de Oração e Visita",
      solicitante: "Maria Oliveira",
      status: "Aberta",
      descricao:
        "Solicito uma visita pastoral para minha mãe que está hospitalizada no Hospital São Lucas, quarto 402.",
      atendimento: [],
    },
    gabinete: {
      type: "Gabinete Pastoral",
      title: "Agendamento de Gabinete",
      solicitante: "Pedro Santos",
      status: "Em Análise",
      descricao:
        "Gostaria de agendar um horário para aconselhamento pastoral sobre questões familiares.",
      atendimento: [
        {
          user: "Secretária",
          content: "Verificando agenda para quarta-feira às 15h.",
          date: "23/05/2024 - 11:00",
          isInternal: true,
        },
      ],
    },
    "diaconia-cesta": {
      type: "Diaconia",
      title: "Pedido de cesta básica",
      solicitante: "Pedro Santos",
      status: "Aberta",
      descricao:
        "A família de um vizinho está passando por dificuldades extremas e gostaria de solicitar uma cesta básica emergencial.",
      atendimento: [],
    },
  };

  const currentRequest = requestData[id] || {
    id,
    type: id.includes("vínculo")
      ? "Vínculo de Membro"
      : id.includes("PG")
        ? "Pequeno Grupo"
        : "Solicitação Geral",
    title: `Chamado #${id.slice(0, 8)}`,
    solicitante: "Usuário do Sistema",
    status: "Em Análise",
    descricao: "Detalhes da solicitação carregados dinamicamente.",
  };

  const request = {
    ...currentRequest,
    id,
    email: "usuario@example.com",
    dataAbertura: "24/05/2024 - 10:30",
    responsavel: "Pr. Arthur Luiz",
    historico: [
      {
        date: "24/05/2024 - 10:30",
        user: currentRequest.solicitante,
        action: "Solicitação criada",
        icon: Clock,
      },
      { date: "24/05/2024 - 14:15", user: "Sistema", action: "Status alterado", icon: RefreshCcw },
    ],
  };

  return (
    <div className="container mx-auto py-10 px-4">
      <Link
        to="/dashboard/solicitacoes"
        className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-accent mb-8 transition-colors"
      >
        <ArrowLeft className="h-4 w-4" />
        Voltar para a Central
      </Link>

      <div className="grid gap-8 lg:grid-cols-3">
        <div className="lg:col-span-2 space-y-6">
          <div className="bg-card border border-border rounded-xl p-6">
            <div className="flex justify-between items-start mb-6">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-widest text-accent mb-2 block">
                  {request.type} • #{id.slice(0, 8)}
                </span>
                <h1 className="font-serif text-2xl font-bold">{request.title}</h1>
              </div>
              <Badge
                variant="secondary"
                className="bg-yellow-100 text-yellow-700 uppercase tracking-wider"
              >
                {request.status}
              </Badge>
            </div>

            <div className="grid gap-6 md:grid-cols-2 mb-8 bg-muted/30 p-4 rounded-lg">
              <div className="space-y-4">
                <div className="flex items-center gap-3">
                  <UserCircle className="h-4 w-4 text-muted-foreground" />
                  <div>
                    <p className="text-[10px] text-muted-foreground uppercase">Solicitante</p>
                    <p className="font-medium text-sm">{request.solicitante}</p>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <Clock className="h-4 w-4 text-muted-foreground" />
                  <div>
                    <p className="text-[10px] text-muted-foreground uppercase">Abertura</p>
                    <p className="font-medium text-sm">{request.dataAbertura}</p>
                  </div>
                </div>
              </div>
              <div className="space-y-4">
                <div className="flex items-center gap-3">
                  <User className="h-4 w-4 text-muted-foreground" />
                  <div>
                    <p className="text-[10px] text-muted-foreground uppercase">Responsável</p>
                    <p className="font-medium text-sm">{request.responsavel}</p>
                  </div>
                </div>
              </div>
            </div>

            <div className="space-y-3 mb-8">
              <h3 className="text-sm font-bold uppercase tracking-wider text-muted-foreground border-b pb-1">
                Descrição
              </h3>
              <p className="text-sm text-foreground leading-relaxed whitespace-pre-wrap">
                {request.descricao}
              </p>
            </div>

            <div className="space-y-6 border-t pt-8">
              <h3 className="font-serif text-lg font-bold flex items-center gap-2">
                <MessageCircle className="h-5 w-5 text-accent" />
                Atendimento
              </h3>

              {/* Histórico de Mensagens */}
              <div className="space-y-4 mb-8">
                {request.atendimento?.map((msg: any, i: number) => (
                  <div
                    key={i}
                    className={`p-4 rounded-xl border ${msg.isInternal ? "bg-yellow-50/30 border-yellow-100" : "bg-accent/5 border-accent/10"}`}
                  >
                    <div className="flex justify-between items-start mb-2">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-sm">{msg.user}</span>
                        {msg.isInternal && (
                          <Badge className="text-[9px] bg-yellow-100 text-yellow-700 hover:bg-yellow-100 border-none uppercase">
                            Interno
                          </Badge>
                        )}
                      </div>
                      <span className="text-[10px] text-muted-foreground uppercase">
                        {msg.date}
                      </span>
                    </div>
                    <p className="text-sm text-foreground leading-relaxed">{msg.content}</p>
                  </div>
                ))}
              </div>

              <Tabs defaultValue="public" className="w-full">
                <TabsList className="grid w-full grid-cols-2 mb-4">
                  <TabsTrigger
                    value="public"
                    className="text-xs font-bold uppercase tracking-wider"
                  >
                    Resposta ao Solicitante
                  </TabsTrigger>
                  <TabsTrigger
                    value="internal"
                    className="text-xs font-bold uppercase tracking-wider"
                  >
                    Observação Interna
                  </TabsTrigger>
                </TabsList>

                <TabsContent value="public" className="space-y-4">
                  <div className="space-y-2">
                    <Label htmlFor="public-response" className="text-xs text-muted-foreground">
                      Sua resposta será visível para o solicitante e enviada por notificação.
                    </Label>
                    <Textarea
                      id="public-response"
                      placeholder="Escreva aqui as orientações ou respostas para o solicitante..."
                      value={response}
                      onChange={(e) => setResponse(e.target.value)}
                      className="min-h-[120px]"
                    />
                  </div>
                  <Button
                    className="bg-accent hover:bg-accent/90 w-full sm:w-auto font-bold uppercase tracking-widest text-[10px]"
                    onClick={() => {
                      alert("Resposta enviada com sucesso!");
                      setResponse("");
                    }}
                  >
                    <Send className="h-3 w-3 mr-2" /> Enviar Resposta
                  </Button>
                </TabsContent>

                <TabsContent value="internal" className="space-y-4">
                  <div className="space-y-2">
                    <Label
                      htmlFor="internal-note"
                      className="text-xs flex items-center gap-1 text-muted-foreground"
                    >
                      <Lock className="h-3 w-3" /> Apenas membros autorizados da trilha podem ver
                      esta nota.
                    </Label>
                    <Textarea
                      id="internal-note"
                      placeholder="Anote detalhes técnicos ou observações internas..."
                      value={internalNote}
                      onChange={(e) => setInternalNote(e.target.value)}
                      className="min-h-[120px] bg-yellow-50/30 border-yellow-100"
                    />
                  </div>
                  <div className="flex flex-col sm:flex-row items-center gap-4">
                    <Button
                      variant="outline"
                      className="w-full sm:w-auto font-bold uppercase tracking-widest text-[10px]"
                      onClick={() => {
                        alert("Nota interna salva!");
                        setInternalNote("");
                      }}
                    >
                      Salvar Nota Interna
                    </Button>
                    <label className="flex items-center gap-2 text-[10px] font-bold uppercase text-muted-foreground cursor-pointer tracking-tighter">
                      <input type="checkbox" className="rounded border-gray-300" />
                      Marcar como visível ao solicitante
                    </label>
                  </div>
                </TabsContent>
              </Tabs>
            </div>
          </div>

          <div className="bg-card border border-border rounded-xl p-6">
            <h3 className="font-serif text-lg font-bold mb-6 flex items-center gap-2">
              <History className="h-5 w-5 text-muted-foreground" />
              Histórico
            </h3>
            <div className="space-y-6">
              {request.historico.map((item: any, i: number) => (
                <div key={i} className="flex gap-4 relative">
                  {i !== request.historico.length - 1 && (
                    <div className="absolute left-[11px] top-6 bottom-0 w-px bg-border" />
                  )}
                  <div className="bg-muted p-1.5 rounded-full z-10">
                    <item.icon className="h-3 w-3 text-muted-foreground" />
                  </div>
                  <div>
                    <p className="text-sm font-medium">
                      <span className="text-accent font-bold">{item.user}</span>: {item.action}
                    </p>
                    <p className="text-[10px] text-muted-foreground uppercase">{item.date}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="space-y-6">
          <div className="bg-card border border-border rounded-xl p-6">
            <h3 className="font-serif text-lg font-bold mb-4">Ações da Trilha</h3>
            <div className="space-y-4">
              <div className="space-y-2">
                <Label className="text-[10px] uppercase font-bold text-muted-foreground">
                  Mudar Status
                </Label>
                <Select defaultValue="analise">
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="aberta">Aberta</SelectItem>
                    <SelectItem value="analise">Em Análise</SelectItem>
                    <SelectItem value="andamento">Em Andamento</SelectItem>
                    <SelectItem value="aguardando">Aguardando Solicitante</SelectItem>
                    <SelectItem value="concluida">Concluída</SelectItem>
                    <SelectItem value="cancelada">Cancelada</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label className="text-[10px] uppercase font-bold text-muted-foreground">
                  Responsável
                </Label>
                <Button variant="outline" className="w-full justify-start font-normal text-xs">
                  <User className="h-3 w-3 mr-2" /> Trocar Responsável
                </Button>
                <Button
                  variant="secondary"
                  className="w-full justify-start font-normal text-xs bg-accent/5 text-accent hover:bg-accent/10 border-accent/10"
                >
                  <Check className="h-3 w-3 mr-2" /> Assumir Solicitação
                </Button>
              </div>

              <div className="pt-4 space-y-2 border-t">
                <Button className="w-full bg-green-600 hover:bg-green-700 text-xs uppercase font-bold tracking-wider">
                  <CheckCircle2 className="h-4 w-4 mr-2" /> Concluir Chamado
                </Button>
                <Button
                  variant="outline"
                  className="w-full text-red-600 hover:text-red-700 hover:bg-red-50 border-red-100 text-xs uppercase font-bold tracking-wider"
                >
                  <X className="h-4 w-4 mr-2" /> Cancelar Pedido
                </Button>
              </div>
            </div>
          </div>

          <div className="bg-muted/30 rounded-xl p-4 border border-border">
            <h4 className="text-[10px] font-bold uppercase mb-2 text-muted-foreground tracking-widest">
              Informações de Trilha
            </h4>
            <div className="text-[11px] space-y-2">
              <p>• Visível para: Pastores e Presbíteros</p>
              <p>• Prazo interno sugerido: 15 dias</p>
              <p>• Notificações automáticas habilitadas</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
