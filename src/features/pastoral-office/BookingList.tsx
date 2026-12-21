import { CheckCircle2, ClipboardList, Clock, Lock } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { BookingDeadline, useDeadlinePassed } from "./BookingDeadline";
import type { BookingToChange } from "./ChangeBookingDialog";
import { formatRecifeSlotSummary } from "./recife";
import {
  authorshipLabel,
  BOOKING_STATUS_LABELS,
  MODALITY_LABELS,
  type PastoralOfficeBookingItem,
} from "./types";

interface BookingListProps {
  bookings: PastoralOfficeBookingItem[];
  isLoading: boolean;
  isError: boolean;
  error: unknown;
  emptyText: string;
  viewerScope: "mine" | "secretary" | "pastor";
  isMutating: boolean;
  onChange: (booking: BookingToChange) => void;
  onComplete?: (bookingId: string) => Promise<void>;
  onOpenNotes?: (booking: PastoralOfficeBookingItem) => void;
}

export function BookingList({
  bookings,
  isLoading,
  isError,
  error,
  emptyText,
  viewerScope,
  isMutating,
  onChange,
  onComplete,
  onOpenNotes,
}: BookingListProps) {
  const byId = new Map(bookings.map((booking) => [booking.id, booking]));
  if (isLoading) {
    return (
      <p role="status" className="text-sm text-muted-foreground">
        Carregando agendamentos...
      </p>
    );
  }
  if (isError) {
    return (
      <p role="alert" className="text-sm text-destructive">
        {error instanceof Error ? error.message : "Não foi possível carregar os agendamentos."}
      </p>
    );
  }
  if (bookings.length === 0) {
    return (
      <Card>
        <CardContent className="py-8 text-center text-sm text-muted-foreground">
          {emptyText}
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      {bookings.map((booking) => {
        const next = booking.next_booking_id ? byId.get(booking.next_booking_id) : undefined;
        const previous = booking.previous_booking_id
          ? byId.get(booking.previous_booking_id)
          : undefined;
        const moved = booking.status === "cancelled" && Boolean(booking.next_booking_id);
        return (
          <Card key={booking.id} className="border-border/70">
            <CardContent className="space-y-3 pt-5">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="space-y-1">
                  <p className="font-serif text-lg font-semibold text-foreground">
                    {viewerScope === "mine" ? booking.pastor_name : booking.attendee_name}
                  </p>
                  <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
                    <Clock aria-hidden="true" className="h-4 w-4 text-accent" />
                    <span>
                      {formatRecifeSlotSummary(
                        booking.recife_date,
                        booking.recife_start_time,
                        booking.recife_end_time,
                      )}
                    </span>
                  </p>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  <Badge variant="outline">
                    {moved ? "Remarcado" : BOOKING_STATUS_LABELS[booking.status]}
                  </Badge>
                  <Badge variant="secondary">{MODALITY_LABELS[booking.modality]}</Badge>
                  {booking.attendee_kind === "external" && (
                    <Badge variant="outline">Pessoa externa (sem conta)</Badge>
                  )}
                </div>
              </div>

              <div className="grid gap-1 text-xs text-muted-foreground sm:grid-cols-2">
                {viewerScope !== "mine" && (
                  <p>
                    <strong>Atendente:</strong> {booking.pastor_name}
                  </p>
                )}
                <p>
                  <strong>Autoria:</strong> {authorshipLabel(booking, viewerScope === "mine")}
                </p>
                {booking.location_hint && (
                  <p>
                    <strong>Local:</strong> {booking.location_hint}
                  </p>
                )}
                {booking.attendee_contact && (
                  <p>
                    <strong>Contato:</strong> {booking.attendee_contact}
                  </p>
                )}
              </div>

              {previous && (
                <p className="text-sm">
                  <strong>Horário anterior:</strong>{" "}
                  {formatRecifeSlotSummary(
                    previous.recife_date,
                    previous.recife_start_time,
                    previous.recife_end_time,
                  )}
                </p>
              )}
              {next && (
                <p className="text-sm">
                  <strong>Novo horário:</strong>{" "}
                  {formatRecifeSlotSummary(
                    next.recife_date,
                    next.recife_start_time,
                    next.recife_end_time,
                  )}
                </p>
              )}
              {moved &&
                viewerScope === "pastor" &&
                booking.can_access_notes &&
                !!booking.notes_count && (
                  <p className="text-sm text-muted-foreground">
                    As anotações anteriores continuam neste agendamento.
                  </p>
                )}
              {booking.reason_summary && (
                <p className="rounded-md bg-muted/40 px-3 py-2 text-sm text-foreground">
                  <ClipboardList
                    aria-hidden="true"
                    className="mr-1.5 inline-block h-4 w-4 text-accent"
                  />
                  {booking.reason_summary}
                </p>
              )}

              {booking.status === "cancelled" && booking.cancellation_reason && (
                <p className="text-xs text-muted-foreground">
                  <strong>{moved ? "Motivo da remarcação:" : "Motivo do cancelamento:"}</strong>{" "}
                  {booking.cancellation_reason}
                </p>
              )}

              <div className="flex flex-wrap gap-2 pt-1">
                {viewerScope === "pastor" && booking.can_access_notes && onOpenNotes && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => onOpenNotes(booking)}
                  >
                    <Lock aria-hidden="true" className="mr-1.5 h-4 w-4 text-accent" />
                    Anotações confidenciais
                    {typeof booking.notes_count === "number" && booking.notes_count > 0
                      ? ` (${booking.notes_count})`
                      : ""}
                  </Button>
                )}

                {viewerScope === "pastor" && booking.can_complete && onComplete && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={isMutating}
                    onClick={() => void onComplete(booking.id)}
                  >
                    <CheckCircle2 aria-hidden="true" className="mr-1.5 h-4 w-4 text-emerald-600" />
                    Concluir atendimento
                  </Button>
                )}
              </div>
              {booking.status === "confirmed" && (
                <BookingActions
                  booking={booking}
                  viewerScope={viewerScope}
                  disabled={isMutating}
                  onChange={onChange}
                />
              )}
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}

function BookingActions({
  booking,
  viewerScope,
  disabled,
  onChange,
}: Pick<BookingListProps, "viewerScope" | "onChange"> & {
  booking: PastoralOfficeBookingItem;
  disabled: boolean;
}) {
  const until = viewerScope === "mine" ? booking.self_change_until : null;
  const passed = useDeadlinePassed(until);
  const open = (mode: "cancel" | "reschedule") =>
    onChange({
      id: booking.id,
      slot: booking,
      attendeeName: booking.attendee_name,
      mode,
    });
  return (
    <div className="space-y-2">
      {until && (
        <BookingDeadline
          until={until}
          expired={passed || (!booking.can_cancel && !booking.can_reschedule)}
        />
      )}
      {!passed && (
        <div className="flex flex-wrap gap-2">
          {booking.can_reschedule && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={disabled}
              onClick={() => open("reschedule")}
            >
              Remarcar agendamento
            </Button>
          )}
          {booking.can_cancel && (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className="text-destructive hover:text-destructive"
              disabled={disabled}
              onClick={() => open("cancel")}
            >
              Cancelar agendamento
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
