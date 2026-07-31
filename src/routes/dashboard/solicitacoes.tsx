import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useState } from "react";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ArrowLeft, Search, PlusCircle } from "lucide-react";

const MOCK_SOLICITACOES = [
  {
    id: "novo-membro",
    type: "Vínculo de Membro",
    title: "Solicitação de Vínculo de Membro",
    solicitante: "João Silva",
    status: "Em Análise",
    data: "24/05/2024",
    responsavel: "Pr. Arthur",
  },
  {
    id: "novo-pg",
    type: "Pequeno Grupo",
    title: "Abertura de novo PG",
    solicitante: "Maria Oliveira",
    status: "Em Andamento",
    data: "20/05/2024",
    responsavel: "Lider PG",
  },
  {
    id: "diaconia-cesta",
    type: "Diaconia",
    title: "Pedido de cesta básica",
    solicitante: "Pedro Santos",
    status: "Aberta",
    data: "22/05/2024",
    responsavel: "-",
  },
  {
    id: "visita-pastoral",
    type: "Contato Pastoral",
    title: "Pedido de Oração e Visita",
    solicitante: "Maria Oliveira",
    status: "Aberta",
    data: "24/05/2024",
    responsavel: "-",
  },
  {
    id: "gabinete",
    type: "Gabinete Pastoral",
    title: "Agendamento de Gabinete",
    solicitante: "Pedro Santos",
    status: "Em Análise",
    data: "23/05/2024",
    responsavel: "Secretária",
  },
];

export const Route = createFileRoute("/dashboard/solicitacoes")({
  component: SolicitacoesList,
});

function SolicitacoesList() {
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [typeFilter, setTypeFilter] = useState("all");

  const filtered = MOCK_SOLICITACOES.filter((req) => {
    const matchesSearch =
      req.solicitante.toLowerCase().includes(search.toLowerCase()) ||
      req.title.toLowerCase().includes(search.toLowerCase());
    const matchesStatus =
      statusFilter === "all" || req.status.toLowerCase().includes(statusFilter.toLowerCase());
    const matchesType =
      typeFilter === "all" || req.type.toLowerCase().includes(typeFilter.toLowerCase());
    return matchesSearch && matchesStatus && matchesType;
  });

  return (
    <div className="container mx-auto py-10 px-4">
      <Link
        to="/dashboard"
        className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-accent mb-8 transition-colors"
      >
        <ArrowLeft className="h-4 w-4" />
        Voltar para o Dashboard
      </Link>

      <div className="flex justify-between items-end mb-8">
        <div>
          <h1 className="font-serif text-3xl font-bold mb-2">Solicitações</h1>
          <p className="text-muted-foreground">Gerencie todos os chamados e pendências.</p>
        </div>
        <Button asChild className="bg-accent hover:bg-accent/90">
          <Link to="/dashboard/solicitacoes/nova">
            <PlusCircle className="mr-2 h-4 w-4" /> Nova Solicitação
          </Link>
        </Button>
      </div>

      <div className="flex flex-wrap gap-4 mb-6">
        <div className="relative flex-1 min-w-[280px]">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Buscar por solicitante ou resumo..."
            className="pl-10"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <Select value={typeFilter} onValueChange={setTypeFilter}>
          <SelectTrigger className="w-[180px]">
            <SelectValue placeholder="Tipo" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Todos os tipos</SelectItem>
            <SelectItem value="Membro">Vínculo de Membro</SelectItem>
            <SelectItem value="Pastoral">Pastoral</SelectItem>
            <SelectItem value="Diaconia">Diaconia</SelectItem>
            <SelectItem value="Grupo">Pequeno Grupo</SelectItem>
          </SelectContent>
        </Select>
        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger className="w-[180px]">
            <SelectValue placeholder="Status" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Todos os status</SelectItem>
            <SelectItem value="Aberta">Aberta</SelectItem>
            <SelectItem value="Análise">Em análise</SelectItem>
            <SelectItem value="Andamento">Em andamento</SelectItem>
            <SelectItem value="Concluída">Concluída</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <div className="bg-card border border-border rounded-xl overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Tipo</TableHead>
              <TableHead>Resumo</TableHead>
              <TableHead>Solicitante</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Data</TableHead>
              <TableHead>Responsável</TableHead>
              <TableHead className="text-right">Ação</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filtered.map((req) => (
              <TableRow key={req.id}>
                <TableCell className="font-medium">
                  <Badge variant="secondary" className="font-normal text-[10px] uppercase">
                    {req.type}
                  </Badge>
                </TableCell>
                <TableCell className="max-w-[300px] truncate">{req.title}</TableCell>
                <TableCell>{req.solicitante}</TableCell>
                <TableCell>
                  <Badge
                    variant={req.status === "Aberta" ? "destructive" : "outline"}
                    className={
                      req.status === "Concluída"
                        ? "bg-green-50 text-green-700 border-green-200"
                        : ""
                    }
                  >
                    {req.status}
                  </Badge>
                </TableCell>
                <TableCell className="text-muted-foreground text-xs">{req.data}</TableCell>
                <TableCell className="text-xs">{req.responsavel}</TableCell>
                <TableCell className="text-right">
                  <Button
                    asChild
                    variant="ghost"
                    size="sm"
                    className="font-bold text-accent hover:text-accent hover:bg-accent/5"
                  >
                    <Link to="/dashboard/solicitacoes/$id" params={{ id: req.id }}>
                      Ver Detalhes
                    </Link>
                  </Button>
                </TableCell>
              </TableRow>
            ))}
            {filtered.length === 0 && (
              <TableRow>
                <TableCell colSpan={7} className="h-32 text-center text-muted-foreground">
                  Nenhuma solicitação encontrada com os filtros atuais.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
