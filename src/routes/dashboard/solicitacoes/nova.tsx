import { createFileRoute, Link } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ArrowLeft, Send, ClipboardList, Info } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

export const Route = createFileRoute("/dashboard/solicitacoes/nova")({
  component: NovaSolicitacao,
});

function NovaSolicitacao() {
  const [loading, setLoading] = useState(false);
  const [formData, setFormData] = useState({
    type: "",
    title: "",
    description: "",
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.type || !formData.title || !formData.description) {
      toast.error("Por favor, preencha todos os campos.");
      return;
    }

    setLoading(true);
    // Simular envio
    setTimeout(() => {
      setLoading(false);
      toast.success(
        "Solicitação enviada com sucesso! Você pode acompanhar o progresso na Central de Solicitações.",
      );
      setFormData({ type: "", title: "", description: "" });
    }, 1500);
  };

  return (
    <div className="container mx-auto py-10 px-4 max-w-3xl">
      <Link
        to="/dashboard"
        className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-accent mb-8 transition-colors"
      >
        <ArrowLeft className="h-4 w-4" />
        Voltar para o Dashboard
      </Link>

      <div className="mb-8">
        <h1 className="font-serif text-3xl font-bold mb-2">Nova Solicitação</h1>
        <p className="text-muted-foreground">
          Preencha os dados abaixo para abrir um novo chamado.
        </p>
      </div>

      <Card className="border-accent/10 shadow-sm">
        <CardHeader className="bg-accent/5 pb-6">
          <CardTitle className="text-sm font-bold uppercase tracking-wider flex items-center gap-2 text-accent">
            <ClipboardList className="h-4 w-4" />
            Formulário de Abertura
          </CardTitle>
        </CardHeader>
        <CardContent className="pt-8">
          <form onSubmit={handleSubmit} className="space-y-6">
            <div className="space-y-2">
              <Label htmlFor="type" className="text-xs font-bold uppercase tracking-tight">
                Tipo de Solicitação
              </Label>
              <Select
                value={formData.type}
                onValueChange={(v) => setFormData({ ...formData, type: v })}
              >
                <SelectTrigger id="type">
                  <SelectValue placeholder="Selecione o tipo..." />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="Membro">Vínculo de Membro</SelectItem>
                  <SelectItem value="Pastoral">Contato Pastoral / Visita</SelectItem>
                  <SelectItem value="Diaconia">Assistência Diaconal</SelectItem>
                  <SelectItem value="PG">Pequeno Grupo</SelectItem>
                  <SelectItem value="Outro">Outras Demandas</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="title" className="text-xs font-bold uppercase tracking-tight">
                Resumo / Assunto
              </Label>
              <Input
                id="title"
                placeholder="Ex: Pedido de visita para familiar"
                value={formData.title}
                onChange={(e) => setFormData({ ...formData, title: e.target.value })}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="description" className="text-xs font-bold uppercase tracking-tight">
                Descrição Detalhada
              </Label>
              <Textarea
                id="description"
                placeholder="Descreva sua necessidade com o máximo de detalhes possível..."
                className="min-h-[150px]"
                value={formData.description}
                onChange={(e) => setFormData({ ...formData, description: e.target.value })}
              />
            </div>

            <div className="bg-muted/30 p-4 rounded-lg flex gap-3 border border-border/50">
              <Info className="h-5 w-5 text-accent shrink-0" />
              <p className="text-xs text-muted-foreground leading-relaxed">
                Sua solicitação será encaminhada para a liderança responsável. Você receberá
                notificações por e-mail e poderá acompanhar o status diretamente no seu portal.
              </p>
            </div>

            <div className="pt-4 flex gap-4">
              <Button
                type="submit"
                className="bg-accent hover:bg-accent/90 font-bold uppercase tracking-widest text-xs h-11 px-8"
                disabled={loading}
              >
                {loading ? (
                  "Enviando..."
                ) : (
                  <>
                    <Send className="h-4 w-4 mr-2" /> Abrir Solicitação
                  </>
                )}
              </Button>
              <Button
                variant="ghost"
                asChild
                className="text-xs font-bold uppercase tracking-widest h-11"
              >
                <Link to="/dashboard">Cancelar</Link>
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
