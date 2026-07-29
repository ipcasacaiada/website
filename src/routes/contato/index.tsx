import { createFileRoute } from "@tanstack/react-router";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { MapPin, Globe, Instagram, Youtube } from "lucide-react";

export const Route = createFileRoute("/contato/")({
  component: ContatoPage,
});

function ContatoPage() {
  return (
    <div className="min-h-screen bg-background">
      <SiteHeader />

      <main className="mx-auto max-w-7xl px-4 py-12 md:px-8">
        <h1 className="font-serif text-4xl font-bold mb-12 text-primary">Contato</h1>

        <div className="grid lg:grid-cols-2 gap-16">
          {/* Formulário */}
          <div>
            <h2 className="font-serif text-2xl font-bold mb-6">Envie uma mensagem</h2>
            <form className="space-y-6">
              <div className="grid md:grid-cols-2 gap-6">
                <div className="space-y-2">
                  <label className="text-sm font-medium">Nome completo</label>
                  <Input placeholder="Seu nome" />
                </div>
                <div className="space-y-2">
                  <label className="text-sm font-medium">E-mail</label>
                  <Input type="email" placeholder="seu@email.com" />
                </div>
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium">Assunto</label>
                <Input placeholder="Como podemos ajudar?" />
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium">Mensagem</label>
                <Textarea placeholder="Escreva sua mensagem aqui..." className="min-h-[150px]" />
              </div>
              <Button className="w-full md:w-auto bg-accent text-accent-foreground hover:bg-accent/90 px-12">
                Enviar Mensagem
              </Button>
            </form>
          </div>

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
              <div className="h-64 w-full rounded-lg bg-muted overflow-hidden border border-border">
                <iframe
                  src="https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d3657.4087522543596!2d-46.634628!3d-23.554378!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x0%3A0x0!2zMjPCsDMzJzE1LjgiUyA0NsKwMzgnMDQuNyJX!5e0!3m2!1spt-BR!2sbr!4v1650000000000!5m2!1spt-BR!2sbr"
                  className="w-full h-full border-0 grayscale opacity-70"
                  loading="lazy"
                  title="Localização IP Casa Caiada"
                />
              </div>
            </section>

            <section>
              <h2 className="font-serif text-2xl font-bold mb-6 flex items-center gap-2">
                <Globe className="h-5 w-5 text-accent" /> Redes Sociais
              </h2>
              <div className="flex gap-4">
                <a
                  href="#"
                  className="flex items-center gap-2 p-3 rounded-lg border border-border hover:border-accent hover:text-accent transition-all"
                >
                  <Instagram className="h-5 w-5" />
                  <span className="text-sm font-medium">Instagram</span>
                </a>
                <a
                  href="#"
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
