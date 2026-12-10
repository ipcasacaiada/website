import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";
import { BulletinDashboardLink } from "@/features/bulletins/pages";

export const Route = createFileRoute("/dashboard/comunicacao")({
  component: ComunicacaoPage,
});

function ComunicacaoPage() {
  return (
    <div className="min-h-screen bg-background">
      <SiteHeader />

      <main className="mx-auto max-w-5xl px-4 py-12 md:px-8 space-y-6">
        <Link
          to="/dashboard"
          className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-accent transition-colors"
        >
          <ArrowLeft className="h-4 w-4" />
          Voltar para o Dashboard
        </Link>

        <div>
          <p className="font-serif text-xs uppercase tracking-[0.3em] text-accent">
            Portal IPCC · Comunicação
          </p>
          <h1 className="mt-2 font-serif text-3xl font-bold text-foreground md:text-4xl">
            Comunicação
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Gestão de publicações institucionais e boletins dominicais.
          </p>
        </div>

        <BulletinDashboardLink />
      </main>

      <SiteFooter />
    </div>
  );
}
