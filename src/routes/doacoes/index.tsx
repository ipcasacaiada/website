import { createFileRoute } from "@tanstack/react-router";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { Button } from "@/components/ui/button";
import { secretaryMailto, secretaryPhone } from "@/features/public-institutional/contact";

export const Route = createFileRoute("/doacoes/")({ component: DoacoesPage });

function DoacoesPage() {
  return (
    <div className="min-h-screen bg-background">
      <SiteHeader skipToContent />
      <main id="main-content" tabIndex={-1} className="mx-auto max-w-4xl px-4 py-12 md:px-8">
        <h1 className="mb-6 font-serif text-4xl font-bold text-primary">Dízimos e Ofertas</h1>
        <section className="space-y-4 rounded-xl border bg-card p-6 md:p-8">
          <h2 className="font-serif text-2xl font-bold">Como contribuir</h2>
          <p className="max-w-prose text-muted-foreground">
            Para confirmar a chave Pix, os dados bancários ou o destino de uma oferta, entre em
            contato com a Secretaria da igreja.
          </p>
          <div className="flex flex-wrap items-center gap-4">
            <Button asChild variant="outline">
              <a href={secretaryMailto("Dízimos e ofertas")}>Escrever à Secretaria</a>
            </Button>
            <a href={secretaryPhone.href} className="text-primary underline underline-offset-4">
              {secretaryPhone.label}
            </a>
          </div>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
