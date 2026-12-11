import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  LEADERSHIP_GROUPS,
  LEADERSHIP_SOURCE_URL,
  leaderInitials,
  type LeaderProfile,
  type LeadershipGroup,
} from "@/lib/leadership";
import { secretaryMailto } from "@/features/public-institutional/contact";
import { Mail, UserRound } from "lucide-react";

export const Route = createFileRoute("/lideranca/")({
  head: () => ({ meta: [{ title: "Liderança" }] }),
  component: LiderancaPage,
});

function LeaderPortrait({
  leader,
  featured = false,
}: {
  leader: LeaderProfile;
  featured?: boolean;
}) {
  const [imageFailed, setImageFailed] = useState(false);
  const showPhoto = Boolean(leader.photoUrl && !imageFailed);
  const frameClass = featured
    ? "w-full h-72 md:w-72 md:h-auto min-h-64 shrink-0"
    : "w-full h-48 shrink-0";

  if (showPhoto) {
    return (
      <div className={`${frameClass} overflow-hidden bg-muted`}>
        <img
          src={leader.photoUrl}
          alt={leader.photoAlt ?? `Foto de ${leader.name}`}
          loading="lazy"
          className="h-full w-full object-cover"
          onError={() => setImageFailed(true)}
        />
      </div>
    );
  }

  return (
    <div
      role="img"
      aria-label={`Retrato oficial de ${leader.name} ainda não publicado`}
      className={`${frameClass} flex flex-col items-center justify-center gap-3 border-b border-border/60 bg-secondary/40 px-4 text-center md:border-b-0 ${featured ? "md:border-r" : ""}`}
    >
      <div className="flex h-20 w-20 items-center justify-center rounded-full border border-accent/30 bg-background text-primary shadow-xs">
        <span aria-hidden="true" className="font-serif text-2xl font-bold tracking-wide">
          {leaderInitials(leader.name)}
        </span>
      </div>
      <div className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
        <UserRound aria-hidden="true" className="h-3.5 w-3.5 text-accent" />
        <span>Foto oficial em atualização</span>
      </div>
    </div>
  );
}

function LeaderCard({
  leader,
  group,
  featured = false,
}: {
  leader: LeaderProfile;
  group: LeadershipGroup;
  featured?: boolean;
}) {
  if (featured) {
    return (
      <Card className="max-w-4xl overflow-hidden border-border bg-secondary/10">
        <div className="flex flex-col md:flex-row">
          <LeaderPortrait leader={leader} featured />
          <div className="flex flex-1 flex-col justify-center p-6 md:p-8">
            <h3 className="font-serif text-2xl font-bold text-foreground">{leader.name}</h3>
            <p className="mt-1 text-xs font-bold uppercase tracking-widest text-accent">
              {leader.role}
              {leader.since ? ` · ${leader.since}` : ""}
            </p>
            <p className="mt-4 leading-relaxed text-muted-foreground">{leader.bio}</p>
            <Button
              asChild
              variant="outline"
              className="mt-6 w-fit gap-2 border-accent text-accent hover:bg-accent hover:text-accent-foreground"
            >
              <a
                href={secretaryMailto(group.contactLabel)}
                aria-label={`${group.cardContactLabel} — ${leader.name}`}
              >
                <Mail aria-hidden="true" className="h-4 w-4" />
                {group.cardContactLabel}
              </a>
            </Button>
          </div>
        </div>
      </Card>
    );
  }

  return (
    <Card className="flex h-full flex-col overflow-hidden border-border bg-card transition-colors hover:border-accent/40">
      <LeaderPortrait leader={leader} />
      <CardContent className="flex flex-1 flex-col p-5">
        <h3 className="font-serif text-lg font-bold leading-snug text-foreground">{leader.name}</h3>
        <p className="mt-1 text-xs font-bold uppercase tracking-wider text-accent">{leader.role}</p>
        {leader.since && (
          <p className="mt-0.5 text-xs font-medium text-muted-foreground">{leader.since}</p>
        )}
        <p className="mt-3 flex-1 text-sm leading-relaxed text-muted-foreground">{leader.bio}</p>
        <a
          href={secretaryMailto(group.contactLabel)}
          aria-label={`${group.cardContactLabel} — ${leader.name}`}
          className="mt-4 inline-flex w-fit items-center gap-1.5 text-sm font-medium text-primary underline underline-offset-4 hover:text-accent"
        >
          <Mail aria-hidden="true" className="h-3.5 w-3.5" />
          {group.cardContactLabel}
        </a>
      </CardContent>
    </Card>
  );
}

function LiderancaPage() {
  return (
    <div className="min-h-screen bg-background">
      <SiteHeader skipToContent />

      <main id="main-content" tabIndex={-1} className="mx-auto max-w-7xl px-4 py-12 md:px-8">
        <h1 className="mb-6 font-serif text-4xl font-bold text-primary">Liderança</h1>

        <div className="mb-12 max-w-3xl">
          <p className="text-lg leading-relaxed text-muted-foreground">
            A Igreja Presbiteriana de Casa Caiada é governada por um Conselho de presbíteros e
            servida por uma Junta Diaconal, segundo o modelo bíblico de governo presbiteriano.
          </p>
          <p className="mt-3 text-muted-foreground">
            A IPCC procura desenvolver uma liderança plural que atue em equipe e sirva de
            referencial para os demais membros. Os contatos abaixo abrem uma mensagem de e-mail para
            a Secretaria, com a equipe escolhida no assunto.
          </p>
          <div className="mt-5 flex flex-wrap gap-3">
            <Button asChild variant="outline" className="gap-2">
              <Link to="/contato">
                <Mail aria-hidden="true" className="h-4 w-4" /> Contato institucional
              </Link>
            </Button>
          </div>
        </div>

        <nav
          aria-label="Seções da liderança"
          className="mb-14 flex flex-wrap gap-6 border-b border-border pb-6 text-sm font-medium"
        >
          {LEADERSHIP_GROUPS.map(({ id, navLabel }) => (
            <a key={id} href={"#" + id} className="text-muted-foreground hover:text-accent">
              {navLabel}
            </a>
          ))}
        </nav>

        <div className="space-y-20">
          {LEADERSHIP_GROUPS.map((group) => {
            const leadPastor = group.id === "pastor" ? group.leaders[0] : undefined;
            const otherPastors = group.id === "pastor" ? group.leaders.slice(1) : [];

            return (
              <section
                key={group.id}
                id={group.id}
                aria-labelledby={group.id + "-titulo"}
                tabIndex={-1}
                className="scroll-mt-28 space-y-8"
              >
                <div className="flex flex-col justify-between gap-4 border-b border-border/60 pb-4 md:flex-row md:items-end">
                  <div>
                    <h2
                      id={group.id + "-titulo"}
                      className="flex items-center gap-2 font-serif text-2xl font-bold text-primary md:text-3xl"
                    >
                      <span aria-hidden="true" className="h-px w-8 bg-accent" /> {group.title}
                    </h2>
                    <p className="mt-2 max-w-2xl text-sm text-muted-foreground">{group.subtitle}</p>
                  </div>
                  <a
                    href={secretaryMailto(group.contactLabel)}
                    className="inline-flex w-fit items-center gap-2 font-medium text-primary underline underline-offset-4 hover:text-accent"
                  >
                    <Mail aria-hidden="true" className="h-4 w-4" />
                    {group.contactLabel}
                  </a>
                </div>

                {group.id === "pastor" && leadPastor ? (
                  <div className="space-y-8">
                    <LeaderCard leader={leadPastor} group={group} featured />
                    <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                      {otherPastors.map((leader) => (
                        <LeaderCard key={leader.id} leader={leader} group={group} />
                      ))}
                    </div>
                  </div>
                ) : (
                  <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                    {group.leaders.map((leader) => (
                      <LeaderCard key={leader.id} leader={leader} group={group} />
                    ))}
                  </div>
                )}
              </section>
            );
          })}
        </div>
        <p className="mt-12 text-sm">
          <a href={LEADERSHIP_SOURCE_URL} className="underline">
            Consultar a relação institucional da liderança
          </a>
        </p>
      </main>

      <SiteFooter />
    </div>
  );
}
