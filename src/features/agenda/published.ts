export const sundaySchoolId = "00000000-0000-4000-8000-000000000012";
export const weekdays = [
  "Domingo",
  "Segunda-feira",
  "Terça-feira",
  "Quarta-feira",
  "Quinta-feira",
  "Sexta-feira",
  "Sábado",
] as const;

export interface ScheduleEntry {
  id: string;
  title: string;
  weekday: number;
  time: string;
}

export interface AgendaEvent {
  id: string;
  originalDate: string;
  startsAt: number;
  title: string;
  location: string;
  cancelled: number;
}

export function displayTime(time: string) {
  const [hours, minutes] = time.split(":");
  return Number(hours) + "h" + (minutes === "00" ? "" : minutes);
}

const churchDate = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "America/Recife",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

const churchTime = new Intl.DateTimeFormat("pt-BR", {
  timeZone: "America/Recife",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

export function dateInRecife(instant: number) {
  return churchDate.format(instant);
}

export function timeInRecife(instant: number) {
  return displayTime(churchTime.format(instant));
}

// DayPicker uses local civil dates. Noon avoids changing the displayed date in another time zone.
export function calendarDate(iso: string) {
  const [year, month, day] = iso.split("-").map(Number);
  return new Date(year, month - 1, day, 12);
}

export function calendarKey(date: Date) {
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
}

export function displayDate(iso: string) {
  return new Intl.DateTimeFormat("pt-BR", { dateStyle: "long" }).format(calendarDate(iso));
}
