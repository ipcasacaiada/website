import { createFileRoute, Link, useParams } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ArrowLeft, Megaphone, Calendar, Clock, Share2 } from "lucide-react";

export const Route = createFileRoute("/dashboard/avisos/$id")({
  component: AvisoDetail,
});

function AvisoDetail() {
  const { id } = useParams({ from: "/dashboard/avisos/$id" });

  // Dados mockados
  const aviso = {
    id,
    title: "Reunião Extraordinária de Líderes",
    category: "Geral",
    priority: "Urgente",
    date: "28/05/2026",
    content: `Prezados líderes,

Informamos que haverá uma reunião extraordinária no próximo sábado para alinhamento das escalas do próximo mês e planejamento da conferência anual.

Pauta principal:
1. Revisão do calendário de eventos
2. Escalas de voluntários
3. Orçamento para o congresso

Contamos com a presença de todos.

Secretaria IPCC`,
    author: "Secretaria",
    location: "Salão Nobre",
    time: "19:30",
  };

  return (
    <div className="container mx-auto py-10 px-4">
      <Link
        to="/dashboard"
        className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-accent mb-8 transition-colors"
      >
        <ArrowLeft className="h-4 w-4" />
        Voltar para o Dashboard
      </Link>

      <div className="max-w-4xl mx-auto">
        <div className="bg-card border border-border rounded-2xl overflow-hidden shadow-sm">
          <div className="bg-accent p-8 text-white">
            <div className="flex justify-between items-start mb-4">
              <Badge className="bg-white/20 hover:bg-white/30 text-white border-0 uppercase tracking-widest text-[10px]">
                {aviso.category}
              </Badge>
              {aviso.priority === "Urgente" && (
                <Badge className="bg-red-500 hover:bg-red-600 text-white border-0 uppercase tracking-widest text-[10px] animate-pulse">
                  {aviso.priority}
                </Badge>
              )}
            </div>
            <h1 className="font-serif text-3xl md:text-4xl font-bold mb-4">{aviso.title}</h1>
            <div className="flex flex-wrap gap-6 text-white/80 text-sm">
              <div className="flex items-center gap-2">
                <Calendar className="h-4 w-4" />
                <span>{aviso.date}</span>
              </div>
              <div className="flex items-center gap-2">
                <Clock className="h-4 w-4" />
                <span>{aviso.time}</span>
              </div>
              <div className="flex items-center gap-2">
                <Megaphone className="h-4 w-4" />
                <span>Enviado por: {aviso.author}</span>
              </div>
            </div>
          </div>

          <div className="p-8 space-y-8">
            <div className="prose prose-sm max-w-none text-foreground/80 leading-relaxed whitespace-pre-wrap">
              {aviso.content}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-8 border-t border-dashed">
              <div className="flex items-center gap-3 p-4 bg-muted/30 rounded-xl border border-border">
                <div className="bg-accent/10 p-2 rounded-lg">
                  <Share2 className="h-4 w-4 text-accent" />
                </div>
                <div>
                  <p className="text-[10px] uppercase font-bold text-muted-foreground">
                    Localização
                  </p>
                  <p className="text-sm font-medium">{aviso.location}</p>
                </div>
              </div>

              <div className="flex gap-2">
                <Button className="flex-1 bg-accent hover:bg-accent/90 uppercase font-bold tracking-wider text-xs">
                  Confirmar Presença
                </Button>
                <Button variant="outline" className="uppercase font-bold tracking-wider text-xs">
                  Adicionar à Agenda
                </Button>
              </div>
            </div>
          </div>
        </div>

        <div className="mt-8 text-center">
          <p className="text-xs text-muted-foreground italic">
            Este aviso foi enviado para todos os membros ativos no sistema.
          </p>
        </div>
      </div>
    </div>
  );
}
