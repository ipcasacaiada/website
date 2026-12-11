import { Link } from "@tanstack/react-router";
import { Card, CardContent } from "@/components/ui/card";
import { dateInRecife, displayDate, timeInRecife, type AgendaEvent } from "./published";

export function AgendaReadError() {
  return (
    <div role="status">
      <p>Não foi possível consultar a agenda.</p>
      <a href="" className="underline">
        Tentar novamente
      </a>
    </div>
  );
}

export function EventWhen({ event }: { event: AgendaEvent }) {
  return (
    <time dateTime={new Date(event.startsAt).toISOString()}>
      {displayDate(dateInRecife(event.startsAt))} · {timeInRecife(event.startsAt)}
    </time>
  );
}

export function EventList({ events, cards = false }: { events: AgendaEvent[]; cards?: boolean }) {
  if (!events.length) return <p className="text-muted-foreground">Nenhum evento neste período.</p>;
  return (
    <ul className={cards ? "grid gap-6 md:grid-cols-3" : "grid gap-4"}>
      {events.map((event) => (
        <li key={event.id + event.originalDate}>
          <Card className="h-full">
            <CardContent className="space-y-1 p-5">
              <p className="text-sm text-muted-foreground">
                <EventWhen event={event} />
              </p>
              <h3 className="break-words font-serif text-lg font-bold text-primary">
                <Link
                  to="/agenda/$eventId/$originalDate"
                  params={{ eventId: event.id, originalDate: event.originalDate }}
                  className="underline underline-offset-4 hover:text-accent"
                >
                  {event.title}
                </Link>
              </h3>
              <p className="break-words text-sm text-muted-foreground">{event.location}</p>
              {event.cancelled === 1 && <p className="font-semibold text-destructive">Cancelado</p>}
            </CardContent>
          </Card>
        </li>
      ))}
    </ul>
  );
}

export function UpcomingEvents({
  events,
  limit,
}: {
  events: AgendaEvent[] | null;
  limit?: number;
}) {
  if (events === null) return <AgendaReadError />;
  return <EventList events={events.slice(0, limit)} cards={limit !== undefined} />;
}
