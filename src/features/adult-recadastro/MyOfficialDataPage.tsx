import { Link } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/contexts/AuthContext";
import { getMyOfficialPerson, OwnOfficialDeniedError, RecadastroUnauthenticatedError } from "./api";
import { communicantLabels, membershipLabels, type OwnOfficialPerson } from "./types";
import { formatShortDateBr } from "./validation";

type ViewState =
  | { status: "loading" }
  | { status: "ready"; person: OwnOfficialPerson }
  | { status: "denied" }
  | { status: "unauthenticated" }
  | { status: "error"; message: string };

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
            Portal IPCC · registro oficial próprio
          </p>
          <h1 className="mt-2 font-serif text-2xl font-bold text-primary md:text-3xl">
            Meus Dados
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Consulte sua ficha oficial vinculada. As atualizações enviadas pelo Recadastramento
            passam a constar aqui somente após a conferência e efetivação por pastor ou presbítero.
            Seu vínculo de conta não altera automaticamente sua situação no rol.
          </p>
        </header>
        <div className="py-6">{children}</div>
      </main>
      <SiteFooter />
    </div>
  );
}

function Gate({
  title,
  message,
  action,
}: {
  title: string;
  message: React.ReactNode;
  action?: React.ReactNode;
}) {
  return (
    <div role="alert" className="rounded-lg border border-border bg-card p-6">
      <h2 className="font-serif text-xl font-bold text-primary">{title}</h2>
      <p className="mt-2 text-sm text-muted-foreground">{message}</p>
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

export function MyOfficialDataPage() {
  const { user, loading, refreshSession } = useAuth();

  if (loading) {
    return (
      <Shell>
        <p role="status">Verificando sua conta e seu vínculo...</p>
      </Shell>
    );
  }

  if (!user) {
    return (
      <Shell>
        <Gate
          title="Sessão encerrada"
          message="Entre novamente para consultar sua ficha oficial."
          action={
            <Button asChild variant="outline">
              <Link to="/login">Ir para o login</Link>
            </Button>
          }
        />
      </Shell>
    );
  }

  return (
    <Shell>
      <MyOfficialDataContent
        key={user.id}
        accountId={user.id}
        onSessionExpired={() => void refreshSession()}
      />
    </Shell>
  );
}

function MyOfficialDataContent({
  accountId,
  onSessionExpired,
}: {
  accountId: string;
  onSessionExpired: () => void;
}) {
  const [view, setView] = useState<ViewState>({ status: "loading" });
  const [retry, setRetry] = useState(0);
  const controllerRef = useRef<AbortController | null>(null);
  const onSessionExpiredRef = useRef(onSessionExpired);
  onSessionExpiredRef.current = onSessionExpired;

  useEffect(() => {
    function load() {
      controllerRef.current?.abort();
      const controller = new AbortController();
      controllerRef.current = controller;
      setView({ status: "loading" });

      void getMyOfficialPerson(accountId, controller.signal)
        .then((person) => {
          if (!controller.signal.aborted) {
            setView({ status: "ready", person });
          }
        })
        .catch((error: unknown) => {
          if (controller.signal.aborted) return;
          if (error instanceof RecadastroUnauthenticatedError) {
            setView({ status: "unauthenticated" });
            onSessionExpiredRef.current();
          } else if (error instanceof OwnOfficialDeniedError) {
            setView({ status: "denied" });
          } else {
            setView({
              status: "error",
              message:
                error instanceof Error
                  ? error.message
                  : "Não foi possível consultar sua ficha oficial.",
            });
          }
        });
    }

    load();
    window.addEventListener("focus", load);
    window.addEventListener("pageshow", load);
    return () => {
      controllerRef.current?.abort();
      window.removeEventListener("focus", load);
      window.removeEventListener("pageshow", load);
    };
  }, [retry]);

  if (view.status === "loading") {
    return <p role="status">Carregando ficha oficial...</p>;
  }

  if (view.status === "unauthenticated") {
    return (
      <Gate
        title="Sessão expirada"
        message="Sua sessão expirou ou foi encerrada. Entre novamente para consultar sua ficha oficial."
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
      <Gate
        title="A consulta exige um vínculo confirmado"
        message={
          <>
            Para abrir sua ficha oficial, a equipe pastoral precisa confirmar que ela pertence a
            você. Se você tem 18 anos ou mais, acesse o{" "}
            <Link to="/dashboard/recadastro" className="font-semibold text-accent underline">
              Recadastramento
            </Link>{" "}
            para preencher sua declaração ou acompanhar a conferência de uma declaração já enviada.
          </>
        }
      />
    );
  }

  if (view.status === "error") {
    return (
      <Gate
        title="Consulta indisponível"
        message={view.message}
        action={
          <Button variant="outline" onClick={() => setRetry((n) => n + 1)}>
            Tentar novamente
          </Button>
        }
      />
    );
  }

  const { person } = view;

  return (
    <div className="space-y-6">
      <section
        aria-labelledby="own-official-heading"
        className="rounded-lg border border-border bg-card p-5 shadow-sm md:p-6"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 id="own-official-heading" className="font-serif text-xl font-bold text-primary">
              Ficha oficial
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Precisa atualizar seus dados? Envie uma nova declaração pelo{" "}
              <Link to="/dashboard/recadastro" className="font-semibold text-accent underline">
                Recadastramento
              </Link>{" "}
              para conferência pastoral.
            </p>
          </div>
          <Button type="button" variant="outline" size="sm" onClick={() => setRetry((n) => n + 1)}>
            Atualizar ficha
          </Button>
        </div>

        <dl className="mt-5 grid gap-4 sm:grid-cols-2">
          <Detail label="Nome" value={person.fullName} />
          <Detail label="Nascimento" value={formatShortDateBr(person.birthDate)} />
          <Detail label="Situação no rol" value={membershipLabels[person.membershipStatus]} />
          <Detail
            label="Condição comungante"
            value={communicantLabels[person.communicantOfficialStatus]}
          />
          <Detail
            label="Admissão oficial"
            value={person.officialAdmission.text ?? "Não informada"}
          />
          <Detail
            label="Data da admissão oficial"
            value={formatShortDateBr(person.officialAdmission.date)}
          />
          <Detail label="Sexo" value={person.details.sex ?? "Não informado"} />
          <Detail
            label="Celular"
            value={
              person.details.noPhone === true
                ? "Declarou não possuir"
                : (person.details.mobile ?? "Não informado")
            }
          />
          <Detail label="Endereço" value={person.details.fullAddress ?? "Não informado"} />
          <Detail label="Estado civil" value={person.details.maritalStatus ?? "Não informado"} />
          <Detail
            label="Filhos"
            value={
              person.details.childrenCount === null
                ? "Não informado"
                : String(person.details.childrenCount)
            }
          />
          <Detail label="CPF" value={person.details.cpf ? "Informado" : "Não informado"} />
        </dl>

        {person.cpfWithdrawalPending && (
          <p className="mt-4 rounded-md border border-border bg-muted/40 p-3 text-sm text-muted-foreground">
            Há um encaminhamento de retirada de CPF pendente. O valor físico ainda não foi apagado.
          </p>
        )}
      </section>
    </div>
  );
}
