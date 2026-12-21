import { useId, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { BookingChange } from "./api";
import { BookingDeadline, useDeadlinePassed } from "./BookingDeadline";
import { useOpenSlots } from "./hooks";
import { formatRecifeSlotSummary } from "./recife";
import { MODALITY_LABELS, type PastoralOfficeBookingItem } from "./types";

export type ChangeMode = "cancel" | "reschedule" | "block";
export interface BookingToChange {
  id: string;
  slot: Pick<
    PastoralOfficeBookingItem,
    "slot_id" | "pastor_id" | "recife_date" | "recife_start_time" | "recife_end_time"
  >;
  attendeeName: string;
  mode: ChangeMode;
}

export function ChangeBookingDialog({
  userId,
  booking,
  allowed,
  selfChangeUntil,
  onClose,
  isPending,
  onConfirm,
}: {
  userId: string;
  booking: BookingToChange;
  allowed: boolean;
  selfChangeUntil?: string | null;
  onClose: () => void;
  isPending: boolean;
  onConfirm: (input: BookingChange) => Promise<void>;
}) {
  const blocking = booking.mode === "block";
  const [action, setAction] = useState<"cancel" | "reschedule" | null>(
    booking.mode === "block" ? null : booking.mode,
  );
  const [targetId, setTargetId] = useState("");
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const inFlight = useRef(false);
  const expired = useDeadlinePassed(selfChangeUntil ?? null);
  const targets = useOpenSlots(
    userId,
    action === "reschedule" && !expired && allowed,
    booking.slot.pastor_id,
  );
  const available = (targets.data ?? []).filter(
    (slot) =>
      slot.status === "open" &&
      slot.pastor_id === booking.slot.pastor_id &&
      slot.id !== booking.slot.slot_id,
  );
  const selected = available.find((slot) => slot.id === targetId);
  const canSubmit =
    allowed &&
    !expired &&
    !isPending &&
    (action === "cancel" || (action === "reschedule" && !!selected && !targets.isError));
  const reasonId = useId();
  const selectId = useId();
  const title = blocking
    ? "Bloquear horário reservado"
    : action === "cancel"
      ? "Cancelar agendamento"
      : "Remarcar agendamento";
  const confirmLabel = blocking
    ? "Confirmar bloqueio"
    : action === "cancel"
      ? "Confirmar cancelamento"
      : "Confirmar remarcação";

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !inFlight.current) onClose();
      }}
    >
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>
            {booking.attendeeName} ·{" "}
            {formatRecifeSlotSummary(
              booking.slot.recife_date,
              booking.slot.recife_start_time,
              booking.slot.recife_end_time,
            )}
          </DialogDescription>
        </DialogHeader>
        {blocking && (
          <p className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm">
            Este horário já tem um atendimento confirmado. Ao confirmar, o horário ficará bloqueado
            e o atendimento será cancelado ou transferido para a vaga escolhida.
          </p>
        )}
        {selfChangeUntil && <BookingDeadline until={selfChangeUntil} expired={expired} />}
        <form
          className="space-y-4"
          onSubmit={async (event) => {
            event.preventDefault();
            if (!canSubmit || inFlight.current) return;
            inFlight.current = true;
            setError("");
            try {
              await onConfirm({
                bookingId: booking.id,
                targetSlotId: action === "reschedule" ? targetId : null,
                blockSource: blocking,
                reason,
              });
              onClose();
            } catch (cause) {
              setError(
                cause instanceof Error ? cause.message : "Não foi possível alterar o agendamento.",
              );
            } finally {
              inFlight.current = false;
            }
          }}
        >
          {!allowed && !expired && !isPending && (
            <p role="alert">
              Este agendamento já não está disponível para a alteração escolhida. Consulte a agenda
              atualizada.
            </p>
          )}
          <fieldset disabled={!allowed || isPending || expired} className="space-y-4">
            {blocking && (
              <fieldset className="space-y-2">
                <legend className="font-medium">O que fazer com o atendimento?</legend>
                {(["cancel", "reschedule"] as const).map((option) => (
                  <label key={option} className="flex items-center gap-2">
                    <input
                      type="radio"
                      name="block-action"
                      value={option}
                      checked={action === option}
                      onChange={() => {
                        setAction(option);
                        setError("");
                      }}
                    />
                    {option === "cancel" ? "Cancelar atendimento" : "Remarcar atendimento"}
                  </label>
                ))}
              </fieldset>
            )}
            {action === "reschedule" && (
              <div className="space-y-2">
                <Label htmlFor={selectId}>Nova vaga do mesmo atendente</Label>
                {targets.isLoading ? (
                  <p role="status">Carregando vagas...</p>
                ) : targets.isError ? (
                  <>
                    <p role="alert">
                      {targets.error?.message ?? "Não foi possível carregar as vagas."}
                    </p>
                    <Button type="button" variant="outline" onClick={() => void targets.refetch()}>
                      Carregar vagas novamente
                    </Button>
                  </>
                ) : !available.length ? (
                  <p>Nenhuma outra vaga disponível com este atendente.</p>
                ) : (
                  <select
                    id={selectId}
                    value={selected?.id ?? ""}
                    className="w-full rounded-md border bg-background p-2 text-sm"
                    onChange={(event) => {
                      setTargetId(event.target.value);
                      setError("");
                    }}
                  >
                    <option value="">Escolha um horário</option>
                    {available.map((slot) => (
                      <option key={slot.id} value={slot.id}>
                        {formatRecifeSlotSummary(
                          slot.recife_date,
                          slot.recife_start_time,
                          slot.recife_end_time,
                        )}{" "}
                        · {MODALITY_LABELS[slot.modality]}
                        {slot.location_hint ? ` · ${slot.location_hint}` : ""}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            )}
            <div className="space-y-2">
              <Label htmlFor={reasonId}>Motivo da alteração (opcional)</Label>
              <Input
                id={reasonId}
                maxLength={300}
                value={reason}
                onChange={(event) => setReason(event.target.value)}
              />
            </div>
          </fieldset>
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" disabled={isPending} onClick={onClose}>
              Manter agendamento
            </Button>
            <Button
              type="submit"
              variant={action === "cancel" ? "destructive" : "default"}
              disabled={!canSubmit}
            >
              {isPending ? "Confirmando..." : confirmLabel}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
