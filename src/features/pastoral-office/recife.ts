export const RECIFE_TIMEZONE = "America/Recife" as const;
export const RECIFE_TIMEZONE_LABEL = "Horário de Recife (BRT, UTC-3)";
export const MS_PER_HOUR = 3_600_000;
export const MAX_POLICY_CUTOFF_HOURS = 876_000;

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^([01]\d|2[0-3]):([0-5]\d)$/;

export function isValidRecifeDate(value: string): boolean {
  const trimmed = value.trim();
  if (!ISO_DATE_RE.test(trimmed)) return false;
  const [y, m, d] = trimmed.split("-").map(Number);
  const probe = new Date(Date.UTC(y, m - 1, d));
  return probe.getUTCFullYear() === y && probe.getUTCMonth() === m - 1 && probe.getUTCDate() === d;
}

export function parseTimeToMinutes(value: string): number | null {
  const match = TIME_RE.exec(value.trim());
  if (!match) return null;
  return Number(match[1]) * 60 + Number(match[2]);
}

export function minutesToTimeString(totalMinutes: number): string {
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
}

/**
 * Converte data e hora locais de America/Recife (UTC-3 fixo, sem horário de verão)
 * para instante absoluto UTC em milissegundos.
 */
export function recifeDateTimeToUtcMs(recifeDate: string, time: string): number | null {
  if (!isValidRecifeDate(recifeDate)) return null;
  if (parseTimeToMinutes(time) === null) return null;
  const ms = Date.parse(`${recifeDate.trim()}T${time.trim()}:00.000-03:00`);
  return Number.isFinite(ms) ? ms : null;
}

/**
 * Fronteira inclusiva de autoatendimento: permite cancelar ou remarcar até
 * exatamente `cutoffHours` antes do início do atendimento, inclusive.
 */
export function isSelfChangeAllowed(
  startsAtMs: number,
  cutoffHours: number,
  atMs: number,
): boolean {
  if (!Number.isFinite(startsAtMs) || !Number.isFinite(atMs)) return false;
  if (
    !Number.isSafeInteger(cutoffHours) ||
    cutoffHours < 0 ||
    cutoffHours > MAX_POLICY_CUTOFF_HOURS
  ) {
    return false;
  }
  return startsAtMs - atMs >= cutoffHours * MS_PER_HOUR;
}

export function computeSelfChangeUntilIso(startsAtMs: number, cutoffHours: number): string {
  return new Date(startsAtMs - cutoffHours * MS_PER_HOUR).toISOString();
}

export function todayInRecife(now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: RECIFE_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const year = parts.find((p) => p.type === "year")?.value ?? "2026";
  const month = parts.find((p) => p.type === "month")?.value ?? "01";
  const day = parts.find((p) => p.type === "day")?.value ?? "01";
  return `${year}-${month}-${day}`;
}

export function defaultNextRecifeDate(now: Date = new Date()): string {
  const tomorrow = new Date(now.getTime() + 24 * 60 * 60 * 1000);
  return todayInRecife(tomorrow);
}

export function formatRecifeDate(isoDate: string): string {
  if (!ISO_DATE_RE.test(isoDate)) return isoDate;
  const [year, month, day] = isoDate.split("-");
  const anchor = new Date(`${year}-${month}-${day}T12:00:00-03:00`);
  if (Number.isNaN(anchor.getTime())) return isoDate;
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone: RECIFE_TIMEZONE,
    weekday: "short",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(anchor);
}

export function formatRecifeSlotSummary(
  recifeDate: string,
  startTime: string,
  endTime: string,
): string {
  return `${formatRecifeDate(recifeDate)} · ${startTime} às ${endTime} (Recife)`;
}

export function formatRecifeNotificationSlot(
  recifeDate: string,
  startTime: string,
  endTime: string,
): string {
  const [year, month, day] = recifeDate.split("-");
  return `${day}/${month}/${year} das ${startTime} às ${endTime}`;
}

export function formatRecifeTimestamp(isoTimestamp: string): string {
  const date = new Date(isoTimestamp);
  if (Number.isNaN(date.getTime())) return isoTimestamp;
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone: RECIFE_TIMEZONE,
    dateStyle: "short",
    timeStyle: "short",
  }).format(date);
}

export interface PeriodValidationResult {
  valid: boolean;
  error?: string;
  previewSlots: Array<{ start: string; end: string }>;
}

export function validateAndPreviewRecifePeriod(input: {
  recifeDate: string;
  startTime: string;
  endTime: string;
  slotDurationMinutes: number | null;
  now?: Date;
}): PeriodValidationResult {
  const { recifeDate, startTime, endTime, slotDurationMinutes, now = new Date() } = input;

  if (!isValidRecifeDate(recifeDate)) {
    return {
      valid: false,
      error: "Informe uma data válida no horário de Recife.",
      previewSlots: [],
    };
  }
  const startMin = parseTimeToMinutes(startTime);
  const endMin = parseTimeToMinutes(endTime);
  if (startMin === null || endMin === null) {
    return {
      valid: false,
      error: "Informe hora inicial e hora final no formato HH:MM.",
      previewSlots: [],
    };
  }
  if (endMin <= startMin) {
    return {
      valid: false,
      error: "A hora final deve ser posterior à hora inicial.",
      previewSlots: [],
    };
  }

  const totalMinutes = endMin - startMin;
  if (totalMinutes < 15 || totalMinutes > 480) {
    return {
      valid: false,
      error: "O período deve ter entre 15 minutos e 8 horas.",
      previewSlots: [],
    };
  }

  const step = slotDurationMinutes ?? totalMinutes;
  if (!Number.isSafeInteger(step) || step < 15 || step > 480) {
    return {
      valid: false,
      error: "A duração de cada vaga deve ficar entre 15 e 480 minutos.",
      previewSlots: [],
    };
  }
  if (totalMinutes < step || totalMinutes % step !== 0) {
    return {
      valid: false,
      error: "O período escolhido deve ser múltiplo exato da duração de cada vaga.",
      previewSlots: [],
    };
  }

  const slotCount = totalMinutes / step;
  if (slotCount > 16) {
    return {
      valid: false,
      error: "Crie no máximo 16 vagas por período.",
      previewSlots: [],
    };
  }

  const startMs = recifeDateTimeToUtcMs(recifeDate, startTime);
  if (startMs === null || startMs <= now.getTime()) {
    return {
      valid: false,
      error: "Escolha uma data e hora futuras no horário de Recife.",
      previewSlots: [],
    };
  }

  const previewSlots: Array<{ start: string; end: string }> = [];
  for (let cursor = startMin; cursor < endMin; cursor += step) {
    previewSlots.push({
      start: minutesToTimeString(cursor),
      end: minutesToTimeString(cursor + step),
    });
  }

  return { valid: true, previewSlots };
}
