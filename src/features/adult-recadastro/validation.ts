import {
  maritalOptions,
  sexOptions,
  type AdultRecadastroDraft,
  type AdultRecadastroForm,
  type MaritalStatus,
  type PastoralAssignee,
  type PastoralAssigneeChoiceStatus,
  type Sex,
} from "./types";

const BRAZIL_MOBILE_RE =
  /^(1[1-9]|2[12478]|3[1-5]|3[78]|4[1-9]|5[1345]|6[1-9]|7[134579]|8[1-9]|9[1-9])9[0-9]{8}$/;

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const SIXTY_DAYS_MS = 60 * 24 * 60 * 60 * 1000;

export function isValidCalendarDate(value: string): boolean {
  if (!ISO_DATE_RE.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
  );
}

/**
 * Computes YYYY-MM-DD in America/Recife (UTC-3, no DST) to align adult age checks
 * consistently across browser and Worker.
 */
export function recifeTodayYmd(now: Date = new Date()): {
  year: number;
  month: number;
  day: number;
} {
  const shifted = new Date(now.getTime() - 3 * 60 * 60 * 1000);
  return {
    year: shifted.getUTCFullYear(),
    month: shifted.getUTCMonth() + 1,
    day: shifted.getUTCDate(),
  };
}

export function isValidAdultBirthDate(value: string, now: Date = new Date()): boolean {
  if (!isValidCalendarDate(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  const today = recifeTodayYmd(now);
  const birthMs = Date.UTC(year, month - 1, day);
  const todayMs = Date.UTC(today.year, today.month - 1, today.day);
  if (birthMs > todayMs) return false;
  const adultCutoffMs = Date.UTC(today.year - 18, today.month - 1, today.day);
  return birthMs <= adultCutoffMs;
}

export function isNotFutureDate(value: string, now: Date = new Date()): boolean {
  if (!isValidCalendarDate(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  const today = recifeTodayYmd(now);
  return Date.UTC(year, month - 1, day) <= Date.UTC(today.year, today.month - 1, today.day);
}

export function isValidCpf(value: string): boolean {
  if (!/^[0-9. -]+$/.test(value)) return false;
  const digits = value.replace(/\D/g, "");
  if (!/^\d{11}$/.test(digits) || /^(\d)\1{10}$/.test(digits)) return false;
  for (const length of [9, 10]) {
    const sum = Array.from(digits.slice(0, length)).reduce(
      (total, digit, index) => total + Number(digit) * (length + 1 - index),
      0,
    );
    const check = ((sum * 10) % 11) % 10;
    if (check !== Number(digits[length])) return false;
  }
  return true;
}

export function normalizeCpf(raw: string | null | undefined):
  | {
      ok: true;
      value: string | null;
    }
  | { ok: false } {
  const trimmed = (raw ?? "").trim();
  if (!trimmed) return { ok: true, value: null };
  if (!isValidCpf(trimmed)) return { ok: false };
  return { ok: true, value: trimmed.replace(/\D/g, "") };
}

export function normalizeBrazilMobile(raw: string | null | undefined):
  | {
      ok: true;
      value: string | null;
    }
  | { ok: false } {
  const trimmed = (raw ?? "").trim();
  if (!trimmed) return { ok: true, value: null };

  let digits: string;
  if (trimmed.startsWith("+")) {
    if (!/^\+55[0-9 ()-]*$/.test(trimmed)) return { ok: false };
    digits = trimmed.replace(/\D/g, "");
    if (digits.length !== 13) return { ok: false };
    digits = digits.slice(2);
  } else {
    if (!/^[0-9 ()-]+$/.test(trimmed)) return { ok: false };
    digits = trimmed.replace(/\D/g, "");
  }

  if (!BRAZIL_MOBILE_RE.test(digits)) return { ok: false };
  return { ok: true, value: digits };
}

export function isValidSex(value: string): value is Sex {
  return (sexOptions as readonly string[]).includes(value);
}

export function isValidMaritalStatus(value: string): value is MaritalStatus {
  return (maritalOptions as readonly string[]).includes(value);
}

export function computeConferenceDueAt(firstSubmittedAt: string): string {
  const baseMs = Date.parse(firstSubmittedAt);
  return new Date(baseMs + SIXTY_DAYS_MS).toISOString();
}

export function isConferenceOverdue(firstSubmittedAt: string, nowMs = Date.now()): boolean {
  const baseMs = Date.parse(firstSubmittedAt);
  return nowMs > baseMs + SIXTY_DAYS_MS;
}

export function toAdultRecadastroForm(draft: AdultRecadastroDraft): AdultRecadastroForm {
  return {
    fullName: draft.fullName,
    birthDate: draft.birthDate ?? "",
    sex: draft.sex ?? "",
    cpf: draft.cpf ?? "",
    mobile: draft.mobile ?? "",
    noPhone: draft.noPhone,
    fullAddress: draft.fullAddress ?? "",
    maritalStatus: draft.maritalStatus ?? "",
    childrenCount: draft.childrenCount === null ? "" : String(draft.childrenCount),
  };
}

export function validateAdultRecadastroForm(
  form: AdultRecadastroForm,
  forSubmission: boolean,
  now: Date = new Date(),
): {
  payload: AdultRecadastroDraft | null;
  errors: Partial<Record<keyof AdultRecadastroForm, string>>;
} {
  const errors: Partial<Record<keyof AdultRecadastroForm, string>> = {};
  const fullName = form.fullName.trim();
  const birthDate = form.birthDate.trim();
  const cpfRaw = form.cpf.trim();
  const mobileRaw = form.mobile.trim();
  const fullAddress = form.fullAddress.trim();
  const children = form.childrenCount.trim();

  if (!fullName || fullName.length > 255) {
    errors.fullName = "Informe o nome (até 255 caracteres).";
  }

  if ((birthDate && !isValidAdultBirthDate(birthDate, now)) || (forSubmission && !birthDate)) {
    errors.birthDate = "Informe uma data válida de pessoa adulta.";
  }

  if ((form.sex && !isValidSex(form.sex)) || (forSubmission && !form.sex)) {
    errors.sex = "Selecione o sexo.";
  }

  const normalizedCpf = normalizeCpf(cpfRaw);
  if (!normalizedCpf.ok) {
    errors.cpf = "Confira o CPF informado.";
  }

  const normalizedMobile = normalizeBrazilMobile(mobileRaw);
  if (form.noPhone && mobileRaw) {
    errors.mobile = "Apague o número para declarar que não possui celular.";
  } else if (mobileRaw && !normalizedMobile.ok) {
    errors.mobile = "Informe um celular brasileiro com DDD e nove dígitos.";
  } else if (forSubmission && !mobileRaw && !form.noPhone) {
    errors.mobile = "Informe o celular ou declare que não possui.";
  }

  if (fullAddress.length > 500) {
    errors.fullAddress = "Use até 500 caracteres.";
  }

  if (
    (form.maritalStatus && !isValidMaritalStatus(form.maritalStatus)) ||
    (forSubmission && !form.maritalStatus)
  ) {
    errors.maritalStatus = "Selecione o estado civil.";
  }

  if (
    children &&
    (!/^\d+$/.test(children) ||
      !Number.isSafeInteger(Number(children)) ||
      Number(children) > 2_147_483_647)
  ) {
    errors.childrenCount = "Informe um inteiro entre 0 e 2.147.483.647 ou deixe vazio.";
  }

  if (Object.keys(errors).length > 0) {
    return { payload: null, errors };
  }

  return {
    payload: {
      fullName,
      birthDate: birthDate || null,
      sex: form.sex || null,
      cpf: normalizedCpf.ok ? normalizedCpf.value : null,
      mobile: normalizedMobile.ok ? normalizedMobile.value : null,
      noPhone: form.noPhone,
      fullAddress: fullAddress || null,
      maritalStatus: form.maritalStatus || null,
      childrenCount: children ? Number(children) : null,
    },
    errors,
  };
}

function normalizedAssigneeName(name: string | null): string {
  return (name ?? "")
    .normalize("NFKC")
    .trim()
    .replace(/\s+/gu, " ")
    .toLocaleLowerCase("pt-BR")
    .normalize("NFKC");
}

export function classifyPastoralAssigneeChoice(
  items: readonly PastoralAssignee[],
  accountUuid: string,
): PastoralAssigneeChoiceStatus {
  const candidates = items.filter(
    (item) => item.accountUuid.toLowerCase() === accountUuid.toLowerCase(),
  );
  if (candidates.length !== 1) return "not_found";
  const candidate = candidates[0];
  const name = normalizedAssigneeName(candidate.displayName);
  if (!name) return "missing_name";
  const roles = [...candidate.roles].sort().join("|");
  return items.some(
    (item) =>
      item.accountUuid.toLowerCase() !== accountUuid.toLowerCase() &&
      normalizedAssigneeName(item.displayName) === name &&
      [...item.roles].sort().join("|") === roles,
  )
    ? "ambiguous"
    : "available";
}

export function formatShortDateBr(value: string | null): string {
  if (!value || !ISO_DATE_RE.test(value)) return "Não informado";
  const [year, month, day] = value.split("-");
  return `${day}/${month}/${year}`;
}

export function formatDateTimeBr(value: string | null): string {
  if (!value) return "Não informado";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "Não informado"
    : new Intl.DateTimeFormat("pt-BR", {
        dateStyle: "medium",
        timeStyle: "short",
        timeZone: "America/Recife",
      }).format(date);
}
