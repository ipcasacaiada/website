// @ts-nocheck
import { createFileRoute, Link } from "@tanstack/react-router";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { IPCCCrest } from "@/components/IPCCCrest";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  MapPin,
  Clock,
  Calendar,
  Users,
  Globe,
  BookOpen,
  FileText,
  Heart,
  MessageCircle,
} from "lucide-react";

export const Route = createFileRoute("/")({
  component: HomePage,
});

function HomePage() {
  return (
    <div className="min-h-screen bg-background">
      <SiteHeader />

      {/* Hero Section */}
      <section className="relative overflow-hidden bg-primary text-primary-foreground">
        <div
          aria-hidden
          className="absolute inset-0 opacity-[0.06]"
          style={{
            backgroundImage:
              "radial-gradient(circle at 20% 20%, var(--sand) 0%, transparent 50%), radial-gradient(circle at 80% 80%, var(--bronze) 0%, transparent 50%)",
          }}
        />
        <div className="relative mx-auto grid max-w-7xl gap-10 px-4 py-16 md:grid-cols-[1.2fr_1fr] md:items-center md:px-8 md:py-24">
          <div>
            <p className="mb-4 font-serif text-xs uppercase tracking-[0.3em] text-accent">
              Igreja Presbiteriana de Casa Caiada
            </p>
            <h1 className="font-serif text-4xl font-bold leading-[1.05] md:text-6xl">
              Proclamando as insondáveis riquezas de Cristo
              <br />
              <span className="text-accent">em Olinda e no mundo.</span>
            </h1>

            <p className="mt-6 max-w-xl text-base leading-relaxed text-primary-foreground/80 md:text-lg">
              Somos a Igreja Presbiteriana de Casa Caiada, uma comunidade que ama a Deus, serve ao
              próximo e vive a alegria do Evangelho.
            </p>
            <div className="mt-8 flex flex-wrap gap-4">
              <Button
                asChild
                size="lg"
                className="bg-accent text-accent-foreground hover:bg-accent/90"
              >
                <Link to="/nossa-igreja">Saiba mais sobre nós</Link>
              </Button>
            </div>
          </div>

          <div className="hidden justify-center md:flex md:justify-end">
            <div className="relative">
              <div className="absolute inset-0 -m-6 rounded-full bg-accent/10 blur-2xl" />
              <IPCCCrest className="relative h-72 w-72 md:h-80 md:w-80" variant="sand" />
            </div>
          </div>
        </div>
      </section>

      {/* Horários e Endereço */}
      <section className="border-b border-border bg-card">
        <div className="mx-auto grid max-w-7xl md:grid-cols-2">
          <div className="p-8 md:p-12 border-b md:border-b-0 md:border-r border-border">
            <div className="flex items-center gap-2 mb-6 text-accent">
              <Clock className="h-5 w-5" />
              <h2 className="font-serif text-2xl font-bold text-foreground">Programação Semanal</h2>
            </div>
            <div className="space-y-4">
              <div className="flex justify-between items-end border-b border-border pb-2">
                <div>
                  <p className="font-bold">Culto Matutino</p>
                  <p className="text-sm text-muted-foreground">Domingo</p>
                </div>
                <p className="font-serif text-lg text-accent">09h00</p>
              </div>
              <div className="flex justify-between items-end border-b border-border pb-2">
                <div>
                  <p className="font-bold">Escola Dominical</p>
                  <p className="text-sm text-muted-foreground">Domingo</p>
                </div>
                <p className="font-serif text-lg text-accent">10h30</p>
              </div>
              <div className="flex justify-between items-end border-b border-border pb-2">
                <div>
                  <p className="font-bold">Culto Vespertino</p>
                  <p className="text-sm text-muted-foreground">Domingo</p>
                </div>
                <p className="font-serif text-lg text-accent">18h00</p>
              </div>
            </div>
          </div>
          <div className="p-8 md:p-12 flex flex-col justify-between">
            <div className="mb-6">
              <div className="flex items-center gap-2 mb-4 text-accent">
                <MapPin className="h-5 w-5" />
                <h2 className="font-serif text-2xl font-bold text-foreground">Localização</h2>
              </div>
              <p className="text-muted-foreground leading-relaxed">
                Rua Alcina Coelho de Carvalho, 700, Casa Caiada – Olinda – PE
                <br />
                CEP: 53.130-400
              </p>
            </div>
            <div className="h-48 w-full rounded-lg bg-muted overflow-hidden">
              {/* Espaço para mapa embutido */}
              <iframe
                src="https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d3951.123456789012!2d-34.845123!3d-7.989123!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x7ab19a0a0a0a0a0b%3A0x0!2sR.+Alcina+Coelho+de+Carvalho%2C+700+-+Casa+Caiada%2C+Olinda+-+PE%2C+53130-400!5e0!3m2!1spt-BR!2sbr!4v1650000000000!5m2!1spt-BR!2sbr"
                className="w-full h-full border-0 grayscale opacity-70 hover:grayscale-0 transition-all"
                loading="lazy"
                title="Localização IP Casa Caiada"
              />
            </div>
          </div>
        </div>
      </section>

      {/* Próximos Eventos / Agenda */}
      <section className="bg-background py-20 px-4 md:px-8">
        <div className="mx-auto max-w-7xl">
          <div className="flex flex-col md:flex-row md:items-end justify-between mb-12 gap-4">
            <div>
              <p className="mb-3 font-serif text-xs uppercase tracking-[0.3em] text-accent">
                Agenda
              </p>
              <h2 className="font-serif text-3xl font-bold md:text-4xl text-primary">
                Próximos Encontros
              </h2>
            </div>
            <Button
              asChild
              variant="outline"
              className="border-accent text-accent hover:bg-accent hover:text-white"
            >
              <Link to="/agenda">Ver agenda completa</Link>
            </Button>
          </div>
          <div className="grid gap-6 md:grid-cols-3">
            {[1, 2, 3].map((i) => (
              <Card
                key={i}
                className="overflow-hidden border-border hover:border-accent/40 transition-colors"
              >
                <div className="h-40 bg-muted" />
                <CardHeader className="pb-2">
                  <div className="flex items-center gap-2 text-xs text-accent font-bold uppercase tracking-wider mb-2">
                    <Calendar className="h-3 w-3" />
                    <span>24 Mai · 19h30</span>
                  </div>
                  <CardTitle className="font-serif text-xl">Nome do Evento Exemplo</CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-sm text-muted-foreground line-clamp-2">
                    Uma breve descrição do que acontecerá neste evento especial da nossa comunidade.
                  </p>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* Seções Institucionais Grid */}
      <section className="bg-secondary/30 py-20 px-4 md:px-8">
        <div className="mx-auto max-w-7xl grid gap-12 md:grid-cols-2 lg:grid-cols-3">
          {/* Liderança */}
          <div className="flex flex-col">
            <IPCCCrest className="h-8 w-8 text-accent mb-4" variant="bronze" />
            <h3 className="font-serif text-2xl font-bold mb-3">Liderança</h3>
            <p className="text-muted-foreground leading-relaxed mb-6 flex-grow">
              Conheça o Conselho e a Junta Diaconal que zelam pelo rebanho e pela administração da
              IP Casa Caiada.
            </p>
            <Button asChild variant="link" className="p-0 h-auto text-accent w-fit group">
              <Link to="/lideranca" className="flex items-center gap-2">
                Ver liderança{" "}
                <span className="transition-transform group-hover:translate-x-1">→</span>
              </Link>
            </Button>
          </div>

          {/* Ministérios */}
          <div className="flex flex-col">
            <Heart className="h-8 w-8 text-accent mb-4" />
            <h3 className="font-serif text-2xl font-bold mb-3">Ministérios</h3>
            <p className="text-muted-foreground leading-relaxed mb-6 flex-grow">
              Servimos a Deus e ao próximo através de diversas áreas: música, ensino, ação social,
              recepção e cuidado.
            </p>
            <Button asChild variant="link" className="p-0 h-auto text-accent w-fit group">
              <Link to="/ministerios" className="flex items-center gap-2">
                Veja como servir{" "}
                <span className="transition-transform group-hover:translate-x-1">→</span>
              </Link>
            </Button>
          </div>

          {/* Pequenos Grupos */}
          <div className="flex flex-col">
            <Users className="h-8 w-8 text-accent mb-4" />
            <h3 className="font-serif text-2xl font-bold mb-3">Pequenos Grupos</h3>
            <p className="text-muted-foreground leading-relaxed mb-6 flex-grow">
              Nossos Pequenos Grupos são o coração da nossa vida em comunidade, onde estudamos a
              Palavra e cuidamos uns dos outros nos lares.
            </p>
            <Button asChild variant="link" className="p-0 h-auto text-accent w-fit group">
              <Link to="/pequenos-grupos" className="flex items-center gap-2">
                Encontre um grupo{" "}
                <span className="transition-transform group-hover:translate-x-1">→</span>
              </Link>
            </Button>
          </div>

          {/* Missões */}
          <div className="flex flex-col">
            <Globe className="h-8 w-8 text-accent mb-4" />
            <h3 className="font-serif text-2xl font-bold mb-3">Missões</h3>
            <p className="text-muted-foreground leading-relaxed mb-6 flex-grow">
              Cremos que a igreja é um agente missionário. Apoiamos projetos locais e globais para a
              expansão do Reino de Deus.
            </p>
            <Button asChild variant="link" className="p-0 h-auto text-accent w-fit group">
              <Link to="/missoes" className="flex items-center gap-2">
                Conheça nossos projetos{" "}
                <span className="transition-transform group-hover:translate-x-1">→</span>
              </Link>
            </Button>
          </div>

          {/* EDV */}
          <div className="flex flex-col">
            <BookOpen className="h-8 w-8 text-accent mb-4" />
            <h3 className="font-serif text-2xl font-bold mb-3">Escola Dominical</h3>
            <p className="text-muted-foreground leading-relaxed mb-6 flex-grow">
              Nossa Escola Dominical oferece classes para todas as idades, focadas no aprendizado
              bíblico e no crescimento espiritual.
            </p>

            <Button asChild variant="link" className="p-0 h-auto text-accent w-fit group">
              <Link to="/agenda" className="flex items-center gap-2">
                Saiba mais <span className="transition-transform group-hover:translate-x-1">→</span>
              </Link>
            </Button>
          </div>

          {/* Devocionais */}
          <div className="flex flex-col">
            <FileText className="h-8 w-8 text-accent mb-4" aria-hidden="true" />
            <h3 className="font-serif text-2xl font-bold mb-3">Devocionais</h3>
            <p className="text-muted-foreground leading-relaxed mb-6 flex-grow">
              Leia devocionais semanais e estudos pastorais preparados para edificação e caminhada
              cristã.
            </p>
            <Button asChild variant="link" className="p-0 h-auto text-accent w-fit group">
              <Link to="/devocionais" className="flex items-center gap-2">
                Ler devocionais{" "}
                <span className="transition-transform group-hover:translate-x-1">→</span>
              </Link>
            </Button>
          </div>

          {/* Congregações */}
          <div className="flex flex-col">
            <MapPin className="h-8 w-8 text-accent mb-4" />
            <h3 className="font-serif text-2xl font-bold mb-3">Congregações</h3>
            <p className="text-muted-foreground leading-relaxed mb-6 flex-grow">
              Fazemos parte da Igreja Presbiteriana do Brasil (IPB), compartilhando a fé bíblica em
              nossa região.
            </p>

            <Button asChild variant="link" className="p-0 h-auto text-accent w-fit group">
              <Link to="/congregacoes" className="flex items-center gap-2">
                Ver locais <span className="transition-transform group-hover:translate-x-1">→</span>
              </Link>
            </Button>
          </div>
        </div>
      </section>

      {/* Redes Sociais Section */}
      <section className="bg-primary text-primary-foreground py-16 px-4 md:px-8">
        <div className="mx-auto max-w-5xl text-center">
          <h2 className="font-serif text-3xl font-bold mb-6">
            Acompanhe a IP Casa Caiada nas redes
          </h2>
          <p className="text-primary-foreground/70 mb-10 max-w-xl mx-auto">
            Assista nossos cultos ao vivo pelo YouTube e acompanhe o dia a dia da igreja pelo
            Instagram.
          </p>
          <div className="flex justify-center gap-6">
            <Button asChild size="lg" className="bg-red-600 hover:bg-red-700 text-white border-0">
              <a href="#" target="_blank">
                YouTube
              </a>
            </Button>
            <Button
              asChild
              size="lg"
              className="bg-gradient-to-tr from-[#f9ce34] via-[#ee2a7b] to-[#6228d7] hover:opacity-90 text-white border-0"
            >
              <a href="#" target="_blank">
                Instagram
              </a>
            </Button>
          </div>
        </div>
      </section>

      {/* Dízimos e Ofertas */}
      <section className="bg-card py-20 px-4 md:px-8 border-y border-border">
        <div className="mx-auto max-w-3xl text-center">
          <Heart className="h-10 w-10 text-accent mx-auto mb-6" />
          <h2 className="font-serif text-3xl font-bold mb-4 text-primary">Dízimos e Ofertas</h2>
          <p className="text-muted-foreground leading-relaxed mb-8">
            “Cada um dê conforme determinou em seu coração, não com pesar ou por obrigação, pois
            Deus ama quem dá com alegria.”
          </p>
          <Button asChild size="lg" className="bg-accent text-accent-foreground hover:bg-accent/90">
            <Link to="/doacoes">Como contribuir</Link>
          </Button>
        </div>
      </section>

      {/* FAQ CTA */}
      <section className="bg-background py-16 px-4 md:px-8 text-center">
        <div className="mx-auto max-w-xl">
          <MessageCircle className="h-10 w-10 text-accent mx-auto mb-4" />
          <h3 className="font-serif text-2xl font-bold mb-3">Dúvidas Frequentes</h3>
          <p className="text-muted-foreground mb-6">
            Tem alguma pergunta sobre o funcionamento da igreja ou sobre como nos visitar?
          </p>
          <Button
            asChild
            variant="outline"
            className="border-accent text-accent hover:bg-accent hover:text-white"
          >
            <Link to="/faq">Ver perguntas frequentes</Link>
          </Button>
        </div>
      </section>

      <SiteFooter />
    </div>
  );
}
