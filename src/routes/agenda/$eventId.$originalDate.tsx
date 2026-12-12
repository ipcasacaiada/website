import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { z } from "zod";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";
import { getPublicOccurrence } from "@/features/agenda/api";
import { AgendaReadError, EventWhen } from "@/features/agenda/PublicAgenda";

export const Route = createFileRoute("/agenda/$eventId/$originalDate")({
  loader: async ({ params }) => {
    if (
      !z.string().uuid().safeParse(params.eventId).success ||
      !/^(19|20|21)\d{2}-\d{2}-\d{2}$/.test(params.originalDate)
    )
      throw notFound();
    const event = await getPublicOccurrence({
      data: { id: params.eventId, originalDate: params.originalDate },
    });
    if (!event) throw notFound();
    return event;
  },
  component: EventDetail,
  notFoundComponent: () => (
    <EventLayout>
      <h1 className="font-serif text-3xl">Evento indisponível</h1>
    </EventLayout>
  ),
  errorComponent: () => (
    <EventLayout>
      <AgendaReadError />
    </EventLayout>
  ),
});

function EventLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <SiteHeader skipToContent />
      <main
        id="main-content"
        tabIndex={-1}
        className="mx-auto max-w-3xl space-y-5 px-4 py-12 md:px-8"
      >
        <Link to="/agenda" className="underline">
          Voltar à agenda
        </Link>
        {children}
      </main>
      <SiteFooter />
    </>
  );
}

function EventDetail() {
  const event = Route.useLoaderData();
  return (
    <EventLayout>
      <article className="space-y-4 break-words">
        <h1 className="font-serif text-4xl font-bold text-primary">{event.title}</h1>
        {event.cancelled === 1 && <p className="font-bold text-destructive">Evento cancelado</p>}
        <p>
          <EventWhen event={event} /> · Horário de Recife
        </p>
        <p>{event.location}</p>
        <p className="whitespace-pre-line">{event.description}</p>
      </article>
    </EventLayout>
  );
}
