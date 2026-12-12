import type {
  AdultRecadastro,
  AdultRecadastroDraft,
  AssignmentFilter,
  CandidateSnapshot,
  ClosedHistoryPage,
  ConferenceState,
  CreatePersonResult,
  DecisionCommand,
  DecisionResult,
  MembershipStatus,
  OwnOfficialPerson,
  PastoralAssignee,
  PastoralAssigneesPage,
  PastoralAssignmentResult,
  PastoralDetail,
  PastoralQueuePage,
  PendingConferenceResult,
  PendingConferenceStatus,
  RecadastroNoticeItem,
  ReopenResult,
  RolPersonSearchPage,
} from "./types";

export class RecadastroUnauthenticatedError extends Error {
  constructor(message = "Sua sessão expirou. Entre novamente para continuar.") {
    super(message);
    this.name = "RecadastroUnauthenticatedError";
  }
}

export class RecadastroAccessDeniedError extends Error {
  constructor(
    message = "Sua conta precisa estar ativa e com e-mail confirmado para acessar o recadastro.",
  ) {
    super(message);
    this.name = "RecadastroAccessDeniedError";
  }
}

export class RecadastroConflictError extends Error {
  constructor(
    message = "O rascunho mudou em outra sessão. Recarregue os dados antes de continuar.",
  ) {
    super(message);
    this.name = "RecadastroConflictError";
  }
}

export class RecadastroValidationError extends Error {
  constructor(message = "Confira os dados informados e tente novamente.") {
    super(message);
    this.name = "RecadastroValidationError";
  }
}

export class PastoralAccessDeniedError extends Error {
  constructor(message = "Consulta pastoral não autorizada.") {
    super(message);
    this.name = "PastoralAccessDeniedError";
  }
}

export class PastoralConflictError extends Error {
  constructor(message = "A conferência mudou. Atualize a consulta e confirme novamente.") {
    super(message);
    this.name = "PastoralConflictError";
  }
}

export class PastoralNotFoundError extends Error {
  constructor(message = "Envio ou Pessoa indisponível. Atualize a consulta.") {
    super(message);
    this.name = "PastoralNotFoundError";
  }
}

export class OwnOfficialDeniedError extends Error {
  constructor(message = "A consulta exige um vínculo confirmado pela equipe pastoral.") {
    super(message);
    this.name = "OwnOfficialDeniedError";
  }
}

async function requestJson<T>(
  accountId: string,
  path: string,
  options: {
    method?: "GET" | "POST" | "PUT" | "PATCH";
    body?: unknown;
    signal?: AbortSignal;
    domain: "member" | "official" | "pastoral";
    fallbackMessage: string;
  },
): Promise<T> {
  const headers: Record<string, string> = {
    Accept: "application/json",
    "X-IPCC-Recadastro-Account": accountId,
  };
  let bodyStr: string | undefined;
  if (options.body !== undefined) {
    headers["Content-Type"] = "application/json";
    bodyStr = JSON.stringify(options.body);
  }

  let response: Response;
  try {
    response = await fetch(path, {
      method: options.method ?? "GET",
      headers,
      body: bodyStr,
      credentials: "same-origin",
      cache: "no-store",
      signal: options.signal,
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") {
      throw error;
    }
    throw new Error(options.fallbackMessage);
  }

  const payload = await response.json().catch(() => null);
  if (!response.ok) {
    const record =
      payload && typeof payload === "object" ? (payload as Record<string, unknown>) : null;
    const message =
      record && typeof record.error === "string" && record.error.trim().length > 0
        ? record.error.trim()
        : options.fallbackMessage;

    if (response.status === 401) {
      throw new RecadastroUnauthenticatedError(message);
    }
    if (response.status === 403) {
      if (options.domain === "pastoral") throw new PastoralAccessDeniedError(message);
      if (options.domain === "official") throw new OwnOfficialDeniedError(message);
      throw new RecadastroAccessDeniedError(message);
    }
    if (response.status === 409) {
      if (options.domain === "pastoral") throw new PastoralConflictError(message);
      throw new RecadastroConflictError(message);
    }
    if (response.status === 404 && options.domain === "pastoral") {
      throw new PastoralNotFoundError(message);
    }
    if (response.status === 400) {
      throw new RecadastroValidationError(message);
    }
    throw new Error(message);
  }

  return payload as T;
}

export async function getMyAdultRecadastro(
  accountId: string,
  signal?: AbortSignal,
): Promise<AdultRecadastro | null> {
  const data = await requestJson<{ declaration: AdultRecadastro | null }>(
    accountId,
    "/api/recadastro/me",
    {
      domain: "member",
      fallbackMessage: "Não foi possível carregar seu recadastro.",
      signal,
    },
  );
  return data.declaration;
}

export async function saveMyAdultRecadastroDraft(
  accountId: string,
  payload: AdultRecadastroDraft,
  expectedVersion: number,
  signal?: AbortSignal,
): Promise<AdultRecadastro> {
  const data = await requestJson<{ declaration: AdultRecadastro }>(
    accountId,
    "/api/recadastro/me/draft",
    {
      method: "PUT",
      body: { expectedVersion, payload },
      domain: "member",
      fallbackMessage: "Não foi possível salvar o rascunho.",
      signal,
    },
  );
  return data.declaration;
}

export async function submitMyAdultRecadastro(
  accountId: string,
  expectedVersion: number,
  signal?: AbortSignal,
): Promise<AdultRecadastro> {
  const data = await requestJson<{ declaration: AdultRecadastro }>(
    accountId,
    "/api/recadastro/me/submit",
    {
      method: "POST",
      body: { expectedVersion },
      domain: "member",
      fallbackMessage: "Não foi possível enviar a declaração provisória.",
      signal,
    },
  );
  return data.declaration;
}

export async function getMyOfficialPerson(
  accountId: string,
  signal?: AbortSignal,
): Promise<OwnOfficialPerson> {
  const data = await requestJson<{ person: OwnOfficialPerson }>(
    accountId,
    "/api/recadastro/me/official",
    {
      domain: "official",
      fallbackMessage: "Não foi possível consultar sua ficha oficial.",
      signal,
    },
  );
  return data.person;
}

export async function listRecadastroNotices(
  accountId: string,
  signal?: AbortSignal,
): Promise<RecadastroNoticeItem[]> {
  const data = await requestJson<{ items: RecadastroNoticeItem[] }>(
    accountId,
    "/api/recadastro/notices",
    {
      domain: "member",
      fallbackMessage: "Não foi possível consultar os avisos cadastrais.",
      signal,
    },
  );
  return data.items;
}

export async function markRecadastroNoticeRead(accountId: string, id: string): Promise<void> {
  await requestJson<{ ok: boolean }>(
    accountId,
    `/api/recadastro/notices?id=${encodeURIComponent(id)}`,
    {
      method: "PATCH",
      domain: "member",
      fallbackMessage: "Não foi possível atualizar o aviso.",
    },
  );
}

export async function fetchPastoralAccess(
  accountId: string,
  signal?: AbortSignal,
): Promise<{ userId: string; fullName: string; isPastoralReviewer: boolean }> {
  return requestJson(accountId, "/api/recadastro/pastoral/access", {
    domain: "pastoral",
    fallbackMessage: "Não foi possível verificar o acesso pastoral.",
    signal,
  });
}

export async function fetchPastoralQueue(
  accountId: string,
  page: number,
  filter: AssignmentFilter,
  signal?: AbortSignal,
): Promise<PastoralQueuePage> {
  const params = new URLSearchParams({ page: String(page), pageSize: "25" });
  if (filter) params.set("assignmentState", filter);
  return requestJson(accountId, `/api/recadastro/pastoral/queue?${params.toString()}`, {
    domain: "pastoral",
    fallbackMessage: "Não foi possível consultar a fila pastoral.",
    signal,
  });
}

export async function fetchPastoralDetail(
  accountId: string,
  declarationId: string,
  signal?: AbortSignal,
): Promise<PastoralDetail> {
  return requestJson(
    accountId,
    `/api/recadastro/pastoral/declarations/${encodeURIComponent(declarationId)}`,
    {
      domain: "pastoral",
      fallbackMessage: "Não foi possível consultar os detalhes do envio.",
      signal,
    },
  );
}

export async function fetchPastoralAssignees(
  accountId: string,
  page: number,
  signal?: AbortSignal,
): Promise<PastoralAssigneesPage> {
  return requestJson(
    accountId,
    `/api/recadastro/pastoral/assignees?page=${encodeURIComponent(String(page))}&pageSize=25`,
    {
      domain: "pastoral",
      fallbackMessage: "Não foi possível consultar responsáveis elegíveis.",
      signal,
    },
  );
}

export async function fetchCompletePastoralAssignees(
  accountId: string,
  signal?: AbortSignal,
): Promise<PastoralAssignee[]> {
  const first = await fetchPastoralAssignees(accountId, 1, signal);
  const pageCount = Math.max(1, Math.ceil(first.total / first.pageSize));
  const items: PastoralAssignee[] = [...first.items];
  for (let page = 2; page <= pageCount; page += 1) {
    const next = await fetchPastoralAssignees(accountId, page, signal);
    items.push(...next.items);
  }
  return items;
}

export async function assignPastoralDeclaration(
  accountId: string,
  declarationId: string,
  expectedRevision: number,
  assigneeAccountId: string | null,
  signal?: AbortSignal,
): Promise<PastoralAssignmentResult> {
  return requestJson(
    accountId,
    `/api/recadastro/pastoral/declarations/${encodeURIComponent(declarationId)}/assign`,
    {
      method: "POST",
      body: { assigneeAccountId, expectedRevision },
      domain: "pastoral",
      fallbackMessage: "Não foi possível confirmar a atribuição.",
      signal,
    },
  );
}

export async function setPastoralConferencePending(
  accountId: string,
  declarationId: string,
  input: {
    cycleId: string;
    submissionId: string;
    expectedStateRevision: number;
    expectedAssignmentRevision: number;
    status: PendingConferenceStatus;
  },
  signal?: AbortSignal,
): Promise<PendingConferenceResult> {
  return requestJson(
    accountId,
    `/api/recadastro/pastoral/declarations/${encodeURIComponent(declarationId)}/pending`,
    {
      method: "POST",
      body: input,
      domain: "pastoral",
      fallbackMessage: "Não foi possível atualizar o andamento da conferência.",
      signal,
    },
  );
}

export async function searchRolPersons(
  accountId: string,
  search: string,
  page: number,
  signal?: AbortSignal,
): Promise<RolPersonSearchPage> {
  const params = new URLSearchParams({
    search: search.trim(),
    page: String(page),
    pageSize: "25",
  });
  return requestJson(accountId, `/api/recadastro/pastoral/persons?${params.toString()}`, {
    domain: "pastoral",
    fallbackMessage: "Não foi possível consultar o rol de Pessoas.",
    signal,
  });
}

export async function createInstitutionalPerson(
  accountId: string,
  input: { operationId: string; fullName: string; birthDate: string | null },
  signal?: AbortSignal,
): Promise<CreatePersonResult> {
  return requestJson(accountId, "/api/recadastro/pastoral/persons", {
    method: "POST",
    body: input,
    domain: "pastoral",
    fallbackMessage: "Não foi possível criar a Pessoa institucional.",
    signal,
  });
}

export async function updateInstitutionalPersonMembership(
  accountId: string,
  personId: string,
  membershipStatus: MembershipStatus,
  expectedRevision: number,
  signal?: AbortSignal,
): Promise<{ personId: string; membershipStatus: MembershipStatus }> {
  return requestJson(
    accountId,
    `/api/recadastro/pastoral/persons/${encodeURIComponent(personId)}/membership`,
    {
      method: "PATCH",
      body: { membershipStatus, expectedRevision },
      domain: "pastoral",
      fallbackMessage: "Não foi possível atualizar a situação institucional.",
      signal,
    },
  );
}

export async function fetchCandidateSnapshot(
  accountId: string,
  context: {
    declarationId: string;
    cycleId: string;
    submissionId: string;
    stateRevision: number;
    assignmentRevision: number;
    personId: string;
  },
  signal?: AbortSignal,
): Promise<CandidateSnapshot> {
  return requestJson(
    accountId,
    `/api/recadastro/pastoral/declarations/${encodeURIComponent(context.declarationId)}/snapshot`,
    {
      method: "POST",
      body: {
        cycleId: context.cycleId,
        submissionId: context.submissionId,
        expectedStateRevision: context.stateRevision,
        expectedAssignmentRevision: context.assignmentRevision,
        personId: context.personId,
      },
      domain: "pastoral",
      fallbackMessage: "Não foi possível examinar a ficha institucional.",
      signal,
    },
  );
}

export function snapshotMatches(
  snapshot: CandidateSnapshot,
  context: {
    declarationId: string;
    cycleId: string;
    submissionId: string;
    stateRevision: number;
    assignmentRevision: number;
    personId: string;
  },
  now = Date.now(),
): boolean {
  return (
    snapshot.declarationId === context.declarationId &&
    snapshot.cycleId === context.cycleId &&
    snapshot.submissionId === context.submissionId &&
    snapshot.stateRevision === context.stateRevision &&
    snapshot.assignmentRevision === context.assignmentRevision &&
    snapshot.personId === context.personId &&
    Date.parse(snapshot.expiresAt) > now
  );
}

export async function concludeAdultConference(
  accountId: string,
  command: DecisionCommand,
  signal?: AbortSignal,
): Promise<DecisionResult> {
  if (
    !Number.isFinite(Date.parse(command.expiresAt)) ||
    Date.parse(command.expiresAt) <= Date.now()
  ) {
    throw new PastoralConflictError(
      "A ficha examinada expirou. Examine novamente antes de concluir.",
    );
  }
  return sendAdultConferenceDecision(accountId, command, signal);
}

export async function sendAdultConferenceDecision(
  accountId: string,
  command: DecisionCommand,
  signal?: AbortSignal,
): Promise<DecisionResult> {
  return requestJson(
    accountId,
    `/api/recadastro/pastoral/declarations/${encodeURIComponent(command.declarationId)}/conclude`,
    {
      method: "POST",
      body: {
        cycleId: command.cycleId,
        submissionId: command.submissionId,
        expectedStateRevision: command.stateRevision,
        expectedAssignmentRevision: command.assignmentRevision,
        personId: command.personId,
        result: command.result,
        identityMethod: command.identityMethod,
        exceptions: command.exceptions,
        linkAccount: command.linkAccount,
        examinedToken: command.examinedToken,
      },
      domain: "pastoral",
      fallbackMessage:
        "O resultado da conclusão é incerto. Releia o estado antes de tentar novamente.",
      signal,
    },
  );
}

export async function fetchConferenceState(
  accountId: string,
  declarationId: string,
  closedCycleId: string,
  signal?: AbortSignal,
): Promise<ConferenceState> {
  return requestJson(
    accountId,
    `/api/recadastro/pastoral/declarations/${encodeURIComponent(declarationId)}/state?closedCycleId=${encodeURIComponent(closedCycleId)}`,
    {
      domain: "pastoral",
      fallbackMessage: "Não foi possível reler o estado da conferência.",
      signal,
    },
  );
}

export async function fetchClosedHistory(
  accountId: string,
  page: number,
  search: string,
  signal?: AbortSignal,
): Promise<ClosedHistoryPage> {
  const params = new URLSearchParams({
    page: String(page),
    pageSize: "25",
    search: search.trim(),
  });
  return requestJson(accountId, `/api/recadastro/pastoral/history?${params.toString()}`, {
    domain: "pastoral",
    fallbackMessage: "Não foi possível consultar o histórico fechado.",
    signal,
  });
}

export async function reopenAdultConference(
  accountId: string,
  declarationId: string,
  closedCycleId: string,
  expectedStateRevision: number,
  signal?: AbortSignal,
): Promise<ReopenResult> {
  return requestJson(
    accountId,
    `/api/recadastro/pastoral/declarations/${encodeURIComponent(declarationId)}/reopen`,
    {
      method: "POST",
      body: { closedCycleId, expectedStateRevision },
      domain: "pastoral",
      fallbackMessage:
        "O resultado da reabertura é incerto. Releia o estado antes de tentar novamente.",
      signal,
    },
  );
}
