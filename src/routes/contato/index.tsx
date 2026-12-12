import {
  secretaryEmail,
  secretaryPhone,
  secretaryMailto,
} from "@/features/public-institutional/contact";
import { socialProfiles } from "@/lib/church-info";
import { ChurchMapLink } from "@/components/ChurchMapLink";
import { createFileRoute } from "@tanstack/react-router";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { MapPin, Globe, Instagram, Youtube } from "lucide-react";

export const Route = createFileRoute("/contato/")({
  component: ContatoPage,
});

function ContatoPage() {
  return (
    <div className="min-h-screen bg-background">
      <SiteHeader skipToContent />

      <main id="main-content" tabIndex={-1} className="mx-auto max-w-7xl px-4 py-12 md:px-8">
        <h1 className="font-serif text-4xl font-bold mb-12 text-primary">Contato</h1>

        <div className="grid lg:grid-cols-2 gap-16">
          <section>
            <h2 className="font-serif text-2xl font-bold mb-6">Secretaria da igreja</h2>
            <address className="not-italic space-y-2">
              <p>
                <a
                  className="font-medium text-primary underline underline-offset-4"
                  href={secretaryMailto()}
                >
                  {secretaryEmail}
                </a>
              </p>
              <p>
                <a
                  className="font-medium text-primary underline underline-offset-4"
                  href={secretaryPhone.href}
                >
                  {secretaryPhone.label}
                </a>
              </p>
            </address>
            <p className="mt-6 text-muted-foreground">
              Para falar com uma equipe, escolha o assunto do e-mail para a Secretaria.
            </p>
            <ul className="mt-4 space-y-2">
              {["Contato pastoral", "Contato com o Conselho", "Contato com a Junta Diaconal"].map(
                (subject) => (
                  <li key={subject}>
                    <a
                      href={secretaryMailto(subject)}
                      className="font-medium text-primary underline underline-offset-4"
                    >
                      {subject}
                    </a>
                  </li>
                ),
              )}
            </ul>
          </section>

          {/* Informações */}
          <div className="space-y-12">
            <section>
              <h2 className="font-serif text-2xl font-bold mb-6 flex items-center gap-2">
                <MapPin className="h-5 w-5 text-accent" /> Localização
              </h2>
              <p className="text-muted-foreground leading-relaxed mb-6">
                Rua Alcina Coelho de Carvalho, 700, Casa Caiada
                <br />
                Olinda, PE · CEP 53.130-400
              </p>
              <ChurchMapLink className="w-fit font-medium text-primary underline underline-offset-4" />
            </section>

            <section>
              <h2 className="font-serif text-2xl font-bold mb-6 flex items-center gap-2">
                <Globe className="h-5 w-5 text-accent" /> Redes Sociais
              </h2>
              <div className="flex gap-4">
                <a
                  href={socialProfiles.instagram}
                  className="flex items-center gap-2 p-3 rounded-lg border border-border hover:border-accent hover:text-accent transition-all"
                >
                  <Instagram className="h-5 w-5" />
                  <span className="text-sm font-medium">Instagram</span>
                </a>
                <a
                  href={socialProfiles.youtube}
                  className="flex items-center gap-2 p-3 rounded-lg border border-border hover:border-accent hover:text-accent transition-all"
                >
                  <Youtube className="h-5 w-5" />
                  <span className="text-sm font-medium">YouTube</span>
                </a>
              </div>
            </section>
          </div>
        </div>
      </main>

      <SiteFooter />
    </div>
  );
}
