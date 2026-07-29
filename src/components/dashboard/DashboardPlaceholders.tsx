import { Button } from "@/components/ui/button";
import { Link } from "@tanstack/react-router";
import { ArrowLeft, Construction } from "lucide-react";

export function DashboardPlaceholder({
  title,
  description,
}: {
  title: string;
  description: string;
}) {
  return (
    <div className="container mx-auto py-10 px-4">
      <Link
        to="/dashboard"
        className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-accent mb-8 transition-colors"
      >
        <ArrowLeft className="h-4 w-4" />
        Voltar para o Dashboard
      </Link>

      <div className="flex flex-col items-center justify-center text-center p-12 bg-card border border-dashed border-border rounded-xl">
        <div className="bg-accent/10 p-4 rounded-full mb-6">
          <Construction className="h-12 w-12 text-accent" />
        </div>
        <h1 className="font-serif text-3xl font-bold mb-4">{title}</h1>
        <p className="text-muted-foreground max-w-md mb-8">{description}</p>
        <div className="flex gap-4">
          <Button asChild variant="outline">
            <Link to="/dashboard">Painel Principal</Link>
          </Button>
          <Button className="bg-accent hover:bg-accent/90">Nova Ação</Button>
        </div>
      </div>
    </div>
  );
}
