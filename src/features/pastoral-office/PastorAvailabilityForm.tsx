import { useId, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { CalendarPlus } from "lucide-react";
import {
  defaultNextRecifeDate,
  RECIFE_TIMEZONE_LABEL,
  todayInRecife,
  validateAndPreviewRecifePeriod,
} from "./recife";
import { MODALITY_LABELS, type PastoralOfficeModality } from "./types";

export interface PastorAvailabilityFormProps {
  isSubmitting: boolean;
  onCreatePeriod: (input: {
    recifeDate: string;
    startTime: string;
    endTime: string;
    slotDurationMinutes: number | null;
    modality: PastoralOfficeModality;
    locationHint?: string;
  }) => Promise<number>;
}

const DURATION_OPTIONS: Array<{ value: string; label: string }> = [
  { value: "single", label: "Período único (1 vaga)" },
  { value: "30", label: "Vagas de 30 minutos" },
  { value: "45", label: "Vagas de 45 minutos" },
  { value: "60", label: "Vagas de 60 minutos" },
  { value: "90", label: "Vagas de 90 minutos" },
];

export function PastorAvailabilityForm({
  isSubmitting,
  onCreatePeriod,
}: PastorAvailabilityFormProps) {
  const [recifeDate, setRecifeDate] = useState(() => defaultNextRecifeDate());
  const [startTime, setStartTime] = useState("14:00");
  const [endTime, setEndTime] = useState("16:00");
  const [durationChoice, setDurationChoice] = useState("60");
  const [modality, setModality] = useState<PastoralOfficeModality>("presencial");
  const [locationHint, setLocationHint] = useState("");
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitSuccess, setSubmitSuccess] = useState<string | null>(null);

  const dateId = useId();
  const startId = useId();
  const endId = useId();
  const durationId = useId();
  const modalityId = useId();
  const locationId = useId();
  const tzNoteId = useId();

  const slotDurationMinutes = durationChoice === "single" ? null : Number(durationChoice);

  const validation = useMemo(
    () =>
      validateAndPreviewRecifePeriod({
        recifeDate,
        startTime,
        endTime,
        slotDurationMinutes,
      }),
    [recifeDate, startTime, endTime, slotDurationMinutes],
  );

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (isSubmitting) return;
    setSubmitError(null);
    setSubmitSuccess(null);

    const check = validateAndPreviewRecifePeriod({
      recifeDate,
      startTime,
      endTime,
      slotDurationMinutes,
    });
    if (!check.valid) {
      setSubmitError(check.error ?? "Verifique os dados informados.");
      return;
    }

    try {
      const createdCount = await onCreatePeriod({
        recifeDate,
        startTime,
        endTime,
        slotDurationMinutes,
        modality,
        locationHint: locationHint.trim() || undefined,
      });
      setSubmitSuccess(
        createdCount === 1
          ? "1 vaga disponibilizada no horário de Recife."
          : `${createdCount} vagas disponibilizadas no horário de Recife.`,
      );
      setLocationHint("");
    } catch (error) {
      setSubmitError(
        error instanceof Error ? error.message : "Não foi possível disponibilizar o período.",
      );
    }
  }

  return (
    <Card className="border-border/70">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 font-serif text-xl">
          <CalendarPlus aria-hidden="true" className="h-5 w-5 text-accent" />
          Disponibilizar período de gabinete
        </CardTitle>
        <CardDescription id={tzNoteId}>
          Todos os horários são registrados e exibidos no <strong>{RECIFE_TIMEZONE_LABEL}</strong>.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor={dateId}>Data (Recife) *</Label>
              <Input
                id={dateId}
                type="date"
                min={todayInRecife()}
                value={recifeDate}
                onChange={(event) => setRecifeDate(event.target.value)}
                aria-describedby={tzNoteId}
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor={startId}>Hora inicial (Recife) *</Label>
              <Input
                id={startId}
                type="time"
                value={startTime}
                onChange={(event) => setStartTime(event.target.value)}
                aria-describedby={tzNoteId}
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor={endId}>Hora final (Recife) *</Label>
              <Input
                id={endId}
                type="time"
                value={endTime}
                onChange={(event) => setEndTime(event.target.value)}
                aria-describedby={tzNoteId}
                required
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor={durationId}>Divisão do período</Label>
              <select
                id={durationId}
                value={durationChoice}
                onChange={(event) => setDurationChoice(event.target.value)}
                className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                {DURATION_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor={modalityId}>Modalidade</Label>
              <select
                id={modalityId}
                value={modality}
                onChange={(event) => setModality(event.target.value as PastoralOfficeModality)}
                className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                {(Object.entries(MODALITY_LABELS) as [PastoralOfficeModality, string][]).map(
                  ([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ),
                )}
              </select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor={locationId}>Local ou orientação (opcional)</Label>
              <Input
                id={locationId}
                value={locationHint}
                onChange={(event) => setLocationHint(event.target.value)}
                placeholder="Ex.: Sala pastoral — Sede"
                maxLength={120}
              />
            </div>
          </div>

          {validation.valid ? (
            <div
              role="status"
              className="rounded-md border border-border bg-muted/40 px-3 py-2 text-xs text-muted-foreground"
            >
              Prévia em Recife ({validation.previewSlots.length}{" "}
              {validation.previewSlots.length === 1 ? "vaga" : "vagas"}):{" "}
              <span className="font-medium text-foreground">
                {validation.previewSlots.map((slot) => `${slot.start}–${slot.end}`).join(", ")}
              </span>
            </div>
          ) : (
            <p role="alert" className="text-sm text-destructive">
              {validation.error}
            </p>
          )}

          {submitError && (
            <p role="alert" className="text-sm text-destructive">
              {submitError}
            </p>
          )}
          {submitSuccess && (
            <p role="status" className="text-sm text-emerald-700 dark:text-emerald-400">
              {submitSuccess}
            </p>
          )}

          <Button
            type="submit"
            disabled={isSubmitting || !validation.valid}
            className="bg-accent hover:bg-accent/90"
          >
            {isSubmitting ? "Publicando horários..." : "Publicar período"}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
