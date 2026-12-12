import { createFileRoute, useLoaderData } from "@tanstack/react-router";
import { ptBR } from "date-fns/locale";
import { Clock, Calendar as CalendarIcon } from "lucide-react";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { Calendar } from "@/components/ui/calendar";
import { getPublicMonth, getPublicUpcoming, monthPattern } from "@/features/agenda/api";
import { AgendaReadError, EventList, UpcomingEvents } from "@/features/agenda/PublicAgenda";
import {
  calendarDate,
  calendarKey,
  dateInRecife,
  displayDate,
  displayTime,
  weekdays,
} from "@/features/agenda/published";

export const Route = createFileRoute("/agenda/")({
  validateSearch: (search: Record<string, unknown>): { mes?: string; dia?: string } => {
    const mes =
      typeof search.mes === "string" && monthPattern.test(search.mes) ? search.mes : undefined;
    const dia =
      typeof search.dia === "string" &&
      mes &&
      search.dia.startsWith(mes + "-") &&
      /^\d{4}-\d{2}-\d{2}$/.test(search.dia) &&
      calendarKey(calendarDate(search.dia)) === search.dia
        ? search.dia
        : undefined;
    return { ...(mes && { mes }), ...(dia && { dia }) };
  },
  loaderDeps: ({ search }) => ({ month: search.mes }),
  loader: async ({ deps }) => {
    const today = dateInRecife(Date.now());
    const month = deps.month ?? today.slice(0, 7);
    const [events, upcoming] = await Promise.all([
      getPublicMonth({ data: month }),
      getPublicUpcoming(),
    ]);
    return { today, month, events, upcoming };
  },
  component: AgendaPage,
});

function AgendaPage() {
  const { today: todayKey, month: monthKey, events, upcoming } = Route.useLoaderData();
  const { schedule } = useLoaderData({ from: "__root__" });
  const { dia } = Route.useSearch();
  const navigate = Route.useNavigate();
  const today = calendarDate(todayKey);
  const month = calendarDate(monthKey + "-01");
  const day = dia ? calendarDate(dia) : undefined;
  const datesWithEvents = [...new Set(events?.map((event) => dateInRecife(event.startsAt)))].map(
    calendarDate,
  );
  const listed = events?.filter((event) => !dia || dateInRecife(event.startsAt) === dia);

  return (
    <div className="min-h-screen bg-background">
      <SiteHeader skipToContent />
      <main id="main-content" tabIndex={-1} className="mx-auto max-w-7xl px-4 py-12 md:px-8">
        <div className="mb-10 flex flex-wrap items-center justify-between gap-4">
          <h1 className="font-serif text-4xl font-bold text-primary">Agenda</h1>
        </div>
        <div className="grid gap-12 lg:grid-cols-3">
          <section
            aria-labelledby="horarios"
            tabIndex={-1}
            data-agenda-retry-focus
            className="space-y-4"
          >
            <div className="flex flex-wrap items-center gap-2">
              <Clock className="h-5 w-5 text-accent" aria-hidden="true" />
              <h2 id="horarios" className="font-serif text-2xl font-bold">
                Horários regulares
              </h2>
            </div>
            {schedule === null && <AgendaReadError />}
            {schedule?.length === 0 && <p>Nenhum horário publicado.</p>}
            <ul className="space-y-4">
              {schedule?.map((entry) => (
                <li
                  key={entry.id}
                  className="flex items-center justify-between gap-4 rounded-lg border bg-card p-4"
                >
                  <div className="break-words">
                    <p className="font-bold">{entry.title}</p>
                    <p className="text-sm text-muted-foreground">{weekdays[entry.weekday]}</p>
                  </div>
                  <span className="shrink-0 font-serif font-bold text-accent">
                    {displayTime(entry.time)}
                  </span>
                </li>
              ))}
            </ul>
            <div className="rounded-lg border bg-secondary/30 p-5">
              <h3 className="mb-2 font-serif text-lg font-bold">Visite-nos</h3>
              <p className="text-sm text-muted-foreground">
                Nossas reuniões são abertas a todos. Ficaremos honrados com sua presença em qualquer
                uma de nossas programações.
              </p>
            </div>
          </section>
          <div className="space-y-10 lg:col-span-2">
            <section aria-labelledby="calendario" tabIndex={-1} data-agenda-retry-focus>
              <div className="mb-4 flex items-center gap-2">
                <CalendarIcon className="h-5 w-5 text-accent" aria-hidden="true" />
                <h2 id="calendario" className="font-serif text-2xl font-bold">
                  Calendário mensal
                </h2>
              </div>
              <Calendar
                locale={ptBR}
                today={today}
                month={month}
                startMonth={new Date(1900, 0)}
                endMonth={new Date(2199, 11)}
                onMonthChange={(value) => {
                  void navigate({
                    search: { mes: calendarKey(value).slice(0, 7) },
                    resetScroll: false,
                  });
                }}
                showOutsideDays={false}
                mode="single"
                selected={day}
                onSelect={(date) =>
                  void navigate({
                    search: { mes: monthKey, dia: date && calendarKey(date) },
                    resetScroll: false,
                  })
                }
                modifiers={{ hasEvents: datesWithEvents }}
                modifiersClassNames={{ hasEvents: "font-bold underline underline-offset-4" }}
                labels={{
                  labelPrevious: () => "Mês anterior",
                  labelNext: () => "Próximo mês",
                  labelDayButton: (date, modifiers) =>
                    displayDate(calendarKey(date)) +
                    (modifiers.hasEvents ? ", com eventos" : "") +
                    (modifiers.today ? ", hoje" : ""),
                }}
              />
              <p className="mb-4 text-sm text-muted-foreground">
                Os dias sublinhados têm eventos. Horário de Recife.
              </p>
              <div className="mb-4 flex flex-wrap items-center gap-3">
                <h3 className="font-serif text-lg font-bold">
                  {day ? displayDate(calendarKey(day)) : "Eventos do mês"}
                </h3>
                {day && (
                  <button
                    type="button"
                    className="underline"
                    onClick={() => void navigate({ search: { mes: monthKey }, resetScroll: false })}
                  >
                    Ver mês inteiro
                  </button>
                )}
              </div>
              {listed ? <EventList events={listed} /> : <AgendaReadError />}
            </section>
            <section aria-labelledby="proximos" tabIndex={-1} data-agenda-retry-focus>
              <h2 id="proximos" className="mb-2 font-serif text-2xl font-bold">
                Próximos eventos
              </h2>
              <p className="mb-4 text-sm text-muted-foreground">
                Programação dos próximos 90 dias.
              </p>
              <UpcomingEvents events={upcoming} />
            </section>
          </div>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
