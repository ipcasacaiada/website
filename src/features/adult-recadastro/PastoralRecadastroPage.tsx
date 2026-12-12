import { Link } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAuth } from "@/contexts/AuthContext";
import {
  AdultConferencePanel,
  ClosedConferenceHistory,
  type ConferenceChangeNotice,
} from "./AdultConferencePanel";
import {
  assignPastoralDeclaration,
  createInstitutionalPerson,
  fetchCompletePastoralAssignees,
  fetchPastoralAccess,
  fetchPastoralDetail,
  fetchPastoralQueue,
  PastoralAccessDeniedError,
  PastoralConflictError,
  PastoralNotFoundError,
  RecadastroUnauthenticatedError,
  setPastoralConferencePending,
} from "./api";
import {
  assignmentLabels,
  type AssignmentFilter,
  type PastoralAssignee,
  type PastoralDetail,
  type PastoralQueuePage,
  type PendingConferenceStatus,
} from "./types";
import { classifyPastoralAssigneeChoice, formatDateTimeBr, formatShortDateBr } from "./validation";

const selectClass =
  "mt-1 h-9 w-full rounded-md border border-input bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

const conferenceLabels: Record<PendingConferenceStatus, string> = {
  aguardando_conferencia: "Aguardando conferência",
  duvida_pendente: "Dúvida pendente",
  ajuste_solicitado: "Ajuste solicitado",
};

const assigneeRoleLabels = { pastor: "Pastor", elder: "Presbítero" } as const;

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <SiteHeader />
      <main className="mx-auto max-w-7xl px-4 py-8 md:px-8">
        <Link to="/dashboard" className="text-sm font-semibold text-accent hover:underline">
          ← Voltar ao portal
        </Link>
        <header className="mt-5 border-b border-border pb-5">
          <p className="text-xs font-semibold uppercase tracking-wide text-accent">
            Portal IPCC · consulta pastoral restrita
          </p>
          <h1 className="mt-1 font-serif text-2xl font-bold text-primary md:text-3xl">
            Declarações enviadas
          </h1>
          <p className="mt-2 max-w-3xl text-sm text-muted-foreground">
            A fila reúne conferências em aberto e mostra o andamento dos envios. Os dados declarados
            não confirmam identidade ou membresia.
          </p>
        </header>
        <div className="mt-5">{children}</div>
      </main>
      <SiteFooter />
    </div>
  );
}

function Denied() {
  return (
    <div role="alert" className="rounded-lg border border-border bg-card p-6 text-center">
      <h2 className="font-serif text-xl font-bold text-primary">Acesso restrito</h2>
      <p className="mt-2 text-sm text-muted-foreground">
        A consulta exige perfil ativo e papel global de pastor ou presbítero ativo.
      </p>
    </div>
  );
}

function SessionExpired() {
  return (
    <div role="alert" className="rounded-lg border border-border bg-card p-6 text-center">
      <h2 className="font-serif text-xl font-bold text-primary">Sessão expirada</h2>
      <p className="mt-2 text-sm text-muted-foreground">
        Sua sessão expirou ou foi encerrada. Entre novamente para acessar a conferência pastoral.
      </p>
      <Button asChild variant="outline" className="mt-4">
        <Link to="/login">Ir para o login</Link>
      </Button>
    </div>
  );
}

function Field({ label, value }: { label: string; value: string | number | null }) {
  return (
    <div className="min-w-0 rounded-md bg-muted/40 p-3">
      <dt className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        {label}
      </dt>
      <dd className="mt-1 break-words text-sm font-medium">
        {value === null || value === "" ? "Não informado" : String(value)}
      </dd>
    </div>
  );
}

export function PastoralRecadastroPage() {
  const { user, loading, refreshSession } = useAuth();
  const [accessState, setAccessState] = useState<
    | { status: "loading" }
    | { status: "allowed"; actorId: string }
    | { status: "denied" }
    | { status: "unauthenticated" }
    | { status: "error"; message: string }
  >({ status: "loading" });

  const [verifying, setVerifying] = useState(false);
  const [retry, setRetry] = useState(0);
  const userId = user?.id;
  useEffect(() => {
    if (loading) return;
    if (!userId) {
      setAccessState({ status: "unauthenticated" });
      return;
    }
    let current: AbortController;
    const accountId = userId;
    function verify() {
      current?.abort();
      current = new AbortController();
      const { signal } = current;
      setVerifying(true);
      void fetchPastoralAccess(accountId, signal)
        .then((access) => {
          if (signal.aborted) return;
          setAccessState(
            access.isPastoralReviewer && access.userId === userId
              ? { status: "allowed", actorId: access.userId }
              : { status: "denied" },
          );
        })
        .catch((error: unknown) => {
          if (signal.aborted) return;
          if (error instanceof RecadastroUnauthenticatedError) {
            setAccessState({ status: "unauthenticated" });
            void refreshSession();
          } else if (error instanceof PastoralAccessDeniedError) {
            setAccessState({ status: "denied" });
          } else {
            setAccessState({
              status: "error",
              message:
                error instanceof Error ? error.message : "Não foi possível verificar o acesso.",
            });
          }
        })
        .finally(() => {
          if (!signal.aborted) setVerifying(false);
        });
    }
    verify();
    window.addEventListener("pageshow", verify);
    window.addEventListener("focus", verify);
    return () => {
      current.abort();
      window.removeEventListener("pageshow", verify);
      window.removeEventListener("focus", verify);
    };
  }, [loading, userId, refreshSession, retry]);

  if (
    loading ||
    accessState.status === "loading" ||
    (accessState.status === "allowed" && accessState.actorId !== userId)
  ) {
    return (
      <Shell>
        <p role="status">Verificando acesso pastoral...</p>
      </Shell>
    );
  }
  if (accessState.status === "unauthenticated") {
    return (
      <Shell>
        <SessionExpired />
      </Shell>
    );
  }
  if (accessState.status === "denied") {
    return (
      <Shell>
        <Denied />
      </Shell>
    );
  }
  if (accessState.status === "error") {
    return (
      <Shell>
        <div role="alert" className="rounded-lg border border-border bg-card p-6 text-sm">
          {accessState.message}{" "}
          <button type="button" className="underline" onClick={() => setRetry((n) => n + 1)}>
            Tentar novamente
          </button>
        </div>
      </Shell>
    );
  }

  return (
    <Shell>
      {verifying && <p role="status">Verificando acesso pastoral...</p>}
      <div hidden={verifying}>
        <PastoralContent
          key={accessState.actorId}
          actorId={accessState.actorId}
          onDenied={() => setAccessState({ status: "denied" })}
          onUnauthenticated={() => {
            setAccessState({ status: "unauthenticated" });
            void refreshSession();
          }}
        />
      </div>
    </Shell>
  );
}

function SeparateCreatePersonPanel({
  actorId,
  disabled,
  onDenied,
  onUnauthenticated,
}: {
  actorId: string;
  disabled: boolean;
  onDenied: () => void;
  onUnauthenticated: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [fullName, setFullName] = useState("");
  const [birthDate, setBirthDate] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ kind: "status" | "error"; text: string } | null>(null);

  const attempt = useRef<{ name: string; birthDate: string | null; id: string } | null>(null);

  async function handleCreate(event: React.FormEvent) {
    event.preventDefault();
    if (busy || disabled) return;
    const trimmedName = fullName.trim();
    if (!trimmedName) {
      setNotice({ kind: "error", text: "Informe o nome completo da Pessoa." });
      return;
    }
    setBusy(true);
    setNotice(null);
    try {
      const birth = birthDate.trim() || null;
      if (
        !attempt.current ||
        attempt.current.name !== trimmedName ||
        attempt.current.birthDate !== birth
      ) {
        attempt.current = { name: trimmedName, birthDate: birth, id: crypto.randomUUID() };
      }
      const result = await createInstitutionalPerson(actorId, {
        operationId: attempt.current.id,
        fullName: trimmedName,
        birthDate: birth,
      });
      attempt.current = null;
      setFullName("");
      setBirthDate("");
      setNotice({
        kind: "status",
        text: `Pessoa criada em passo institucional separado (ID ${result.personId.slice(0, 8)}, situação "A conferir", sem vínculo de conta automático). Agora você pode buscá-la pelo nome na conferência.`,
      });
    } catch (error) {
      if (error instanceof RecadastroUnauthenticatedError) onUnauthenticated();
      else if (error instanceof PastoralAccessDeniedError) onDenied();
      else {
        setNotice({
          kind: "error",
          text: error instanceof Error ? error.message : "Não foi possível criar a Pessoa.",
        });
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <section
      className="mt-7 rounded-lg border border-border bg-card p-4"
      aria-labelledby="separate-person-create-title"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2
            id="separate-person-create-title"
            className="font-serif text-xl font-bold text-primary"
          >
            Cadastro institucional de Pessoa (passo separado)
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Caso não exista ficha correspondente no rol, a criação de uma nova Pessoa é um ato
            institucional explícito e separado da conclusão da conferência. Nasce sempre como “A
            conferir”, sem vínculo nem membresia automática.
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          disabled={disabled}
          onClick={() => setOpen((current) => !current)}
        >
          {open ? "Ocultar formulário" : "Criar Pessoa em passo separado"}
        </Button>
      </div>

      {open && (
        <form className="mt-4 grid gap-3 sm:grid-cols-3" onSubmit={(e) => void handleCreate(e)}>
          <label className="text-sm">
            Nome completo da Pessoa *
            <Input
              className="mt-1"
              value={fullName}
              maxLength={255}
              disabled={busy || disabled}
              onChange={(event) => setFullName(event.target.value)}
            />
          </label>
          <label className="text-sm">
            Nascimento (opcional)
            <Input
              className="mt-1"
              type="date"
              value={birthDate}
              disabled={busy || disabled}
              onChange={(event) => setBirthDate(event.target.value)}
            />
          </label>
          <div className="flex items-end">
            <Button type="submit" disabled={busy || disabled || !fullName.trim()}>
              {busy ? "Criando..." : "Confirmar criação de Pessoa"}
            </Button>
          </div>
        </form>
      )}

      {notice && (
        <p role={notice.kind === "error" ? "alert" : "status"} className="mt-3 text-sm">
          {notice.text}
        </p>
      )}
    </section>
  );
}

function PastoralContent({
  actorId,
  onDenied,
  onUnauthenticated,
}: {
  actorId: string;
  onDenied: () => void;
  onUnauthenticated: () => void;
}) {
  const [page, setPage] = useState(1);
  const [filter, setFilter] = useState<AssignmentFilter>("");
  const [queue, setQueue] = useState<PastoralQueuePage | null>(null);
  const [queueLoading, setQueueLoading] = useState(true);
  const [queueError, setQueueError] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<PastoralDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState("");
  const [assignees, setAssignees] = useState<PastoralAssignee[]>([]);
  const [selectedAssignee, setSelectedAssignee] = useState("");
  const [pendingTarget, setPendingTarget] = useState<PendingConferenceStatus>("ajuste_solicitado");
  const [actionBusy, setActionBusy] = useState(false);
  const [actionNotice, setActionNotice] = useState<{
    kind: "status" | "error";
    text: string;
  } | null>(null);
  const [refreshTick, setRefreshTick] = useState(0);

  const onDeniedRef = useRef(onDenied);
  const onUnauthRef = useRef(onUnauthenticated);
  onDeniedRef.current = onDenied;
  onUnauthRef.current = onUnauthenticated;

  useEffect(() => {
    const controller = new AbortController();
    setQueueLoading(true);
    setQueueError("");
    void fetchPastoralQueue(actorId, page, filter, controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) {
          setQueue(data);
          setQueueLoading(false);
        }
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        setQueueLoading(false);
        if (error instanceof RecadastroUnauthenticatedError) onUnauthRef.current();
        else if (error instanceof PastoralAccessDeniedError) onDeniedRef.current();
        else {
          setQueueError(error instanceof Error ? error.message : "Falha ao carregar fila.");
        }
      });
    return () => controller.abort();
  }, [page, filter, refreshTick]);

  useEffect(() => {
    const controller = new AbortController();
    void fetchCompletePastoralAssignees(actorId, controller.signal)
      .then((items) => {
        if (!controller.signal.aborted) setAssignees(items);
      })
      .catch(() => {
        /* ignore non-critical catalog load failure */
      });
    return () => controller.abort();
  }, [refreshTick]);

  useEffect(() => {
    if (!selectedId) {
      setDetail(null);
      setDetailError("");
      return;
    }
    const controller = new AbortController();
    setDetailLoading(true);
    setDetailError("");
    void fetchPastoralDetail(actorId, selectedId, controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) {
          setDetail(data);
          setDetailLoading(false);
        }
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        setDetailLoading(false);
        if (error instanceof RecadastroUnauthenticatedError) onUnauthRef.current();
        else if (error instanceof PastoralAccessDeniedError) onDeniedRef.current();
        else if (error instanceof PastoralNotFoundError) {
          setDetail(null);
          setDetailError(error.message);
        } else {
          setDetailError(error instanceof Error ? error.message : "Falha ao consultar envio.");
        }
      });
    return () => controller.abort();
  }, [selectedId, refreshTick]);

  const refreshAll = () => setRefreshTick((n) => n + 1);

  async function handleAssign(targetAccountId: string | null) {
    if (!detail || actionBusy) return;
    if (targetAccountId !== null) {
      const choiceStatus = classifyPastoralAssigneeChoice(assignees, targetAccountId);
      if (choiceStatus !== "available") {
        setActionNotice({
          kind: "error",
          text:
            choiceStatus === "ambiguous"
              ? "Há dois responsáveis com mesmo nome e papéis. Confirme fora do portal antes de atribuir."
              : "Responsável indisponível no catálogo.",
        });
        return;
      }
    }
    setActionBusy(true);
    setActionNotice(null);
    try {
      const res = await assignPastoralDeclaration(
        actorId,
        detail.declarationId,
        detail.assignment.revision,
        targetAccountId,
      );
      setActionNotice({
        kind: "status",
        text: res.changed
          ? targetAccountId === null
            ? "Você assumiu a responsabilidade por esta declaração."
            : "Declaração atribuída ao responsável escolhido."
          : "A atribuição já estava confirmada para este responsável.",
      });
      refreshAll();
    } catch (error) {
      if (error instanceof RecadastroUnauthenticatedError) onUnauthRef.current();
      else if (error instanceof PastoralAccessDeniedError) onDeniedRef.current();
      else {
        setActionNotice({
          kind: "error",
          text:
            error instanceof PastoralConflictError || error instanceof Error
              ? error.message
              : "Não foi possível confirmar a atribuição.",
        });
        refreshAll();
      }
    } finally {
      setActionBusy(false);
    }
  }

  async function handlePendingStatus() {
    if (!detail || actionBusy) return;
    setActionBusy(true);
    setActionNotice(null);
    try {
      const res = await setPastoralConferencePending(actorId, detail.declarationId, {
        cycleId: detail.conference.cycleId,
        submissionId: detail.submission.id,
        expectedStateRevision: detail.conference.stateRevision,
        expectedAssignmentRevision: detail.assignment.revision,
        status: pendingTarget,
      });
      setActionNotice({
        kind: "status",
        text: res.changed
          ? `Andamento atualizado para: ${conferenceLabels[res.status]}.`
          : `O andamento já está em: ${conferenceLabels[res.status]}.`,
      });
      refreshAll();
    } catch (error) {
      if (error instanceof RecadastroUnauthenticatedError) onUnauthRef.current();
      else if (error instanceof PastoralAccessDeniedError) onDeniedRef.current();
      else {
        setActionNotice({
          kind: "error",
          text:
            error instanceof Error
              ? error.message
              : "Não foi possível atualizar o andamento da conferência.",
        });
        refreshAll();
      }
    } finally {
      setActionBusy(false);
    }
  }

  function handleConferenceChanged(change: ConferenceChangeNotice) {
    if (change.kind === "confirmed") {
      setActionNotice({
        kind: "status",
        text: `Conferência concluída (${change.result.status === "fechado_como_membro" ? "como membro ativo" : "sem efetivar membresia"}).`,
      });
      setSelectedId(null);
    } else {
      setActionNotice({ kind: "error", text: change.message });
    }
    refreshAll();
  }

  const isAssignedToMe =
    detail?.assignment.state === "assigned" && detail.assignment.assignedToAccountUuid === actorId;

  return (
    <div>
      <section className="rounded-lg border border-border bg-card p-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="font-serif text-xl font-bold text-primary">Fila de conferência</h2>
            <p className="text-sm text-muted-foreground">
              Ordenada pelo primeiro envio (prazo informativo de 60 dias).
            </p>
          </div>
          <div className="flex flex-wrap items-end gap-2">
            <label className="text-sm">
              Filtro de atribuição
              <select
                className={selectClass}
                value={filter}
                onChange={(event) => {
                  setPage(1);
                  setFilter(event.target.value as AssignmentFilter);
                }}
              >
                <option value="">Todas</option>
                <option value="unassigned">Sem responsável</option>
                <option value="assigned">Atribuídas</option>
                <option value="needs_reassignment">Requer nova atribuição</option>
              </select>
            </label>
            <Button type="button" variant="outline" onClick={refreshAll}>
              Atualizar fila
            </Button>
          </div>
        </div>

        {queueLoading && (
          <p role="status" className="mt-4 text-sm">
            Carregando fila de declarações...
          </p>
        )}
        {queueError && (
          <p role="alert" className="mt-4 text-sm text-destructive">
            {queueError}
          </p>
        )}
        {!queueLoading && queue && queue.items.length === 0 && (
          <p className="mt-4 text-sm text-muted-foreground">
            Nenhuma declaração pendente de conferência neste filtro.
          </p>
        )}
        {!queueLoading && queue && queue.items.length > 0 && (
          <ul className="mt-4 grid gap-3 md:grid-cols-2">
            {queue.items.map((item) => (
              <li
                key={item.declarationId}
                className={`rounded-md border p-4 text-sm ${
                  selectedId === item.declarationId ? "border-accent bg-accent/5" : "border-border"
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="font-semibold text-foreground">
                      {item.declaredName ?? "Nome indisponível"}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Versão {item.submissionNumber} · {conferenceLabels[item.conferenceStatus]}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Atribuição: {assignmentLabels[item.assignmentState]}
                      {item.assignedToAccountUuid === actorId ? " (você)" : ""}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Prazo informativo (60d): {formatDateTimeBr(item.dueAt)}
                      {item.isOverdue ? " · Prazo excedido" : ""}
                    </p>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setSelectedId(item.declarationId);
                      setActionNotice(null);
                    }}
                  >
                    Ver envio de {item.declaredName ?? "declaração"}
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {actionNotice && (
        <p
          role={actionNotice.kind === "error" ? "alert" : "status"}
          className="mt-4 rounded-md border border-border bg-card p-3 text-sm"
        >
          {actionNotice.text}
        </p>
      )}

      {selectedId && (
        <section className="mt-6 rounded-lg border border-border bg-card p-5">
          {detailLoading && <p role="status">Carregando última versão enviada...</p>}
          {detailError && (
            <p role="alert" className="text-sm text-destructive">
              {detailError}
            </p>
          )}
          {!detailLoading && detail && (
            <div>
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border pb-4">
                <div>
                  <h2 className="font-serif text-xl font-bold text-primary">
                    Última versão enviada
                  </h2>
                  <p className="mt-1 text-sm text-muted-foreground">
                    Versão {detail.submission.submissionNumber} · Enviada em{" "}
                    {formatDateTimeBr(detail.submission.submittedAt)} · Primeiro envio:{" "}
                    {formatDateTimeBr(detail.firstSubmittedAt)}
                  </p>
                  <p className="text-sm text-muted-foreground">
                    Andamento:{" "}
                    {detail.conference.result === null
                      ? conferenceLabels[detail.conference.status as PendingConferenceStatus]
                      : detail.conference.result}
                    {" · "}Prazo informativo: {formatDateTimeBr(detail.dueAt)}
                  </p>
                </div>
                <Button type="button" variant="outline" size="sm" onClick={refreshAll}>
                  Revalidar envio
                </Button>
              </div>

              <dl className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                <Field label="Nome declarado" value={detail.submission.fields.fullName} />
                <Field
                  label="Nascimento"
                  value={formatShortDateBr(detail.submission.fields.birthDate)}
                />
                <Field label="Sexo" value={detail.submission.fields.sex} />
                <Field label="CPF" value={detail.submission.fields.cpf} />
                <Field
                  label="Celular"
                  value={
                    detail.submission.fields.noPhone
                      ? "Declarou não possuir"
                      : detail.submission.fields.mobile
                  }
                />
                <Field label="Estado civil" value={detail.submission.fields.maritalStatus} />
                <Field label="Filhos" value={detail.submission.fields.childrenCount} />
                <Field label="Endereço" value={detail.submission.fields.fullAddress} />
              </dl>

              {detail.conference.result === null && (
                <div className="mt-5 rounded-md border border-border p-4">
                  <h3 className="font-serif text-lg font-bold text-primary">
                    Atribuição e andamento
                  </h3>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {isAssignedToMe
                      ? "Você é o responsável por esta declaração."
                      : `Estado atual: ${assignmentLabels[detail.assignment.state]}.`}
                  </p>
                  <div className="mt-3 flex flex-wrap items-end gap-3">
                    {!isAssignedToMe && (
                      <Button
                        type="button"
                        disabled={actionBusy}
                        onClick={() => void handleAssign(null)}
                      >
                        Assumir para mim
                      </Button>
                    )}
                    {assignees.length > 0 && (
                      <>
                        <label className="min-w-[220px] text-sm">
                          Atribuir a outro responsável
                          <select
                            className={selectClass}
                            value={selectedAssignee}
                            disabled={actionBusy}
                            onChange={(event) => setSelectedAssignee(event.target.value)}
                          >
                            <option value="">Selecione</option>
                            {assignees.map((item) => (
                              <option key={item.accountUuid} value={item.accountUuid}>
                                {item.displayName ?? "Sem nome"} (
                                {item.roles.map((r) => assigneeRoleLabels[r]).join(" / ")})
                              </option>
                            ))}
                          </select>
                        </label>
                        <Button
                          type="button"
                          variant="outline"
                          disabled={actionBusy || !selectedAssignee}
                          onClick={() => void handleAssign(selectedAssignee)}
                        >
                          Confirmar atribuição
                        </Button>
                      </>
                    )}
                  </div>

                  {isAssignedToMe && (
                    <div className="mt-4 flex flex-wrap items-end gap-3 border-t border-border pt-4">
                      <label className="min-w-[220px] text-sm">
                        Novo andamento
                        <select
                          className={selectClass}
                          value={pendingTarget}
                          disabled={actionBusy}
                          onChange={(event) =>
                            setPendingTarget(event.target.value as PendingConferenceStatus)
                          }
                        >
                          <option value="aguardando_conferencia">Aguardando conferência</option>
                          <option value="duvida_pendente">Dúvida pendente</option>
                          <option value="ajuste_solicitado">Ajuste solicitado</option>
                        </select>
                      </label>
                      <Button
                        type="button"
                        variant="outline"
                        disabled={actionBusy}
                        onClick={() => void handlePendingStatus()}
                      >
                        Confirmar {conferenceLabels[pendingTarget].toLowerCase()}
                      </Button>
                    </div>
                  )}
                </div>
              )}

              <AdultConferencePanel
                detail={detail}
                actorId={actorId}
                disabled={actionBusy}
                onChanged={handleConferenceChanged}
                onDenied={onDenied}
                onUnauthenticated={onUnauthenticated}
              />
            </div>
          )}
        </section>
      )}

      <SeparateCreatePersonPanel
        actorId={actorId}
        disabled={actionBusy}
        onDenied={onDenied}
        onUnauthenticated={onUnauthenticated}
      />

      <ClosedConferenceHistory
        actorId={actorId}
        disabled={actionBusy}
        refreshKey={refreshTick}
        onChanged={refreshAll}
        onDenied={onDenied}
        onUnauthenticated={onUnauthenticated}
      />
    </div>
  );
}
