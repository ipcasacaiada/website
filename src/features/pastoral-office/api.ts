import type {
  BookingChange,
  OpenSlotItem,
  PastoralOfficeAccess,
  PastoralOfficeAttendeeKind,
  PastoralOfficeBookingItem,
  PastoralOfficeBookingScope,
  PastoralOfficeModality,
  PastoralOfficeNote,
  PastorSlotItem,
  PortalAccountSuggestion,
} from "./types";

export type { BookingChange } from "./types";

export class PastoralOfficeError extends Error {
  code?: string;
  status?: number;
  isConflict: boolean;
  isForbidden: boolean;

  constructor(message: string, code?: string, status?: number) {
    super(message);
    this.name = "PastoralOfficeError";
    this.code = code;
    this.status = status;
    this.isConflict = code === "23505" || status === 409;
    this.isForbidden = code === "42501" || status === 403;
  }
}

async function requestJson<T>(
  path: string,
  options: {
    method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
    body?: unknown;
    fallbackMessage: string;
    signal?: AbortSignal;
  },
): Promise<T> {
  const method = options.method ?? "GET";
  const headers: Record<string, string> = {
    Accept: "application/json",
  };
  let bodyStr: string | undefined;
  if (options.body !== undefined) {
    headers["Content-Type"] = "application/json";
    bodyStr = JSON.stringify(options.body);
  }

  let response: Response;
  try {
    response = await fetch(path, {
      method,
      headers,
      body: bodyStr,
      credentials: "same-origin",
      signal: options.signal,
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") {
      throw error;
    }
    throw new PastoralOfficeError(options.fallbackMessage);
  }

  const payload = await response.json().catch(() => null);

  if (!response.ok) {
    const record =
      payload && typeof payload === "object" ? (payload as Record<string, unknown>) : null;
    const code = record && typeof record.code === "string" ? record.code : String(response.status);
    const message =
      record && typeof record.error === "string" && record.error.trim().length > 0
        ? record.error.trim()
        : options.fallbackMessage;
    throw new PastoralOfficeError(message, code, response.status);
  }

  return payload as T;
}

export function getPastoralOfficeAccess(signal?: AbortSignal) {
  return requestJson<PastoralOfficeAccess>("/api/gabinete/access", {
    fallbackMessage: "Não foi possível confirmar o estado da sua conta neste momento.",
    signal,
  });
}

export function listOpenSlots(
  filters?: { pastorId?: string | null; fromDate?: string | null; toDate?: string | null },
  signal?: AbortSignal,
) {
  const params = new URLSearchParams();
  if (filters?.pastorId) params.set("pastorId", filters.pastorId);
  if (filters?.fromDate) params.set("fromDate", filters.fromDate);
  if (filters?.toDate) params.set("toDate", filters.toDate);
  const query = params.toString();
  return requestJson<OpenSlotItem[]>(`/api/gabinete/slots${query ? `?${query}` : ""}`, {
    fallbackMessage: "Não foi possível carregar os horários disponíveis.",
    signal,
  }).then((data) => (Array.isArray(data) ? data : []));
}

export function listMyPastorSlots(includePast = false, signal?: AbortSignal) {
  const params = new URLSearchParams({ mine: "1" });
  if (includePast) params.set("includePast", "1");
  return requestJson<PastorSlotItem[]>(`/api/gabinete/slots?${params.toString()}`, {
    fallbackMessage: "Não foi possível carregar sua grade de horários.",
    signal,
  }).then((data) => (Array.isArray(data) ? data : []));
}

export function createPastorSlots(input: {
  recifeDate: string;
  startTime: string;
  endTime: string;
  slotDurationMinutes: number | null;
  modality: PastoralOfficeModality;
  locationHint?: string;
}) {
  return requestJson<PastorSlotItem[]>("/api/gabinete/slots", {
    method: "POST",
    body: {
      recifeDate: input.recifeDate,
      startTime: input.startTime,
      endTime: input.endTime,
      slotDurationMinutes: input.slotDurationMinutes,
      modality: input.modality,
      locationHint: input.locationHint?.trim() || null,
    },
    fallbackMessage: "Não foi possível disponibilizar o período informado.",
  }).then((data) => (Array.isArray(data) ? data : []));
}

export function cancelPastorSlot(slotId: string) {
  return requestJson<{ id: string; status: "cancelled" }>(
    `/api/gabinete/slots/${encodeURIComponent(slotId)}`,
    {
      method: "DELETE",
      fallbackMessage: "Não foi possível encerrar esta vaga.",
    },
  );
}

export function bookSlotForSelf(input: {
  slotId: string;
  reasonSummary?: string;
  attendeeContact?: string;
}) {
  return requestJson<{ id: string; slot_id: string; status: "confirmed" }>(
    "/api/gabinete/bookings",
    {
      method: "POST",
      body: {
        mode: "self",
        slotId: input.slotId,
        reasonSummary: input.reasonSummary?.trim() || null,
        attendeeContact: input.attendeeContact?.trim() || null,
      },
      fallbackMessage: "Não foi possível concluir o agendamento desta vaga.",
    },
  );
}

export function bookSlotOnBehalf(input: {
  slotId: string;
  attendeeKind: PastoralOfficeAttendeeKind;
  attendeeUserId?: string | null;
  attendeeName?: string;
  attendeeContact?: string;
  reasonSummary?: string;
}) {
  return requestJson<{ id: string; slot_id: string; status: "confirmed" }>(
    "/api/gabinete/bookings",
    {
      method: "POST",
      body: {
        mode: "on_behalf",
        slotId: input.slotId,
        attendeeKind: input.attendeeKind,
        attendeeUserId: input.attendeeKind === "account" ? (input.attendeeUserId ?? null) : null,
        attendeeName: input.attendeeKind === "external" ? input.attendeeName?.trim() || null : null,
        attendeeContact: input.attendeeContact?.trim() || null,
        reasonSummary: input.reasonSummary?.trim() || null,
      },
      fallbackMessage: "Não foi possível registrar o agendamento em nome de outra pessoa.",
    },
  );
}

export function searchPortalAccounts(query: string, signal?: AbortSignal) {
  const params = new URLSearchParams({ q: query.trim() });
  return requestJson<PortalAccountSuggestion[]>(`/api/gabinete/accounts?${params.toString()}`, {
    fallbackMessage: "Não foi possível localizar contas do portal.",
    signal,
  }).then((data) => (Array.isArray(data) ? data : []));
}

export function listBookings(scope: PastoralOfficeBookingScope, signal?: AbortSignal) {
  const params = new URLSearchParams({ scope });
  return requestJson<PastoralOfficeBookingItem[]>(`/api/gabinete/bookings?${params.toString()}`, {
    fallbackMessage: "Não foi possível carregar os agendamentos.",
    signal,
  }).then((data) => (Array.isArray(data) ? data : []));
}

export function changeBooking(input: BookingChange) {
  return requestJson<{ id: string; new_booking_id: string | null }>(
    `/api/gabinete/bookings/${encodeURIComponent(input.bookingId)}`,
    {
      method: "PATCH",
      body: {
        action: "change",
        targetSlotId: input.targetSlotId,
        blockSource: input.blockSource,
        reason: input.reason?.trim() || null,
      },
      fallbackMessage: "Não foi possível alterar o agendamento.",
    },
  );
}

export function changePolicy(cutoffHours: number | null, signal?: AbortSignal) {
  if (cutoffHours === null) {
    return requestJson<{ cutoff_hours: number }>("/api/gabinete/policy", {
      fallbackMessage: "Não foi possível acessar o prazo de alteração.",
      signal,
    });
  }
  return requestJson<{ cutoff_hours: number }>("/api/gabinete/policy", {
    method: "PUT",
    body: { cutoffHours },
    fallbackMessage: "Não foi possível salvar o prazo de alteração.",
    signal,
  });
}

export function completeBooking(bookingId: string) {
  return requestJson<{ id: string; status: "completed" }>(
    `/api/gabinete/bookings/${encodeURIComponent(bookingId)}`,
    {
      method: "PATCH",
      body: { action: "complete" },
      fallbackMessage: "Não foi possível concluir o atendimento.",
    },
  );
}

export function listConfidentialNotes(bookingId: string, signal?: AbortSignal) {
  return requestJson<PastoralOfficeNote[]>(
    `/api/gabinete/bookings/${encodeURIComponent(bookingId)}/notes`,
    {
      fallbackMessage: "Não foi possível carregar as anotações confidenciais.",
      signal,
    },
  ).then((data) => (Array.isArray(data) ? data : []));
}

export function saveConfidentialNote(input: {
  bookingId: string;
  content: string;
  noteId?: string | null;
}) {
  return requestJson<PastoralOfficeNote>(
    `/api/gabinete/bookings/${encodeURIComponent(input.bookingId)}/notes`,
    {
      method: "POST",
      body: {
        content: input.content.trim(),
        noteId: input.noteId ?? null,
      },
      fallbackMessage: "Não foi possível salvar a anotação confidencial.",
    },
  );
}
