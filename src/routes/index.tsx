import { getHomePublications } from "@/features/home-content/public-entry";
import { PublicHomeSpaces } from "@/features/home-content/PublicSpaces";
import { socialProfiles } from "@/lib/church-info";
import { getPublicUpcoming } from "@/features/agenda/api";
import { displayTime, weekdays } from "@/features/agenda/published";
import { UpcomingEvents } from "@/features/agenda/PublicAgenda";
import { ChurchMapLink } from "@/components/ChurchMapLink";
import { createFileRoute, Link, useLoaderData } from "@tanstack/react-router";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { IPCCBrand } from "@/components/IPCCBrand";
import { Button } from "@/components/ui/button";
import {
  MapPin,
  Clock,
  Church,
  Users,
  Globe,
  BookOpen,
  FileText,
  Heart,
  MessageCircle,
} from "lucide-react";

export const Route = createFileRoute("/")({
  loader: async () => {
    const [home, upcoming] = await Promise.all([getHomePublications(), getPublicUpcoming()]);
    return { home, upcoming };
  },
  component: HomePage,
});

function HomePage() {
  return (
    <div className="min-h-screen bg-background">
      <SiteHeader skipToContent />
      <HomeContent />
      <SiteFooter />
    </div>
  );
}

function HomeContent() {
  const { schedule } = useLoaderData({ from: "__root__" });
  const { home, upcoming } = Route.useLoaderData();
  return (
    <main id="main-content" tabIndex={-1}>
      {/* Hero Section */}
      <section className="relative overflow-hidden bg-navy text-white [--ring:var(--sand)]">
        <div
          aria-hidden
          className="absolute inset-0 opacity-[0.06]"
          style={{
            backgroundImage:
              "radial-gradient(circle at 20% 20%, var(--sand) 0%, transparent 50%), radial-gradient(circle at 80% 80%, white 0%, transparent 50%)",
          }}
        />
        <div className="relative mx-auto grid max-w-7xl gap-10 px-4 py-16 md:grid-cols-[1.2fr_1fr] md:items-center md:px-8 md:py-24">
          <div>
            <p className="mb-4 font-serif text-xs uppercase tracking-[0.3em] text-sand">
              Igreja Presbiteriana de Casa Caiada
            </p>
            <h1 className="font-serif text-4xl font-bold leading-[1.05] md:text-6xl">
              Proclamando as insondáveis riquezas de Cristo
              <br />
              <span className="text-sand">em Olinda e no mundo.</span>
            </h1>

            <p className="mt-6 max-w-xl text-base leading-relaxed text-white/85 md:text-lg">
              Somos a Igreja Presbiteriana de Casa Caiada, uma comunidade que ama a Deus, serve ao
              próximo e vive a alegria do Evangelho.
            </p>
            <div className="mt-8 flex flex-wrap gap-4">
              <Button asChild size="lg" className="bg-sand text-navy hover:bg-sand/80">
                <Link to="/nossa-igreja">Saiba mais sobre nós</Link>
              </Button>
            </div>
          </div>

          <div className="hidden justify-center md:flex md:justify-end">
            <div className="relative">
              <div className="absolute inset-0 -m-6 rounded-full bg-sand/10 blur-2xl" />
              <IPCCBrand
                layout="seal"
                background="dark"
                decorative
                className="relative w-64 lg:w-72"
              />
            </div>
          </div>
        </div>
      </section>

      <PublicHomeSpaces entry={home} />

      {/* Horários e Endereço */}
      <section className="border-b border-border bg-card">
        <div className="mx-auto grid max-w-7xl md:grid-cols-2">
          <section
            aria-labelledby="home-horarios"
            tabIndex={-1}
            data-agenda-retry-focus
            className="p-8 md:p-12 border-b md:border-b-0 md:border-r border-border"
          >
            <div className="flex items-center gap-2 mb-6 text-accent">
              <Clock className="h-5 w-5" />
              <h2 id="home-horarios" className="font-serif text-2xl font-bold text-foreground">
                Programação Semanal
              </h2>
            </div>
            {schedule === null && (
              <p>
                Não foi possível consultar os horários.{" "}
                <Link to="/" reloadDocument className="underline">
                  Tentar novamente
                </Link>
              </p>
            )}
            {schedule?.length === 0 && <p>Nenhum horário publicado.</p>}
            <ul className="space-y-4">
              {schedule?.map((entry) => (
                <li
                  key={entry.id}
                  className="flex items-end justify-between gap-3 border-b border-border pb-2"
                >
                  <div className="break-words">
                    <p className="font-bold">{entry.title}</p>
                    <p className="text-sm text-muted-foreground">{weekdays[entry.weekday]}</p>
                  </div>
                  <p className="shrink-0 font-serif text-lg text-accent">
                    {displayTime(entry.time)}
                  </p>
                </li>
              ))}
            </ul>
          </section>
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
            <ChurchMapLink className="w-fit font-medium text-primary underline underline-offset-4" />
          </div>
        </div>
      </section>

      {/* Próximos Eventos / Agenda */}
      <section
        aria-labelledby="home-proximos"
        tabIndex={-1}
        data-agenda-retry-focus
        className="bg-background py-20 px-4 md:px-8"
      >
        <div className="mx-auto max-w-7xl">
          <div className="flex flex-col md:flex-row md:items-end justify-between mb-12 gap-4">
            <div>
              <p className="mb-3 font-serif text-xs uppercase tracking-[0.3em] text-accent">
                Agenda
              </p>
              <h2
                id="home-proximos"
                className="font-serif text-3xl font-bold md:text-4xl text-primary"
              >
                Próximos Encontros
              </h2>
            </div>
            <Button
              asChild
              variant="outline"
              className="border-accent text-accent hover:bg-accent hover:text-accent-foreground"
            >
              <Link to="/agenda">Ver agenda completa</Link>
            </Button>
          </div>
          <UpcomingEvents events={upcoming} limit={3} />
        </div>
      </section>

      {/* Seções Institucionais Grid */}
      <section className="bg-secondary/30 py-20 px-4 md:px-8">
        <div className="mx-auto max-w-7xl grid gap-12 md:grid-cols-2 lg:grid-cols-3">
          {/* Liderança */}
          <div className="flex flex-col">
            <Church className="mb-4 h-8 w-8 text-accent" aria-hidden="true" />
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
              <Link to="/edv" className="flex items-center gap-2">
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
              <a href={socialProfiles.youtube} target="_blank" rel="noopener noreferrer">
                YouTube
              </a>
            </Button>
            <Button
              asChild
              size="lg"
              className="bg-gradient-to-tr from-[#f9ce34] via-[#ee2a7b] to-[#6228d7] hover:opacity-90 text-white border-0"
            >
              <a href={socialProfiles.instagram} target="_blank" rel="noopener noreferrer">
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
            className="border-accent text-accent hover:bg-accent hover:text-accent-foreground"
          >
            <Link to="/faq">Ver perguntas frequentes</Link>
          </Button>
        </div>
      </section>
    </main>
  );
}
