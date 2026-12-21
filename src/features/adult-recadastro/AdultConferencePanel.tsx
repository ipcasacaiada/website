import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  concludeAdultConference,
  fetchCandidateSnapshot,
  fetchClosedHistory,
  fetchConferenceState,
  fetchPastoralDetail,
  PastoralAccessDeniedError,
  PastoralConflictError,
  RecadastroUnauthenticatedError,
  reopenAdultConference,
  searchRolPersons,
  sendAdultConferenceDecision,
  snapshotMatches,
  updateInstitutionalPersonMembership,
} from "./api";
import {
  membershipLabels,
  type CandidateSnapshot,
  type ClosedHistoryItem,
  type ClosedHistoryPage,
  type ClosedResult,
  type DecisionField,
  type DecisionResult,
  type IdentityMethod,
  type MembershipStatus,
  type PastoralDetail,
  type RolPersonItem,
} from "./types";
import { formatDateTimeBr, formatShortDateBr } from "./validation";

const selectClass = "mt-1 h-9 w-full rounded-md border border-input bg-background px-3 text-sm";

const fields: { key: DecisionField; label: string }[] = [
  { key: "full_name", label: "Nome completo" },
  { key: "birth_date", label: "Nascimento" },
  { key: "sex", label: "Sexo" },
  { key: "cpf", label: "CPF" },
  { key: "mobile_contact", label: "Contato móvel" },
  { key: "full_address", label: "Endereço" },
  { key: "marital_status", label: "Estado civil" },
  { key: "children_count", label: "Filhos" },
];

const resultLabel: Record<ClosedResult, string> = {
  fechado_como_membro: "Concluir como membro ativo",
  fechado_nao_efetivado: "Concluir sem efetivar membresia",
};

export type ConferenceChangeNotice =
  { kind: "confirmed"; result: DecisionResult } | { kind: "recovery"; message: string };

type Notice = { kind: "status" | "error"; text: string } | null;

const show = (value: string | number | boolean | null) =>
  value === null || value === ""
    ? "Não informado"
    : typeof value === "boolean"
      ? value
        ? "Sim"
        : "Não"
      : String(value);

function fieldValues(
  detail: PastoralDetail,
  snapshot: CandidateSnapshot,
  key: DecisionField,
): [string, string] {
  const declared = detail.submission.fields;
  const person = snapshot.candidate;
  switch (key) {
    case "full_name":
      return [show(declared.fullName), show(person.fullName)];
    case "birth_date":
      return [formatShortDateBr(declared.birthDate), formatShortDateBr(person.birthDate)];
    case "sex":
      return [show(declared.sex), show(person.details.sex)];
    case "cpf":
      return [show(declared.cpf), show(person.details.cpf)];
    case "mobile_contact":
      return [
        declared.noPhone ? "Sem celular" : show(declared.mobile),
        person.details.noPhone ? "Sem celular" : show(person.details.mobile),
      ];
    case "full_address":
      return [show(declared.fullAddress), show(person.details.fullAddress)];
    case "marital_status":
      return [show(declared.maritalStatus), show(person.details.maritalStatus)];
    case "children_count":
      return [show(declared.childrenCount), show(person.details.childrenCount)];
  }
}

function declaredPresent(detail: PastoralDetail, key: DecisionField): boolean {
  const f = detail.submission.fields;
  switch (key) {
    case "full_name":
      return Boolean(f.fullName);
    case "birth_date":
      return f.birthDate !== null;
    case "sex":
      return f.sex !== null;
    case "cpf":
      return f.cpf !== null;
    case "mobile_contact":
      return true;
    case "full_address":
      return f.fullAddress !== null;
    case "marital_status":
      return f.maritalStatus !== null;
    case "children_count":
      return f.childrenCount !== null;
  }
}

function canKeepExisting(snapshot: CandidateSnapshot, key: DecisionField): boolean {
  const c = snapshot.candidate;
  if (key === "birth_date") return c.birthDate !== null;
  if (key === "sex") return c.details.sex !== null;
  if (key === "marital_status") return c.details.maritalStatus !== null;
  if (key === "mobile_contact") return c.details.noPhone !== null;
  return true;
}

export function AdultConferencePanel({
  detail,
  actorId,
  disabled,
  onChanged,
  onDenied,
  onUnauthenticated,
}: {
  detail: PastoralDetail;
  actorId: string;
  disabled: boolean;
  onChanged: (notice: ConferenceChangeNotice) => void;
  onDenied: () => void;
  onUnauthenticated: () => void;
}) {
  const [search, setSearch] = useState("");
  const [searched, setSearched] = useState("");
  const [searchPage, setSearchPage] = useState(1);
  const [people, setPeople] = useState<RolPersonItem[] | null>(null);
  const [total, setTotal] = useState(0);
  const [selected, setSelected] = useState<RolPersonItem | null>(null);
  const [snapshot, setSnapshot] = useState<CandidateSnapshot | null>(null);
  const [method, setMethod] = useState<IdentityMethod | "">("");
  const [result, setResult] = useState<ClosedResult | "">("");
  const [linkAccount, setLinkAccount] = useState(false);
  const [identityConfirmed, setIdentityConfirmed] = useState(false);
  const [exceptions, setExceptions] = useState<Partial<Record<DecisionField, string>>>({});
  const [notice, setNotice] = useState<Notice>(null);
  const [busy, setBusy] = useState(false);

  const controller = useRef<AbortController | null>(null);
  const generation = useRef(0);
  const pending = useRef(false);

  const context = `${actorId}:${detail.declarationId}:${detail.conference.cycleId}:${detail.conference.stateRevision}:${detail.submission.id}:${detail.assignment.revision}:${detail.assignment.assignedToAccountUuid}`;
  const eligible =
    detail.conference.result === null &&
    detail.assignment.state === "assigned" &&
    detail.assignment.assignedToAccountUuid === actorId;

  const contextRef = useRef(context);
  const unavailableRef = useRef(disabled || !eligible);
  contextRef.current = context;
  unavailableRef.current = disabled || !eligible;

  useEffect(
    () => () => {
      generation.current += 1;
      controller.current?.abort();
    },
    [],
  );

  useEffect(() => {
    generation.current += 1;
    controller.current?.abort();
    pending.current = false;
    setBusy(false);
    setSnapshot(null);
    setSelected(null);
    setPeople(null);
    setNotice(null);
    setMethod("");
    setResult("");
    setLinkAccount(false);
    setIdentityConfirmed(false);
    setExceptions({});
  }, [context]);

  useEffect(() => {
    if (!disabled && eligible) return;
    generation.current += 1;
    controller.current?.abort();
    pending.current = false;
    setBusy(false);
    setSnapshot((current) =>
      !eligible ? null : current ? { ...current, examinedToken: "", expiresAt: "" } : null,
    );
  }, [disabled, eligible]);

  useEffect(() => {
    if (!snapshot?.examinedToken) return;
    const remaining = Date.parse(snapshot.expiresAt) - Date.now();
    const timer = window.setTimeout(
      () => {
        setSnapshot((current) =>
          current === snapshot ? { ...current, examinedToken: "" } : current,
        );
        setNotice({
          kind: "error",
          text: "A ficha examinada expirou. Examine novamente antes de concluir.",
        });
      },
      Math.max(0, remaining),
    );
    return () => window.clearTimeout(timer);
  }, [snapshot]);

  const run = async (task: (signal: AbortSignal, isCurrent: () => boolean) => Promise<void>) => {
    if (pending.current || disabled || !eligible) return;
    pending.current = true;
    setBusy(true);
    setNotice(null);
    controller.current?.abort();
    const active = new AbortController();
    controller.current = active;
    const id = ++generation.current;
    const startedIn = context;
    const isCurrent = () =>
      !active.signal.aborted &&
      id === generation.current &&
      contextRef.current === startedIn &&
      !unavailableRef.current;

    try {
      await task(active.signal, isCurrent);
    } catch (error) {
      if (!isCurrent()) return;
      if (error instanceof RecadastroUnauthenticatedError) {
        setSnapshot(null);
        onUnauthenticated();
      } else if (error instanceof PastoralAccessDeniedError) {
        setSnapshot(null);
        onDenied();
      } else {
        setNotice({
          kind: "error",
          text: error instanceof Error ? error.message : "Não foi possível concluir a consulta.",
        });
      }
    } finally {
      if (isCurrent()) {
        pending.current = false;
        setBusy(false);
        controller.current = null;
      }
    }
  };

  const findPeople = (page: number) =>
    void run(async (signal, isCurrent) => {
      const query = search.trim();
      if (query.length < 2 || query.length > 100) {
        setNotice({
          kind: "error",
          text: "Informe ao menos duas letras do nome para consultar o rol.",
        });
        return;
      }
      const response = await searchRolPersons(actorId, query, page, signal);
      if (!isCurrent()) return;
      setPeople(response.items);
      setTotal(response.total);
      setSearchPage(page);
      setSearched(query);
      setSelected(null);
      setSnapshot(null);
      setIdentityConfirmed(false);
      setExceptions({});
    });

  const choose = (person: RolPersonItem) => {
    if (busy || disabled) return;
    setSelected(person);
    setSnapshot(null);
    setMethod("");
    setResult("");
    setLinkAccount(false);
    setIdentityConfirmed(false);
    setExceptions({});
    setNotice(null);
  };

  const examine = () =>
    void run(async (signal, isCurrent) => {
      if (!selected) return;
      const fresh = await fetchPastoralDetail(actorId, detail.declarationId, signal);
      if (!isCurrent()) return;
      if (
        fresh.conference.cycleId !== detail.conference.cycleId ||
        fresh.conference.stateRevision !== detail.conference.stateRevision ||
        fresh.submission.id !== detail.submission.id ||
        fresh.assignment.revision !== detail.assignment.revision ||
        fresh.assignment.assignedToAccountUuid !== actorId ||
        fresh.conference.result !== null
      ) {
        throw new PastoralConflictError(
          "A declaração mudou (nova versão enviada ou atribuição alterada). Atualize a consulta.",
        );
      }

      const examined = await fetchCandidateSnapshot(
        actorId,
        {
          declarationId: detail.declarationId,
          cycleId: detail.conference.cycleId,
          submissionId: detail.submission.id,
          stateRevision: detail.conference.stateRevision,
          assignmentRevision: detail.assignment.revision,
          personId: selected.personId,
        },
        signal,
      );
      if (!isCurrent()) return;
      if (snapshot && JSON.stringify(snapshot.candidate) !== JSON.stringify(examined.candidate)) {
        setIdentityConfirmed(false);
        setNotice({
          kind: "error",
          text: "A ficha institucional mudou. Compare novamente todos os campos e confirme a identidade.",
        });
      } else {
        setNotice({
          kind: "status",
          text: "Ficha institucional atualizada. Confira todos os campos e confirme a decisão.",
        });
      }
      setSnapshot(examined);
    });

  const validExceptions =
    snapshot !== null &&
    fields.every(({ key }) => {
      const reason = exceptions[key];
      return (
        reason === undefined ||
        (declaredPresent(detail, key) &&
          canKeepExisting(snapshot, key) &&
          reason.trim().length >= 1 &&
          reason.trim().length <= 500)
      );
    });

  const canSubmit =
    !disabled &&
    !busy &&
    eligible &&
    Boolean(selected) &&
    Boolean(snapshot?.examinedToken) &&
    Boolean(method) &&
    Boolean(result) &&
    identityConfirmed &&
    validExceptions &&
    snapshot !== null &&
    selected !== null &&
    snapshotMatches(snapshot, {
      declarationId: detail.declarationId,
      cycleId: detail.conference.cycleId,
      submissionId: detail.submission.id,
      stateRevision: detail.conference.stateRevision,
      assignmentRevision: detail.assignment.revision,
      personId: selected.personId,
    }) &&
    !(result === "fechado_como_membro" && snapshot.candidate.membershipStatus !== "ativo") &&
    !(result === "fechado_nao_efetivado" && Boolean(exceptions.cpf));

  const submit = () =>
    void run(async (signal, isCurrent) => {
      if (!canSubmit || !snapshot || !selected || !method || !result) return;
      const command = {
        declarationId: detail.declarationId,
        cycleId: detail.conference.cycleId,
        submissionId: detail.submission.id,
        stateRevision: detail.conference.stateRevision,
        assignmentRevision: detail.assignment.revision,
        personId: selected.personId,
        result,
        identityMethod: method,
        exceptions,
        linkAccount,
        examinedToken: snapshot.examinedToken,
        expiresAt: snapshot.expiresAt,
      };
      setSnapshot({ ...snapshot, examinedToken: "" });

      let sent = false;
      try {
        const fresh = await fetchPastoralDetail(actorId, detail.declarationId, signal);
        if (!isCurrent()) return;
        if (
          fresh.conference.cycleId !== command.cycleId ||
          fresh.conference.stateRevision !== command.stateRevision ||
          fresh.submission.id !== command.submissionId ||
          fresh.assignment.revision !== command.assignmentRevision ||
          fresh.assignment.assignedToAccountUuid !== actorId ||
          fresh.conference.result !== null
        ) {
          throw new PastoralConflictError(
            "A declaração mudou antes da conclusão. Atualize a consulta e examine a versão atual.",
          );
        }

        sent = true;
        let decided: DecisionResult;
        try {
          decided = await concludeAdultConference(actorId, command, signal);
        } catch (error) {
          if (
            !isCurrent() ||
            error instanceof RecadastroUnauthenticatedError ||
            error instanceof PastoralAccessDeniedError ||
            error instanceof PastoralConflictError
          ) {
            throw error;
          }
          // Recuperação segura: confirma estado fechado e repete exatamente o mesmo comando.
          const state = await fetchConferenceState(
            actorId,
            command.declarationId,
            command.cycleId,
            signal,
          );
          if (
            state.currentCycle.cycleId !== command.cycleId ||
            !state.requestedClosedCycle.hasDecision ||
            state.requestedClosedCycle.status !== command.result ||
            state.requestedClosedCycle.stateRevision !== command.stateRevision + 1
          ) {
            throw new PastoralConflictError();
          }
          decided = await sendAdultConferenceDecision(actorId, command, signal);
        }

        if (!isCurrent()) return;
        setNotice({
          kind: "status",
          text: `Conclusão confirmada. ${decided.cpfWithdrawalPending ? "Retirada de CPF pendente. " : ""}${
            decided.notice === "manual_required"
              ? "Aviso manual necessário."
              : decided.notice === "email_pending"
                ? "Aviso registrado no portal (e-mail pendente de despacho)."
                : "Nenhum aviso pendente."
          }`,
        });
        onChanged({ kind: "confirmed", result: decided });
      } catch (error) {
        if (!isCurrent()) return;
        if (error instanceof RecadastroUnauthenticatedError) {
          onUnauthenticated();
          return;
        }
        if (error instanceof PastoralAccessDeniedError) {
          onDenied();
          return;
        }
        if (error instanceof PastoralConflictError) {
          setNotice({ kind: "error", text: error.message });
          onChanged({ kind: "recovery", message: error.message });
          return;
        }
        setNotice({
          kind: "error",
          text: sent
            ? "Resultado incerto. Revalide o acesso e releia a conferência antes de qualquer nova ação."
            : error instanceof Error
              ? error.message
              : "Releia a declaração e examine a versão atual antes de concluir.",
        });
      }
    });

  if (detail.conference.result !== null) return null;

  return (
    <section
      className="mt-5 rounded-md border border-border p-4"
      aria-labelledby="adult-decision-title"
    >
      <h3 id="adult-decision-title" className="font-serif text-lg font-bold text-primary">
        Conferência e conclusão adulta
      </h3>
      {!eligible ? (
        <p className="mt-2 text-sm text-muted-foreground">
          Somente o responsável pastoral atual pode concluir esta declaração.
        </p>
      ) : (
        <>
          <p className="mt-2 text-sm text-muted-foreground">
            Selecione explicitamente uma Pessoa do rol (mesmo diante de homônimos), examine a ficha
            institucional atual e só então confirme a decisão. Pessoa ausente exige criação
            institucional em passo separado abaixo.
          </p>

          <div className="mt-3 flex flex-wrap items-end gap-2">
            <label className="min-w-0 flex-1 basis-[220px] text-sm">
              Buscar Pessoa pelo nome
              <input
                className={selectClass}
                value={search}
                maxLength={100}
                disabled={busy || disabled}
                onChange={(event) => setSearch(event.target.value)}
              />
            </label>
            <Button
              type="button"
              variant="outline"
              disabled={busy || disabled || search.trim().length < 2}
              onClick={() => findPeople(1)}
            >
              Buscar no rol
            </Button>
          </div>

          {people && (
            <div className="mt-3 text-sm">
              <p>
                {total
                  ? `${total} Pessoa(s) encontradas para "${searched}".`
                  : "Nenhuma Pessoa encontrada. A criação institucional é um passo separado."}
              </p>
              <ul className="mt-2 grid gap-2 sm:grid-cols-2">
                {people.map((person) => {
                  const isChosen = selected?.personId === person.personId;
                  return (
                    <li
                      key={person.personId}
                      data-person-id={person.personId}
                      className={`rounded-md border p-3 ${isChosen ? "border-accent bg-accent/5" : "border-border"}`}
                    >
                      <p className="font-semibold">{person.fullName}</p>
                      <p className="text-xs text-muted-foreground">
                        Nascimento: {formatShortDateBr(person.birthDate)}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        Situação: {membershipLabels[person.membershipStatus]} · Conta vinculada:{" "}
                        {person.hasConfirmedAccount ? "Sim" : "Não"}
                      </p>
                      <p className="font-mono text-[11px] text-muted-foreground">
                        ID: {person.personId.slice(0, 8)}
                      </p>
                      <Button
                        type="button"
                        variant={isChosen ? "default" : "outline"}
                        size="sm"
                        className="mt-2"
                        disabled={busy || disabled}
                        onClick={() => choose(person)}
                      >
                        Conferir esta Pessoa
                      </Button>
                    </li>
                  );
                })}
              </ul>
              {total > 25 && (
                <div className="mt-2 flex gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    disabled={busy || disabled || searchPage <= 1}
                    onClick={() => findPeople(searchPage - 1)}
                  >
                    Anterior
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    disabled={busy || disabled || searchPage * 25 >= total}
                    onClick={() => findPeople(searchPage + 1)}
                  >
                    Próxima
                  </Button>
                </div>
              )}
            </div>
          )}

          {selected && (
            <div className="mt-4 rounded-md border border-border bg-muted/30 p-3 text-sm">
              <p className="font-semibold">
                Pessoa selecionada: {selected.fullName} (Nascimento:{" "}
                {formatShortDateBr(selected.birthDate)} · ID {selected.personId.slice(0, 8)})
              </p>
              <Button
                type="button"
                variant="outline"
                className="mt-2"
                disabled={busy || disabled}
                onClick={examine}
              >
                Examinar ficha institucional atual
              </Button>
            </div>
          )}

          {snapshot && selected && (
            <div className="mt-4 text-sm">
              <p className="font-semibold">
                Ficha: {snapshot.candidate.fullName} ·{" "}
                {membershipLabels[snapshot.candidate.membershipStatus]}
              </p>
              <p className="text-muted-foreground">
                Conta institucional já vinculada:{" "}
                {snapshot.candidate.hasConfirmedAccount ? "Sim" : "Não"}. A declaração prevalece nos
                campos informados; exceções preservam a ficha mediante motivo.
              </p>

              <details key={snapshot.examinedToken} className="my-3 rounded-md border p-3">
                <summary className="cursor-pointer font-medium">Alterar situação no rol</summary>
                <form
                  className="mt-3 space-y-3"
                  onSubmit={(event) => {
                    event.preventDefault();
                    const status = new FormData(event.currentTarget).get("membership");
                    if (status !== "ativo" && status !== "inativo" && status !== "a_conferir")
                      return;
                    void run(async (signal, isCurrent) => {
                      try {
                        await updateInstitutionalPersonMembership(
                          actorId,
                          snapshot.personId,
                          status,
                          snapshot.candidate.institutionalRevision,
                          signal,
                        );
                      } finally {
                        if (isCurrent()) {
                          setSnapshot(null);
                          setResult("");
                          setLinkAccount(false);
                          setIdentityConfirmed(false);
                          setExceptions({});
                        }
                      }
                      if (isCurrent()) {
                        setSelected({ ...selected, membershipStatus: status });
                        setPeople(
                          (current) =>
                            current?.map((p) =>
                              p.personId === selected.personId
                                ? { ...p, membershipStatus: status }
                                : p,
                            ) ?? null,
                        );
                        setNotice({
                          kind: "status",
                          text: "Situação atualizada no rol. Examine novamente a ficha antes de concluir a declaração.",
                        });
                      }
                    });
                  }}
                >
                  <p>
                    Esta alteração vale para a ficha de {selected.fullName} (
                    {formatShortDateBr(selected.birthDate)}). A conclusão do recadastro e o vínculo
                    da conta têm confirmação própria.
                  </p>
                  <label className="block">
                    Nova situação no rol
                    <select
                      name="membership"
                      required
                      defaultValue=""
                      disabled={busy || disabled || !snapshot.examinedToken}
                      className={selectClass}
                    >
                      <option value="">Selecione a situação confirmada</option>
                      {(Object.keys(membershipLabels) as MembershipStatus[])
                        .filter((s) => s !== snapshot.candidate.membershipStatus)
                        .map((s) => (
                          <option key={s} value={s}>
                            {membershipLabels[s]}
                          </option>
                        ))}
                    </select>
                  </label>
                  <label className="block">
                    <input type="checkbox" required className="mr-2" disabled={busy || disabled} />
                    Conferi a identidade e a nova situação desta Pessoa no rol
                  </label>
                  <Button
                    type="submit"
                    variant="outline"
                    disabled={busy || disabled || !snapshot.examinedToken}
                  >
                    Confirmar alteração no rol
                  </Button>
                </form>
              </details>
              <div className="mt-3 grid gap-2">
                {fields.map(({ key, label }) => {
                  const [declared, current] = fieldValues(detail, snapshot, key);
                  const available =
                    declaredPresent(detail, key) &&
                    canKeepExisting(snapshot, key) &&
                    !(key === "cpf" && result === "fechado_nao_efetivado");
                  return (
                    <div key={key} className="rounded-md border border-border p-3">
                      <p className="font-semibold">{label}</p>
                      <p>Declaração: {declared}</p>
                      <p>Ficha: {current}</p>
                      {declaredPresent(detail, key) && (
                        <label className="mt-1 block">
                          Resolução ({label})
                          <select
                            className={selectClass}
                            value={exceptions[key] === undefined ? "declaration" : "existing"}
                            disabled={busy || disabled}
                            onChange={(event) => {
                              setExceptions((old) => {
                                const next = { ...old };
                                if (event.target.value === "declaration") delete next[key];
                                else next[key] = "";
                                return next;
                              });
                            }}
                          >
                            <option value="declaration">Aplicar declaração</option>
                            {available && <option value="existing">Manter ficha com motivo</option>}
                          </select>
                        </label>
                      )}
                      {exceptions[key] !== undefined && (
                        <label className="mt-1 block">
                          Motivo da exceção ({label})
                          <input
                            className={selectClass}
                            value={exceptions[key]}
                            maxLength={500}
                            disabled={busy || disabled}
                            onChange={(event) => {
                              setExceptions((old) => ({ ...old, [key]: event.target.value }));
                            }}
                          />
                        </label>
                      )}
                    </div>
                  );
                })}
              </div>

              <label className="mt-3 block">
                Método de conferência de identidade
                <select
                  className={selectClass}
                  value={method}
                  disabled={busy || disabled}
                  onChange={(event) => setMethod(event.target.value as IdentityMethod | "")}
                >
                  <option value="">Selecione</option>
                  <option value="personal_recognition">Reconhecimento pessoal</option>
                  <option value="document_checked">Documento conferido</option>
                  <option value="institutional_information">Informações institucionais</option>
                </select>
              </label>

              <label className="mt-3 block">
                Resultado institucional
                <select
                  className={selectClass}
                  value={result}
                  disabled={busy || disabled}
                  onChange={(event) => {
                    const nextResult = event.target.value as ClosedResult | "";
                    setResult(nextResult);
                    setExceptions((old) => {
                      const next = { ...old };
                      if (nextResult === "fechado_nao_efetivado") delete next.cpf;
                      return next;
                    });
                  }}
                >
                  <option value="">Selecione</option>
                  {snapshot.candidate.membershipStatus === "ativo" && (
                    <option value="fechado_como_membro">{resultLabel.fechado_como_membro}</option>
                  )}
                  <option value="fechado_nao_efetivado">{resultLabel.fechado_nao_efetivado}</option>
                </select>
              </label>

              <label className="mt-3 flex items-start gap-2">
                <input
                  type="checkbox"
                  checked={linkAccount}
                  disabled={busy || disabled}
                  onChange={(event) => setLinkAccount(event.target.checked)}
                  className="mt-1"
                />
                <span>
                  Confirmar vínculo da conta declarante com esta Pessoa após identidade conferida
                  (não altera nem reativa membresia)
                </span>
              </label>

              <label className="mt-3 flex items-start gap-2">
                <input
                  type="checkbox"
                  checked={identityConfirmed}
                  disabled={busy || disabled}
                  onChange={(event) => setIdentityConfirmed(event.target.checked)}
                  className="mt-1"
                />
                <span>
                  Confirmei explicitamente a identidade da Pessoa correta e comparei a versão
                  examinada da declaração com a ficha institucional
                </span>
              </label>

              {!snapshot.examinedToken && (
                <p className="mt-2 text-muted-foreground">
                  O exame expirou ou foi consumido. Examine novamente a ficha antes de concluir.
                </p>
              )}

              <Button type="button" className="mt-4" disabled={!canSubmit} onClick={submit}>
                Confirmar conclusão deste ciclo
              </Button>
            </div>
          )}

          {busy && (
            <p role="status" className="mt-3 text-sm">
              Conferindo estado e aguardando resposta...
            </p>
          )}
          {notice && (
            <p
              role={notice.kind === "error" ? "alert" : "status"}
              className="mt-3 rounded-md border border-border p-3 text-sm"
            >
              {notice.text}
            </p>
          )}
        </>
      )}
    </section>
  );
}

export function ClosedConferenceHistory({
  actorId,
  disabled,
  refreshKey,
  onChanged,
  onDenied,
  onUnauthenticated,
}: {
  actorId: string;
  disabled: boolean;
  refreshKey: number;
  onChanged: () => void;
  onDenied: () => void;
  onUnauthenticated: () => void;
}) {
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [data, setData] = useState<ClosedHistoryPage | null>(null);
  const [selected, setSelected] = useState<ClosedHistoryItem | null>(null);
  const [notice, setNotice] = useState<Notice>(null);
  const [busy, setBusy] = useState(false);
  const [retry, setRetry] = useState(0);

  const pending = useRef(false);
  const actionController = useRef<AbortController | null>(null);
  const actionGeneration = useRef(0);
  const unavailableRef = useRef(disabled);
  const deniedRef = useRef(onDenied);
  const unauthRef = useRef(onUnauthenticated);
  const changedRef = useRef(onChanged);

  unavailableRef.current = disabled;
  useEffect(() => {
    deniedRef.current = onDenied;
    unauthRef.current = onUnauthenticated;
    changedRef.current = onChanged;
  });

  useEffect(
    () => () => {
      actionGeneration.current += 1;
      actionController.current?.abort();
    },
    [],
  );

  useEffect(() => {
    if (disabled) return;
    const active = new AbortController();
    setData(null);
    void fetchClosedHistory(actorId, page, query, active.signal)
      .then((fresh) => {
        if (!active.signal.aborted && !unavailableRef.current) setData(fresh);
      })
      .catch((error: unknown) => {
        if (active.signal.aborted || unavailableRef.current) return;
        if (error instanceof RecadastroUnauthenticatedError) unauthRef.current();
        else if (error instanceof PastoralAccessDeniedError) deniedRef.current();
        else {
          setNotice({
            kind: "error",
            text: error instanceof Error ? error.message : "Falha ao consultar histórico.",
          });
        }
      });
    return () => active.abort();
  }, [page, query, retry, refreshKey, disabled]);

  const reopen = async () => {
    if (!selected || disabled || pending.current) return;
    pending.current = true;
    setBusy(true);
    setNotice(null);
    const active = new AbortController();
    actionController.current = active;
    const generation = ++actionGeneration.current;
    const isCurrent = () =>
      !active.signal.aborted && generation === actionGeneration.current && !unavailableRef.current;

    try {
      const before = await fetchConferenceState(
        actorId,
        selected.declarationId,
        selected.cycleId,
        active.signal,
      );
      if (!isCurrent()) return;
      if (
        !before.requestedClosedCycle.hasDecision ||
        before.currentCycle.cycleId !== selected.cycleId ||
        before.requestedClosedCycle.status !== selected.result ||
        before.requestedClosedCycle.stateRevision < 1
      ) {
        throw new PastoralConflictError("Este ciclo já foi reaberto ou alterado.");
      }
      const reopened = await reopenAdultConference(
        actorId,
        selected.declarationId,
        selected.cycleId,
        before.requestedClosedCycle.stateRevision,
        active.signal,
      );
      if (!isCurrent()) return;
      const after = await fetchConferenceState(
        actorId,
        selected.declarationId,
        selected.cycleId,
        active.signal,
      );
      if (!isCurrent()) return;
      if (
        after.currentCycle.cycleId !== reopened.cycleId ||
        after.currentCycle.reopenedFromCycleId !== selected.cycleId ||
        after.currentCycle.status !== "aguardando_conferencia"
      ) {
        throw new PastoralConflictError("Reabertura divergente. Atualize a fila e o histórico.");
      }
      setSelected(null);
      setRetry((value) => value + 1);
      setNotice({
        kind: "status",
        text: "Novo ciclo aberto. Consulte a fila e a declaração atualizadas.",
      });
      changedRef.current();
    } catch (error) {
      if (!isCurrent()) return;
      if (error instanceof RecadastroUnauthenticatedError) {
        setSelected(null);
        unauthRef.current();
      } else if (error instanceof PastoralAccessDeniedError) {
        setSelected(null);
        deniedRef.current();
      } else {
        setNotice({
          kind: "error",
          text:
            error instanceof Error
              ? error.message
              : "Reabertura não confirmada. Confira o ciclo atualizado.",
        });
        changedRef.current();
      }
    } finally {
      if (isCurrent()) {
        pending.current = false;
        setBusy(false);
        actionController.current = null;
      }
    }
  };

  return (
    <section
      className="mt-7 rounded-lg border border-border bg-card p-4"
      aria-labelledby="closed-history-title"
    >
      <h2 id="closed-history-title" className="font-serif text-xl font-bold text-primary">
        Histórico de conferências encerradas
      </h2>
      <p className="mt-1 text-sm text-muted-foreground">
        A reabertura cria novo ciclo; a decisão anterior permanece registrada no histórico.
      </p>
      <div className="mt-3 flex flex-wrap items-end gap-2">
        <label className="min-w-[220px] flex-1 text-sm">
          Buscar pelo nome da Pessoa
          <input
            className={selectClass}
            value={search}
            maxLength={100}
            disabled={busy || disabled}
            onChange={(event) => setSearch(event.target.value)}
          />
        </label>
        <Button
          type="button"
          variant="outline"
          disabled={busy || disabled}
          onClick={() => {
            setPage(1);
            setQuery(search.trim());
            setRetry((value) => value + 1);
          }}
        >
          Buscar histórico
        </Button>
      </div>
      {!data && (
        <p role="status" className="mt-3 text-sm">
          Carregando histórico...
        </p>
      )}
      {data &&
        (data.items.length === 0 ? (
          <p className="mt-3 text-sm text-muted-foreground">
            Nenhuma conferência encerrada neste filtro.
          </p>
        ) : (
          <ul className="mt-3 grid gap-2 sm:grid-cols-2">
            {data.items.map((item) => (
              <li key={item.cycleId} className="rounded-md border border-border p-3 text-sm">
                <p className="font-semibold">{item.personName}</p>
                <p>
                  Ciclo {item.cycleNumber} · {resultLabel[item.result]}
                </p>
                <p className="text-xs text-muted-foreground">
                  Decidido em {formatDateTimeBr(item.decidedAt)}
                </p>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="mt-2"
                  disabled={busy || disabled}
                  onClick={() => {
                    setSelected(item);
                    setNotice(null);
                  }}
                >
                  Conferir reabertura
                </Button>
              </li>
            ))}
          </ul>
        ))}
      {selected && (
        <div className="mt-3 rounded-md border border-accent p-3 text-sm">
          <p>
            Reabrir a conferência de {selected.personName}, ciclo {selected.cycleNumber}? A decisão
            fechada permanece registrada.
          </p>
          <div className="mt-2 flex gap-2">
            <Button type="button" disabled={busy || disabled} onClick={() => void reopen()}>
              Confirmar reabertura
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={busy || disabled}
              onClick={() => setSelected(null)}
            >
              Cancelar
            </Button>
          </div>
        </div>
      )}
      {busy && (
        <p role="status" className="mt-3 text-sm">
          Conferindo ciclo e reabertura...
        </p>
      )}
      {notice && (
        <p role={notice.kind === "error" ? "alert" : "status"} className="mt-3 text-sm">
          {notice.text}
        </p>
      )}
    </section>
  );
}
