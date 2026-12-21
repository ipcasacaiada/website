import { Link } from "@tanstack/react-router";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/contexts/AuthContext";
import {
  getMyAdultRecadastro,
  RecadastroAccessDeniedError,
  RecadastroConflictError,
  RecadastroUnauthenticatedError,
  saveMyAdultRecadastroDraft,
  submitMyAdultRecadastro,
} from "./api";
import { RecadastroDraftAge } from "./RecadastroDraftAge";
import {
  emptyAdultRecadastroForm,
  maritalOptions,
  sexOptions,
  type AdultConferenceStatus,
  type AdultRecadastro,
  type AdultRecadastroDraft,
  type AdultRecadastroForm,
} from "./types";
import {
  formatDateTimeBr,
  formatShortDateBr,
  toAdultRecadastroForm,
  validateAdultRecadastroForm,
} from "./validation";

type ViewState =
  | { status: "loading" }
  | { status: "ready"; data: AdultRecadastro | null }
  | { status: "denied" }
  | { status: "unauthenticated" }
  | { status: "error"; message: string };

const selectClass =
  "mt-1 h-10 w-full rounded-md border border-input bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

const conferenceTitles: Record<AdultConferenceStatus, string> = {
  aguardando_conferencia: "Aguardando conferência por pastor/presbítero",
  duvida_pendente: "Dúvida pendente na conferência",
  ajuste_solicitado: "Ajuste solicitado na conferência",
  fechado_como_membro: "Conferência encerrada · registro como membro",
  fechado_nao_efetivado: "Conferência encerrada · registro não efetivado",
};

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <SiteHeader />
      <main className="mx-auto max-w-4xl px-4 py-8 md:px-8 md:py-12">
        <Link to="/dashboard" className="text-sm font-semibold text-accent hover:underline">
          ← Voltar ao portal
        </Link>
        <header className="mt-5 border-b border-border pb-5">
          <p className="text-xs font-semibold uppercase tracking-wide text-accent">
            Portal IPCC · declaração própria
          </p>
          <h1 className="mt-2 font-serif text-2xl font-bold text-primary md:text-3xl">
            Recadastramento individual de adulto
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Você pode salvar e retomar seus dados. O envio é provisório e ficará aguardando
            conferência por pastor ou presbítero; não confirma membresia nem altera sua situação no
            rol.
          </p>
        </header>
        <div className="py-6">{children}</div>
      </main>
      <SiteFooter />
    </div>
  );
}

function GateMessage({
  title,
  text,
  action,
}: {
  title: string;
  text: string;
  action?: React.ReactNode;
}) {
  return (
    <div role="alert" className="rounded-lg border border-border bg-card p-6">
      <h2 className="font-serif text-xl font-bold text-primary">{title}</h2>
      <p className="mt-2 text-sm text-muted-foreground">{text}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        {label}
      </dt>
      <dd className="mt-1 break-words text-sm text-foreground">{value}</dd>
    </div>
  );
}

function DraftSummary({ draft }: { draft: AdultRecadastroDraft }) {
  return (
    <dl className="grid gap-4 sm:grid-cols-2">
      <Detail label="Nome" value={draft.fullName} />
      <Detail label="Nascimento" value={formatShortDateBr(draft.birthDate)} />
      <Detail label="Sexo" value={draft.sex ?? "Não informado"} />
      <Detail label="CPF" value={draft.cpf ? "Informado" : "Não informado (opcional)"} />
      <Detail
        label="Celular"
        value={draft.noPhone ? "Declarou não possuir" : (draft.mobile ?? "Não informado")}
      />
      <Detail label="Estado civil" value={draft.maritalStatus ?? "Não informado"} />
      <Detail label="Endereço" value={draft.fullAddress ?? "Não informado (opcional)"} />
      <Detail
        label="Quantidade de filhos"
        value={
          draft.childrenCount === null ? "Não informado (opcional)" : String(draft.childrenCount)
        }
      />
    </dl>
  );
}

function FormField({
  label,
  id,
  error,
  children,
}: {
  label: string;
  id: string;
  error?: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <Label htmlFor={id}>{label}</Label>
      {children}
      {error && (
        <p id={`${id}-error`} role="alert" className="mt-1 text-xs text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}

function sameOwnSnapshot(left: AdultRecadastro | null, right: AdultRecadastro | null): boolean {
  if (left === null || right === null) return left === right;
  return (
    left.id === right.id &&
    left.draftRevision === right.draftRevision &&
    left.stage === right.stage &&
    left.latestSubmission?.id === right.latestSubmission?.id &&
    JSON.stringify(left.draft) === JSON.stringify(right.draft)
  );
}

export function AdultRecadastroPage() {
  const { user, profile, loading, refreshSession } = useAuth();

  if (loading) {
    return (
      <Shell>
        <p role="status">Verificando sua conta...</p>
      </Shell>
    );
  }

  if (!user) {
    return (
      <Shell>
        <GateMessage
          title="Sessão encerrada"
          text="Entre novamente para preencher ou acompanhar seu recadastro."
          action={
            <Button asChild variant="outline">
              <Link to="/login">Ir para o login</Link>
            </Button>
          }
        />
      </Shell>
    );
  }

  if (profile && !profile.active) {
    return (
      <Shell>
        <GateMessage
          title="Acesso indisponível"
          text="Sua conta precisa estar ativa para acessar este recadastro."
        />
      </Shell>
    );
  }

  return (
    <Shell>
      <AdultRecadastroContent
        key={user.id}
        accountId={user.id}
        onSessionExpired={() => void refreshSession()}
      />
    </Shell>
  );
}

function AdultRecadastroContent({
  accountId,
  onSessionExpired,
}: {
  accountId: string;
  onSessionExpired: () => void;
}) {
  const [view, setView] = useState<ViewState>({ status: "loading" });
  const [form, setForm] = useState<AdultRecadastroForm>(emptyAdultRecadastroForm);
  const [errors, setErrors] = useState<Partial<Record<keyof AdultRecadastroForm, string>>>({});
  const [reviewDraft, setReviewDraft] = useState<AdultRecadastroDraft | null>(null);
  const [editing, setEditing] = useState(true);
  const [busy, setBusy] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [conflict, setConflict] = useState(false);
  const [notice, setNotice] = useState("");
  const [retry, setRetry] = useState(0);

  const actionController = useRef<AbortController | null>(null);
  const readController = useRef<AbortController | null>(null);
  const readSequence = useRef(0);
  const viewRef = useRef<ViewState>({ status: "loading" });
  const refreshingRef = useRef(false);
  const mounted = useRef(false);
  const onSessionExpiredRef = useRef(onSessionExpired);
  onSessionExpiredRef.current = onSessionExpired;

  const focusAfterTransition = useRef<"review" | "edit" | "invalid" | null>(null);
  const formElement = useRef<HTMLFormElement>(null);
  const reviewHeading = useRef<HTMLHeadingElement>(null);
  const nameInput = useRef<HTMLInputElement>(null);

  useLayoutEffect(() => {
    const destination = focusAfterTransition.current;
    focusAfterTransition.current = null;
    if (!destination) return;
    if (destination === "invalid") {
      formElement.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
      return;
    }
    const target = destination === "review" ? reviewHeading.current : nameInput.current;
    target?.focus();
  });

  function commitView(next: ViewState) {
    viewRef.current = next;
    setView(next);
  }

  function stopAction() {
    actionController.current?.abort();
    actionController.current = null;
    setBusy(false);
  }

  function readOwn(mode: "load" | "refresh") {
    if (mode === "refresh" && viewRef.current.status !== "ready") return;
    readController.current?.abort();
    const controller = new AbortController();
    const sequence = ++readSequence.current;
    readController.current = controller;

    if (mode === "load") {
      stopAction();
      commitView({ status: "loading" });
      setNotice("");
      setConflict(false);
    } else {
      stopAction();
      refreshingRef.current = true;
      setRefreshing(true);
    }

    void getMyAdultRecadastro(accountId, controller.signal)
      .then((data) => {
        if (controller.signal.aborted || sequence !== readSequence.current || !mounted.current) {
          return;
        }
        if (mode === "refresh" && viewRef.current.status === "ready") {
          const current = viewRef.current.data;
          const previousCycle = current?.conference?.cycleId;
          const nextCycle = data?.conference?.cycleId;
          const isClosed = data?.conference?.canSaveSubmit === false;
          if (isClosed || (previousCycle && nextCycle && previousCycle !== nextCycle)) {
            commitView({ status: "ready", data });
            setForm(data ? toAdultRecadastroForm(data.draft) : emptyAdultRecadastroForm);
            setReviewDraft(null);
            setEditing(false);
            setConflict(false);
            setErrors({});
            setNotice(
              isClosed
                ? "A conferência foi encerrada. Novas correções dependem de reabertura pastoral."
                : "Conferência reaberta. Confira os dados antes de uma nova correção ou envio.",
            );
          } else if (!sameOwnSnapshot(current, data)) {
            commitView({ status: "ready", data });
            setConflict(true);
            setNotice(
              "O recadastro mudou em outra sessão. Recarregue os dados antes de continuar.",
            );
          } else {
            commitView({ status: "ready", data });
          }
          return;
        }
        commitView({ status: "ready", data });
        setForm(data ? toAdultRecadastroForm(data.draft) : emptyAdultRecadastroForm);
        setEditing(data?.stage !== "submitted");
        setReviewDraft(null);
        setErrors({});
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted || sequence !== readSequence.current || !mounted.current) {
          return;
        }
        if (error instanceof RecadastroUnauthenticatedError) {
          commitView({ status: "unauthenticated" });
          onSessionExpiredRef.current();
        } else if (error instanceof RecadastroAccessDeniedError) {
          commitView({ status: "denied" });
        } else {
          commitView({
            status: "error",
            message: error instanceof Error ? error.message : "Falha ao carregar.",
          });
        }
      })
      .finally(() => {
        if (sequence === readSequence.current && mounted.current) {
          refreshingRef.current = false;
          setRefreshing(false);
        }
      });
  }

  const refreshHandler = useRef<() => void>(() => {});
  refreshHandler.current = () => readOwn("refresh");

  useEffect(() => {
    mounted.current = true;
    readOwn("load");
    return () => {
      mounted.current = false;
      readController.current?.abort();
      actionController.current?.abort();
    };
  }, [retry]);

  useEffect(() => {
    const onReturn = () => refreshHandler.current();
    window.addEventListener("focus", onReturn);
    window.addEventListener("pageshow", onReturn);
    return () => {
      window.removeEventListener("focus", onReturn);
      window.removeEventListener("pageshow", onReturn);
    };
  }, []);

  const data = view.status === "ready" ? view.data : null;

  function update<K extends keyof AdultRecadastroForm>(key: K, value: AdultRecadastroForm[K]) {
    setForm((current) => ({ ...current, [key]: value }));
    setErrors((current) => ({ ...current, [key]: undefined }));
    setNotice("");
  }

  function updateNoPhone(noPhone: boolean) {
    update("noPhone", noPhone);
    if (errors.mobile) {
      const { errors: nextErrors } = validateAdultRecadastroForm({ ...form, noPhone }, true);
      setErrors((current) => ({ ...current, mobile: nextErrors.mobile }));
    }
  }

  function reload() {
    stopAction();
    setRetry((current) => current + 1);
  }

  function validateForAction(action: "save" | "review" | "submit") {
    const { errors: fieldErrors, payload } = validateAdultRecadastroForm(form, action !== "save");
    setErrors(fieldErrors);
    if (!payload) {
      focusAfterTransition.current = "invalid";
      setReviewDraft(null);
      setNotice(
        action === "review"
          ? "Confira os campos destacados antes de revisar o envio."
          : "Confira os campos destacados.",
      );
    }
    return payload;
  }

  async function perform(action: "save" | "submit") {
    if (
      viewRef.current.status !== "ready" ||
      busy ||
      conflict ||
      refreshingRef.current ||
      actionController.current ||
      viewRef.current.data?.conference?.canSaveSubmit === false
    ) {
      return;
    }

    const payload = validateForAction(action);
    if (!payload) return;

    const controller = new AbortController();
    actionController.current = controller;
    setBusy(true);
    setNotice("");

    try {
      const expected = data?.draftRevision ?? 0;
      const saved = await saveMyAdultRecadastroDraft(
        accountId,
        payload,
        expected,
        controller.signal,
      );
      if (controller.signal.aborted || !mounted.current) return;

      if (saved.conference?.canSaveSubmit === false) {
        commitView({ status: "ready", data: saved });
        setEditing(false);
        setReviewDraft(null);
        setNotice("A conferência foi encerrada. Atualize o andamento antes de continuar.");
        return;
      }

      if (action === "save") {
        commitView({ status: "ready", data: saved });
        setForm(toAdultRecadastroForm(saved.draft));
        setNotice(
          data && saved.draftRevision === data.draftRevision
            ? "Nenhuma alteração nova para salvar."
            : saved.stage === "revision_draft"
              ? "Correção salva. O envio anterior permanece em conferência."
              : "Rascunho salvo.",
        );
        return;
      }

      commitView({ status: "ready", data: saved });
      setForm(toAdultRecadastroForm(saved.draft));
      setReviewDraft(saved.draft);

      const submitted = await submitMyAdultRecadastro(
        accountId,
        saved.draftRevision,
        controller.signal,
      );
      if (controller.signal.aborted || !mounted.current) return;

      commitView({ status: "ready", data: submitted });
      setForm(toAdultRecadastroForm(submitted.draft));
      setReviewDraft(null);
      setEditing(false);
      setNotice(
        submitted.latestSubmission?.id === data?.latestSubmission?.id
          ? "Nenhuma alteração nova foi enviada; a versão anterior permanece em conferência."
          : "Declaração enviada para conferência por pastor ou presbítero.",
      );
    } catch (error) {
      if (controller.signal.aborted || !mounted.current) return;
      if (error instanceof RecadastroUnauthenticatedError) {
        commitView({ status: "unauthenticated" });
        onSessionExpiredRef.current();
      } else if (error instanceof RecadastroConflictError) {
        setConflict(true);
        setNotice(error.message);
      } else if (error instanceof RecadastroAccessDeniedError) {
        commitView({ status: "denied" });
      } else {
        setNotice(error instanceof Error ? error.message : "Não foi possível concluir a ação.");
        setReviewDraft(null);
      }
    } finally {
      if (mounted.current && !controller.signal.aborted) setBusy(false);
      if (actionController.current === controller) actionController.current = null;
    }
  }

  if (refreshing) return <p role="status">Verificando sua conta...</p>;
  if (view.status === "loading") return <p role="status">Carregando seu recadastro...</p>;
  if (view.status === "unauthenticated") {
    return (
      <GateMessage
        title="Sessão expirada"
        text="Sua sessão expirou ou foi encerrada. Entre novamente para continuar seu recadastro."
        action={
          <Button asChild variant="outline">
            <Link to="/login">Entrar novamente</Link>
          </Button>
        }
      />
    );
  }
  if (view.status === "denied") {
    return (
      <GateMessage
        title="Acesso indisponível"
        text="Sua conta não pode acessar este recadastro. Verifique o perfil e a confirmação de e-mail."
      />
    );
  }
  if (view.status === "error") {
    return (
      <GateMessage
        title="Não foi possível carregar"
        text={view.message}
        action={
          <Button type="button" variant="outline" onClick={reload}>
            Tentar novamente
          </Button>
        }
      />
    );
  }

  const submitted = data?.latestSubmission ?? null;
  const conference = data?.conference ?? null;
  const dueAt = data?.dueAt ?? null;
  const writeAllowed = !submitted || conference?.canSaveSubmit === true;
  const controlsDisabled = busy || refreshing || conflict;

  return (
    <div className="space-y-6">
      {writeAllowed && (
        <section
          aria-labelledby="adult-recadastro-help"
          className="rounded-lg border border-border bg-card px-5 py-4"
        >
          <h2 id="adult-recadastro-help" className="font-semibold text-primary">
            Precisa de ajuda para preencher?
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Um pastor ou presbítero pode orientar você e tratar correções na ficha institucional.
            Você revisa e envia sua declaração pela própria conta.
          </p>
        </section>
      )}

      {submitted && (
        <section className="rounded-lg border border-accent/30 bg-accent/5 p-5 md:p-6">
          <p className="text-xs font-semibold uppercase tracking-wide text-accent">
            Envio provisório
          </p>
          <h2 className="mt-1 font-serif text-xl font-bold text-primary">
            {conference ? conferenceTitles[conference.status] : "Andamento indisponível"}
          </h2>
          <p className="mt-2 text-sm text-muted-foreground">
            Versão enviada {submitted.submissionNumber} · Enviada em{" "}
            {formatDateTimeBr(submitted.submittedAt)}. Primeiro envio:{" "}
            {formatDateTimeBr(data?.firstSubmittedAt ?? null)}. Esta tela mostra somente o andamento
            da declaração própria.
          </p>
          {dueAt && (
            <p className="mt-2 text-sm text-muted-foreground">
              {conference?.canSaveSubmit === false
                ? "Prazo informativo de referência da conferência (60 dias desde o primeiro envio):"
                : "Prazo informativo da conferência (60 dias desde o primeiro envio):"}{" "}
              <time dateTime={dueAt}>{formatDateTimeBr(dueAt)}</time>
            </p>
          )}
          {conference?.canSaveSubmit === false && (
            <p className="mt-3 rounded-md bg-background p-3 text-sm">
              A conferência foi encerrada em {formatDateTimeBr(conference.decidedAt)}. A situação
              exibida não confirma identidade, vínculo de conta ou acesso aos recursos de membros
              por si só. Uma nova correção depende de reabertura pastoral. Consulte{" "}
              <Link to="/dashboard/meus-dados" className="font-semibold text-accent underline">
                Meus Dados
              </Link>{" "}
              para ver a ficha oficial vinculada.
            </p>
          )}
          {conference?.status === "duvida_pendente" && (
            <p className="mt-3 rounded-md bg-background p-3 text-sm">
              Há uma dúvida pendente na conferência. Confira o andamento antes de corrigir ou
              reenviar sua declaração.
            </p>
          )}
          {conference?.status === "ajuste_solicitado" && (
            <p className="mt-3 rounded-md bg-background p-3 text-sm">
              Foi solicitado um ajuste. Você pode revisar e reenviar sua declaração própria.
            </p>
          )}
          {data?.stage === "revision_draft" && (
            <p className="mt-3 rounded-md bg-background p-3 text-sm">
              Há uma correção em rascunho. O último envio acima continua sendo a versão em
              conferência.
            </p>
          )}
          <details className="mt-4">
            <summary className="cursor-pointer text-sm font-semibold text-accent">
              Ver resumo da última versão enviada
            </summary>
            <div className="mt-4">
              <DraftSummary draft={submitted.payload} />
            </div>
          </details>
          {!writeAllowed && (
            <Button
              type="button"
              variant="outline"
              className="mt-5"
              disabled={refreshing}
              onClick={() => readOwn("refresh")}
            >
              {refreshing ? "Atualizando..." : "Atualizar andamento"}
            </Button>
          )}
          {writeAllowed && !editing && (
            <Button
              type="button"
              variant="outline"
              className="mt-5"
              disabled={refreshing || conflict}
              onClick={() => setEditing(true)}
            >
              Criar correção
            </Button>
          )}
        </section>
      )}

      {data &&
        (data.stage === "draft" || data.stage === "revision_draft") &&
        !refreshing &&
        !conflict && <RecadastroDraftAge lastSavedAt={data.lastUserEditAt} />}

      {notice && (
        <p role="status" className="rounded-md border border-border bg-card p-3 text-sm">
          {notice}
        </p>
      )}

      {conflict && (
        <div role="alert" className="rounded-md border border-destructive/40 bg-card p-4 text-sm">
          O rascunho mudou em outra sessão. Nenhum dado local será enviado até você recarregar.
          <Button type="button" variant="outline" className="mt-3 block" onClick={reload}>
            Recarregar dados
          </Button>
        </div>
      )}

      {editing && writeAllowed && !reviewDraft && (
        <section className="rounded-lg border border-border bg-card p-5 md:p-6">
          <h2 className="font-serif text-xl font-bold text-primary">
            {data?.stage === "revision_draft" || submitted
              ? "Corrigir meus dados"
              : data
                ? "Meu rascunho"
                : "Começar recadastro"}
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Nome é necessário para salvar. Nascimento, sexo, estado civil e celular (ou declaração
            de ausência) são necessários para enviar. CPF, endereço e filhos são opcionais. Envio de
            foto e declarações de menores entram em etapas seguintes.
          </p>
          <form
            ref={formElement}
            className="mt-6 space-y-5"
            onSubmit={(event) => {
              event.preventDefault();
              void perform("save");
            }}
            noValidate
          >
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
              <FormField id="rec-full-name" label="Nome completo *" error={errors.fullName}>
                <Input
                  id="rec-full-name"
                  ref={nameInput}
                  disabled={busy || refreshing}
                  className="mt-1"
                  value={form.fullName}
                  maxLength={255}
                  onChange={(event) => update("fullName", event.target.value)}
                  aria-invalid={Boolean(errors.fullName)}
                  aria-describedby={errors.fullName ? "rec-full-name-error" : undefined}
                />
              </FormField>

              <FormField
                id="rec-birth"
                label="Nascimento (obrigatório para enviar)"
                error={errors.birthDate}
              >
                <Input
                  id="rec-birth"
                  disabled={busy || refreshing}
                  className="mt-1"
                  type="date"
                  value={form.birthDate}
                  onChange={(event) => update("birthDate", event.target.value)}
                  aria-invalid={Boolean(errors.birthDate)}
                  aria-describedby={errors.birthDate ? "rec-birth-error" : undefined}
                />
              </FormField>

              <FormField id="rec-sex" label="Sexo (obrigatório para enviar)" error={errors.sex}>
                <select
                  id="rec-sex"
                  disabled={busy || refreshing}
                  className={selectClass}
                  value={form.sex}
                  onChange={(event) =>
                    update("sex", event.target.value as AdultRecadastroForm["sex"])
                  }
                  aria-invalid={Boolean(errors.sex)}
                  aria-describedby={errors.sex ? "rec-sex-error" : undefined}
                >
                  <option value="">Selecione</option>
                  {sexOptions.map((option) => (
                    <option key={option} value={option}>
                      {option}
                    </option>
                  ))}
                </select>
              </FormField>

              <FormField id="rec-cpf" label="CPF (opcional)" error={errors.cpf}>
                <Input
                  id="rec-cpf"
                  disabled={busy || refreshing}
                  className="mt-1"
                  inputMode="numeric"
                  autoComplete="off"
                  value={form.cpf}
                  onChange={(event) => update("cpf", event.target.value)}
                  aria-invalid={Boolean(errors.cpf)}
                  aria-describedby={errors.cpf ? "rec-cpf-error" : undefined}
                />
              </FormField>

              <FormField
                id="rec-mobile"
                label="Celular brasileiro com DDD (obrigatório para enviar)"
                error={errors.mobile}
              >
                <Input
                  id="rec-mobile"
                  disabled={busy || refreshing}
                  className="mt-1"
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel-national"
                  value={form.mobile}
                  onChange={(event) => update("mobile", event.target.value)}
                  aria-invalid={Boolean(errors.mobile)}
                  aria-describedby={errors.mobile ? "rec-mobile-error" : undefined}
                />
              </FormField>

              <div className="flex items-start gap-2 pt-1 sm:pt-7">
                <input
                  id="rec-no-phone"
                  disabled={busy || refreshing}
                  type="checkbox"
                  checked={form.noPhone}
                  onChange={(event) => updateNoPhone(event.target.checked)}
                  className="mt-1 h-4 w-4 accent-accent"
                />
                <Label htmlFor="rec-no-phone" className="leading-5">
                  Declaro que não possuo celular
                </Label>
              </div>

              <FormField
                id="rec-marital"
                label="Estado civil (obrigatório para enviar)"
                error={errors.maritalStatus}
              >
                <select
                  id="rec-marital"
                  disabled={busy || refreshing}
                  className={selectClass}
                  value={form.maritalStatus}
                  onChange={(event) =>
                    update(
                      "maritalStatus",
                      event.target.value as AdultRecadastroForm["maritalStatus"],
                    )
                  }
                  aria-invalid={Boolean(errors.maritalStatus)}
                  aria-describedby={errors.maritalStatus ? "rec-marital-error" : undefined}
                >
                  <option value="">Selecione</option>
                  {maritalOptions.map((option) => (
                    <option key={option} value={option}>
                      {option}
                    </option>
                  ))}
                </select>
              </FormField>

              <FormField
                id="rec-children"
                label="Quantidade de filhos (opcional)"
                error={errors.childrenCount}
              >
                <Input
                  id="rec-children"
                  disabled={busy || refreshing}
                  className="mt-1"
                  type="number"
                  min="0"
                  step="1"
                  inputMode="numeric"
                  value={form.childrenCount}
                  onChange={(event) => update("childrenCount", event.target.value)}
                  aria-invalid={Boolean(errors.childrenCount)}
                  aria-describedby={errors.childrenCount ? "rec-children-error" : undefined}
                />
              </FormField>
            </div>

            <FormField
              id="rec-address"
              label="Endereço completo (opcional)"
              error={errors.fullAddress}
            >
              <Textarea
                id="rec-address"
                disabled={busy || refreshing}
                className="mt-1"
                value={form.fullAddress}
                maxLength={500}
                onChange={(event) => update("fullAddress", event.target.value)}
                aria-invalid={Boolean(errors.fullAddress)}
                aria-describedby={errors.fullAddress ? "rec-address-error" : undefined}
              />
            </FormField>

            <div className="flex flex-col gap-3 border-t border-border pt-5 sm:flex-row sm:flex-wrap">
              <Button type="submit" variant="outline" disabled={controlsDisabled}>
                {busy ? "Salvando..." : "Salvar rascunho"}
              </Button>
              <Button
                type="button"
                disabled={controlsDisabled}
                onClick={() => {
                  const payload = validateForAction("review");
                  if (!payload) return;
                  focusAfterTransition.current = "review";
                  setReviewDraft(payload);
                  setNotice("");
                }}
              >
                Revisar envio
              </Button>
              {submitted && (
                <Button
                  type="button"
                  variant="ghost"
                  disabled={busy || refreshing}
                  onClick={() => {
                    setEditing(false);
                    setReviewDraft(null);
                    if (data) setForm(toAdultRecadastroForm(data.draft));
                  }}
                >
                  Voltar ao andamento
                </Button>
              )}
            </div>
          </form>
        </section>
      )}

      {editing && writeAllowed && reviewDraft && (
        <section className="rounded-lg border border-border bg-card p-5 md:p-6">
          <p className="text-xs font-semibold uppercase tracking-wide text-accent">Revisão</p>
          <h2
            ref={reviewHeading}
            tabIndex={-1}
            className="mt-1 font-serif text-xl font-bold text-primary"
          >
            Confira antes de enviar
          </h2>
          <p className="mt-2 text-sm text-muted-foreground">
            O envio continuará provisório até a conferência institucional.
          </p>
          <div className="mt-6">
            <DraftSummary draft={reviewDraft} />
          </div>
          <div className="mt-6 flex flex-col gap-3 border-t border-border pt-5 sm:flex-row">
            <Button
              type="button"
              variant="outline"
              disabled={busy || refreshing}
              onClick={() => {
                focusAfterTransition.current = "edit";
                setReviewDraft(null);
              }}
            >
              Voltar e editar
            </Button>
            <Button
              type="button"
              disabled={controlsDisabled}
              onClick={() => void perform("submit")}
            >
              {busy
                ? "Enviando..."
                : submitted
                  ? "Reenviar correção"
                  : "Confirmar envio provisório"}
            </Button>
          </div>
        </section>
      )}
    </div>
  );
}
