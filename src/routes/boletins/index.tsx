import { createFileRoute } from "@tanstack/react-router";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";

export const Route = createFileRoute("/boletins/")({ component: BoletinsPage });

function BoletinsPage() {
  return (
    <div className="min-h-screen bg-background">
      <SiteHeader skipToContent />
      <main id="main-content" tabIndex={-1} className="mx-auto max-w-7xl px-4 py-12 md:px-8">
        <h1 className="mb-6 font-serif text-4xl font-bold text-primary">Boletins dominicais</h1>
        <p>Os boletins em PDF ainda não estão disponíveis neste portal.</p>
      </main>
      <SiteFooter />
    </div>
  );
}
