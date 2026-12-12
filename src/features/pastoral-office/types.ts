export type PastoralOfficeModality = "presencial" | "online" | "a_combinar";
export type PastoralOfficeSlotStatus = "open" | "booked" | "cancelled";
export type PastoralOfficeBookingStatus = "confirmed" | "completed" | "cancelled";
export type PastoralOfficeBookedByRole = "self" | "secretary" | "pastor" | "elder";
export type PastoralOfficeAttendeeKind = "account" | "external";
export type PastoralOfficeBookingScope = "mine" | "secretary" | "pastor";
export type PastoralOfficeTab = "agendar" | "meus" | "secretaria" | "pastor" | "configuracao";

export interface PastoralOfficeAccess {
  userId: string;
  fullName: string;
  isAttendant: boolean;
  isSecretary: boolean;
  isAdmin: boolean;
}

export interface OpenSlotItem {
  id: string;
  pastor_id: string;
  pastor_name: string;
  starts_at: string;
  ends_at: string;
  recife_date: string;
  recife_start_time: string;
  recife_end_time: string;
  timezone: "America/Recife";
  modality: PastoralOfficeModality;
  location_hint: string | null;
  status: "open";
  is_own_slot: boolean;
  can_book_self: boolean;
  can_book_on_behalf: boolean;
}

export interface PastorSlotItem {
  id: string;
  pastor_id: string;
  starts_at: string;
  ends_at: string;
  recife_date: string;
  recife_start_time: string;
  recife_end_time: string;
  timezone: "America/Recife";
  modality: PastoralOfficeModality;
  location_hint: string | null;
  status: PastoralOfficeSlotStatus;
  active_booking_id: string | null;
  active_booking_status: PastoralOfficeBookingStatus | null;
  active_attendee_name: string | null;
}

export interface PastoralOfficeBookingItem {
  id: string;
  slot_id: string;
  pastor_id: string;
  pastor_name: string;
  starts_at: string;
  ends_at: string;
  recife_date: string;
  recife_start_time: string;
  recife_end_time: string;
  timezone: "America/Recife";
  modality: PastoralOfficeModality;
  location_hint: string | null;
  status: PastoralOfficeBookingStatus;
  booked_by_user_id: string;
  booked_by_name: string;
  booked_by_role: PastoralOfficeBookedByRole;
  booked_on_behalf: boolean;
  attendee_kind: PastoralOfficeAttendeeKind;
  attendee_user_id: string | null;
  attendee_name: string;
  attendee_contact: string | null;
  reason_summary: string | null;
  cancelled_at: string | null;
  cancellation_reason: string | null;
  completed_at: string | null;
  created_at: string;
  can_cancel: boolean;
  can_reschedule: boolean;
  self_change_until: string | null;
  previous_booking_id: string | null;
  next_booking_id: string | null;
  can_complete: boolean;
  can_access_notes: boolean;
  notes_count: number | null;
}

export interface PastoralOfficeNote {
  id: string;
  booking_id: string;
  content: string;
  created_at: string;
  updated_at: string;
}

export interface PortalAccountSuggestion {
  id: string;
  full_name: string;
}

export interface BookingChange {
  bookingId: string;
  targetSlotId: string | null;
  blockSource: boolean;
  reason?: string;
}

export const MODALITY_LABELS: Record<PastoralOfficeModality, string> = {
  presencial: "Presencial",
  online: "Online",
  a_combinar: "A combinar",
};

export const SLOT_STATUS_LABELS: Record<PastoralOfficeSlotStatus, string> = {
  open: "Disponível",
  booked: "Reservada",
  cancelled: "Encerrada",
};

export const BOOKING_STATUS_LABELS: Record<PastoralOfficeBookingStatus, string> = {
  confirmed: "Confirmado",
  completed: "Concluído",
  cancelled: "Cancelado",
};

export function authorshipLabel(
  booking: Pick<
    PastoralOfficeBookingItem,
    "booked_by_role" | "booked_on_behalf" | "booked_by_name"
  >,
  viewerIsAttendee: boolean,
): string {
  if (!booking.booked_on_behalf || booking.booked_by_role === "self") {
    return viewerIsAttendee ? "Agendado por você" : "Autoagendamento pelo usuário";
  }
  if (booking.booked_by_role === "secretary") {
    return `Agendado pela secretaria (${booking.booked_by_name})`;
  }
  return `Agendado pelo atendente (${booking.booked_by_name})`;
}
