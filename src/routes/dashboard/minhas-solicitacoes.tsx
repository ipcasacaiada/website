import { createFileRoute, Link } from "@tanstack/react-router";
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
import { ArrowLeft, FileText, ChevronRight } from "lucide-react";

const MOCK_MY_REQUESTS = [
  {
    id: "1",
    type: "Vínculo de Membro",
    status: "Em Análise",
    data: "24/05/2024",
    responsavel: "Pr. Arthur",
  },
  { id: "2", type: "Pedido de Oração", status: "Recebido", data: "20/05/2024", responsavel: "-" },
];

export const Route = createFileRoute("/dashboard/minhas-solicitacoes")({
  component: MinhasSolicitacoes,
});

function MinhasSolicitacoes() {
  return (
    <div className="container mx-auto py-10 px-4">
      <Link
        to="/dashboard"
        className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-accent mb-8 transition-colors"
      >
        <ArrowLeft className="h-4 w-4" />
        Voltar para o Dashboard
      </Link>

      <div className="mb-8">
        <h1 className="font-serif text-3xl font-bold mb-2">Minhas Solicitações</h1>
        <p className="text-muted-foreground">Acompanhe o andamento dos seus pedidos.</p>
      </div>

      <div className="bg-card border border-border rounded-xl overflow-hidden shadow-sm">
        <Table>
          <TableHeader>
            <TableRow className="bg-muted/50">
              <TableHead className="w-[40%]">Tipo</TableHead>
              <TableHead>Data</TableHead>
              <TableHead>Responsável</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Ação</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {MOCK_MY_REQUESTS.map((req) => (
              <TableRow key={req.id}>
                <TableCell>
                  <div className="flex items-center gap-3">
                    <div className="bg-accent/5 p-2 rounded-lg">
                      <FileText className="h-4 w-4 text-accent" />
                    </div>
                    <span className="font-bold text-sm">{req.type}</span>
                  </div>
                </TableCell>
                <TableCell className="text-sm">{req.data}</TableCell>
                <TableCell className="text-sm">{req.responsavel}</TableCell>
                <TableCell>
                  <Badge
                    variant="outline"
                    className="text-[10px] uppercase font-bold tracking-wider"
                  >
                    {req.status}
                  </Badge>
                </TableCell>
                <TableCell className="text-right">
                  <Button
                    asChild
                    variant="ghost"
                    size="sm"
                    className="hover:bg-accent/5 hover:text-accent"
                  >
                    <Link to="/dashboard/minhas-solicitacoes/$id" params={{ id: req.id }}>
                      Ver <ChevronRight className="ml-1 h-3 w-3" />
                    </Link>
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
