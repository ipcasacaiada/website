import { Link, useNavigate } from "@tanstack/react-router";
import { useId, useMemo, useRef, useState } from "react";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/contexts/AuthContext";
import { ArrowLeft, Calendar, MapPin, ShieldCheck, UserPlus, XCircle } from "lucide-react";
import { PastoralOfficeError } from "./api";
import { BookingDialog } from "./BookingDialog";
import { BookingList } from "./BookingList";
import { ChangeBookingDialog, type BookingToChange } from "./ChangeBookingDialog";
import { ChangePolicy } from "./ChangePolicy";
import { ConfidentialNotesDialog } from "./ConfidentialNotesDialog";
import {
  useMyPastorSlots,
  useOpenSlots,
  usePastoralBookings,
  usePastoralOfficeAccess,
  usePastoralOfficeMutations,
} from "./hooks";
import { PastorAvailabilityForm } from "./PastorAvailabilityForm";
import { formatRecifeSlotSummary, RECIFE_TIMEZONE_LABEL } from "./recife";
import {
  MODALITY_LABELS,
  SLOT_STATUS_LABELS,
  type OpenSlotItem,
  type PastoralOfficeBookingItem,
  type PastoralOfficeTab,
  type PastorSlotItem,
} from "./types";

export interface PastoralOfficePageProps {
  requestedTab?: PastoralOfficeTab;
}

interface TabDef {
  id: PastoralOfficeTab;
  label: string;
}

export function PastoralOfficePage({ requestedTab }: PastoralOfficePageProps) {
  const { user, profile, loading: authLoading } = useAuth();
  const sessionReady = Boolean(!authLoading && user && profile && profile.id === user.id);
  const accessQuery = usePastoralOfficeAccess(user?.id ?? null, sessionReady);

  const checking = authLoading || (sessionReady && accessQuery.isLoading);
  const isUnauthorized =
    accessQuery.isError &&
    accessQuery.error instanceof PastoralOfficeError &&
    accessQuery.error.status === 401;
  const unavailable =
    !checking &&
    !isUnauthorized &&
    (accessQuery.isError || !user || !profile || profile.id !== user.id || !accessQuery.data);
  const inactive = !checking && (isUnauthorized || (Boolean(profile) && !profile?.active));

  const serverAccess = accessQuery.data;
  const userId =
    !checking && !unavailable && !inactive && serverAccess ? serverAccess.userId : null;
  const access = {
    checking,
    unavailable,
    userId,
    fullName: serverAccess?.fullName ?? profile?.full_name,
    isAttendant: Boolean(userId && serverAccess?.isAttendant),
    isSecretary: Boolean(userId && serverAccess?.isSecretary),
    isAdmin: Boolean(userId && serverAccess?.isAdmin),
  };

  return (
    <PastoralOfficeWorkspace
      key={JSON.stringify([userId, access.isAttendant, access.isSecretary, access.isAdmin])}
      access={access}
      requestedTab={requestedTab}
    />
  );
}

function PastoralOfficeWorkspace({
  requestedTab,
  access,
}: PastoralOfficePageProps & {
  access: {
    checking: boolean;
    unavailable: boolean;
    userId: string | null;
    fullName?: string | null;
    isAttendant: boolean;
    isSecretary: boolean;
    isAdmin: boolean;
  };
}) {
  const { checking, unavailable, userId, fullName, isAttendant, isSecretary, isAdmin } = access;
  const navigate = useNavigate();
  const availableTabs = useMemo<TabDef[]>(() => {
    const tabs: TabDef[] = [
      { id: "agendar", label: "Agendar horário" },
      { id: "meus", label: "Meus agendamentos" },
    ];
    if (isSecretary) tabs.push({ id: "secretaria", label: "Secretaria" });
    if (isAttendant) tabs.push({ id: "pastor", label: "Minha agenda" });
    if (isAdmin) tabs.push({ id: "configuracao", label: "Configuração" });
    return tabs;
  }, [isAttendant, isSecretary, isAdmin]);

  const requestedTabDenied = Boolean(
    userId &&
    ((requestedTab === "secretaria" && !isSecretary) ||
      (requestedTab === "pastor" && !isAttendant) ||
      (requestedTab === "configuracao" && !isAdmin)),
  );

  const activeTab = availableTabs.find((tab) => tab.id === requestedTab)?.id ?? "agendar";

  const tabRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  // Filters for open slots
  const [pastorFilter, setPastorFilter] = useState("all");
  const [dateFilter, setDateFilter] = useState("");
  const pastorFilterId = useId();
  const dateFilterId = useId();

  // Dialog states
  const [bookingDialog, setBookingDialog] = useState<{
    slot: OpenSlotItem;
    mode: "self" | "on_behalf";
  } | null>(null);
  const [bookingToChange, setBookingToChange] = useState<BookingToChange | null>(null);
  const [notesBooking, setNotesBooking] = useState<PastoralOfficeBookingItem | null>(null);
  const [actionBanner, setActionBanner] = useState<{
    kind: "status" | "alert";
    text: string;
  } | null>(null);

  // Data queries (strictly scoped by server-revalidated role and active profile)
  const openSlotsQuery = useOpenSlots(
    userId,
    activeTab === "agendar" || activeTab === "secretaria",
  );
  const myBookingsQuery = usePastoralBookings(userId, "mine", activeTab === "meus");
  const secretaryBookingsQuery = usePastoralBookings(
    userId,
    "secretary",
    isSecretary && activeTab === "secretaria",
  );
  const pastorSlotsQuery = useMyPastorSlots(userId, isAttendant && activeTab === "pastor", false);
  const pastorBookingsQuery = usePastoralBookings(
    userId,
    "pastor",
    isAttendant && activeTab === "pastor",
  );

  const bookingList =
    activeTab === "meus"
      ? myBookingsQuery
      : activeTab === "secretaria"
        ? secretaryBookingsQuery
        : pastorBookingsQuery;
  const latestBooking =
    bookingToChange && bookingList.data?.find((booking) => booking.id === bookingToChange.id);
  const changeStillAllowed =
    bookingToChange?.mode === "block"
      ? !pastorSlotsQuery.isError &&
        pastorSlotsQuery.data?.some(
          (slot) =>
            slot.status === "booked" &&
            slot.active_booking_status === "confirmed" &&
            slot.active_booking_id === bookingToChange.id,
        )
      : !bookingList.isError &&
        latestBooking?.status === "confirmed" &&
        (bookingToChange?.mode === "cancel"
          ? latestBooking.can_cancel
          : latestBooking.can_reschedule);

  const mutations = usePastoralOfficeMutations();

  const pastorsInOpenSlots = useMemo(() => {
    const map = new Map<string, string>();
    for (const slot of openSlotsQuery.data ?? []) {
      map.set(slot.pastor_id, slot.pastor_name);
    }
    return Array.from(map.entries()).sort((a, b) => a[1].localeCompare(b[1], "pt-BR"));
  }, [openSlotsQuery.data]);

  const filteredOpenSlots = useMemo(() => {
    return (openSlotsQuery.data ?? []).filter((slot) => {
      if (pastorFilter !== "all" && slot.pastor_id !== pastorFilter) return false;
      if (dateFilter && slot.recife_date !== dateFilter) return false;
      return true;
    });
  }, [openSlotsQuery.data, pastorFilter, dateFilter]);

  function selectTab(tab: PastoralOfficeTab) {
    setBookingToChange(null);
    setActionBanner(null);
    void navigate({
      to: "/dashboard/gabinete",
      search: tab === "agendar" ? {} : { aba: tab },
      replace: true,
    });
  }

  function handleTabKeyDown(event: React.KeyboardEvent, index: number) {
    let nextIndex: number | null = null;
    if (event.key === "ArrowRight") nextIndex = (index + 1) % availableTabs.length;
    else if (event.key === "ArrowLeft")
      nextIndex = (index - 1 + availableTabs.length) % availableTabs.length;
    else if (event.key === "Home") nextIndex = 0;
    else if (event.key === "End") nextIndex = availableTabs.length - 1;

    if (nextIndex !== null) {
      event.preventDefault();
      const target = availableTabs[nextIndex];
      selectTab(target.id);
      tabRefs.current[target.id]?.focus();
    }
  }

  function toOpenSlotFromPastorSlot(slot: PastorSlotItem): OpenSlotItem {
    return {
      id: slot.id,
      pastor_id: slot.pastor_id,
      pastor_name: fullName || "Atendente",
      starts_at: slot.starts_at,
      ends_at: slot.ends_at,
      recife_date: slot.recife_date,
      recife_start_time: slot.recife_start_time,
      recife_end_time: slot.recife_end_time,
      timezone: slot.timezone,
      modality: slot.modality,
      location_hint: slot.location_hint,
      status: "open",
      is_own_slot: true,
      can_book_self: false,
      can_book_on_behalf: true,
    };
  }

  async function handleCancelSlot(slotId: string) {
    setActionBanner(null);
    try {
      await mutations.cancelSlot.mutateAsync(slotId);
      setActionBanner({ kind: "status", text: "Vaga encerrada com sucesso." });
    } catch (error) {
      setActionBanner({
        kind: "alert",
        text: error instanceof Error ? error.message : "Não foi possível encerrar a vaga.",
      });
    }
  }

  async function handleCompleteBooking(bookingId: string) {
    setActionBanner(null);
    try {
      await mutations.completeAppointment.mutateAsync(bookingId);
      setActionBanner({ kind: "status", text: "Atendimento marcado como concluído." });
    } catch (error) {
      setActionBanner({
        kind: "alert",
        text: error instanceof Error ? error.message : "Não foi possível concluir o atendimento.",
      });
    }
  }

  return (
    <div className="min-h-screen bg-background">
      <SiteHeader />

      <main
        id="main-content"
        tabIndex={-1}
        data-portal-entry=""
        className="mx-auto max-w-6xl px-4 py-10 md:px-8"
      >
        <nav aria-label="Navegação do portal" className="mb-6 flex flex-wrap items-center gap-4">
          <Link
            to="/dashboard"
            className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-accent focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            <ArrowLeft aria-hidden="true" className="h-4 w-4" />
            Voltar para o Dashboard
          </Link>
          <span aria-hidden="true" className="text-border">
            |
          </span>
          <Link
            to="/dashboard/minhas-solicitacoes"
            className="text-sm text-muted-foreground hover:text-accent focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            Minhas solicitações (Central)
          </Link>
          {(isAttendant || isSecretary) && (
            <>
              <span aria-hidden="true" className="text-border">
                |
              </span>
              <Link
                to="/dashboard/solicitacoes"
                className="text-sm text-muted-foreground hover:text-accent focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              >
                Pedidos legados na Central
              </Link>
            </>
          )}
        </nav>

        <header className="mb-8 space-y-2">
          <p className="font-serif text-xs uppercase tracking-[0.3em] text-accent">
            Portal IPCC · Atendimento Pastoral
          </p>
          <h1 className="font-serif text-3xl font-bold text-foreground md:text-4xl">
            Gabinete Pastoral Agendável
          </h1>
          <p className="max-w-3xl text-sm text-muted-foreground">
            Consulte e reserve horários disponibilizados por pastores e presbíteros no{" "}
            <strong>{RECIFE_TIMEZONE_LABEL}</strong>. Pedidos gerais e solicitações anteriores
            continuam preservados na Central de Solicitações.
          </p>
        </header>

        {checking ? (
          <p
            role="status"
            className="rounded-xl border border-border bg-card p-8 text-sm text-muted-foreground"
          >
            Verificando sua conta e permissões...
          </p>
        ) : unavailable ? (
          <p
            role="alert"
            className="rounded-xl border border-destructive/40 bg-destructive/10 p-6 text-sm text-destructive"
          >
            Não foi possível confirmar o estado da sua conta neste momento. Tente recarregar a
            página.
          </p>
        ) : !userId ? (
          <p
            role="alert"
            className="rounded-xl border border-destructive/40 bg-destructive/10 p-6 text-sm text-destructive"
          >
            Sua conta está inativa no portal e não possui permissão para acessar o gabinete
            pastoral.
          </p>
        ) : (
          <>
            {requestedTabDenied && (
              <div
                role="alert"
                className="mb-6 rounded-lg border border-destructive/40 bg-destructive/10 p-4 text-sm text-destructive"
              >
                {requestedTab === "pastor"
                  ? "A agenda de atendimentos e as anotações confidenciais são restritas a pastores e presbíteros ativos."
                  : requestedTab === "configuracao"
                    ? "A configuração do prazo é restrita à administração ativa."
                    : "A área operacional da secretaria é restrita à equipe de secretaria ativa."}
              </div>
            )}

            {actionBanner && (
              <div
                role={actionBanner.kind}
                className={
                  actionBanner.kind === "alert"
                    ? "mb-6 rounded-lg border border-destructive/40 bg-destructive/10 p-4 text-sm text-destructive"
                    : "mb-6 rounded-lg border border-emerald-300/60 bg-emerald-50/70 p-4 text-sm text-emerald-900 dark:border-emerald-700/50 dark:bg-emerald-950/30 dark:text-emerald-100"
                }
              >
                {actionBanner.text}
              </div>
            )}

            <div
              role="tablist"
              aria-label="Áreas do gabinete pastoral"
              className="mb-6 flex flex-wrap gap-2 border-b border-border pb-3"
            >
              {availableTabs.map((tab, index) => {
                const isSelected = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    ref={(node) => {
                      tabRefs.current[tab.id] = node;
                    }}
                    id={`gabinete-tab-${tab.id}`}
                    role="tab"
                    type="button"
                    aria-selected={isSelected}
                    aria-controls={`gabinete-panel-${tab.id}`}
                    tabIndex={isSelected ? 0 : -1}
                    onClick={() => selectTab(tab.id)}
                    onKeyDown={(event) => handleTabKeyDown(event, index)}
                    className={
                      isSelected
                        ? "rounded-md bg-accent px-4 py-2 text-sm font-semibold text-white shadow-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                        : "rounded-md border border-border bg-card px-4 py-2 text-sm font-medium text-foreground hover:bg-muted focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                    }
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            {/* ABA 1: AGENDAR HORÁRIO (qualquer usuário logado) */}
            {activeTab === "agendar" && (
              <section
                id="gabinete-panel-agendar"
                role="tabpanel"
                aria-labelledby="gabinete-tab-agendar"
                className="space-y-6"
              >
                <ChangePolicy userId={userId} />
                <div className="grid gap-4 rounded-xl border border-border bg-card p-4 sm:grid-cols-3">
                  <div className="space-y-1.5">
                    <Label htmlFor={pastorFilterId}>Filtrar por atendente</Label>
                    <select
                      id={pastorFilterId}
                      value={pastorFilter}
                      onChange={(event) => setPastorFilter(event.target.value)}
                      className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <option value="all">Todos os atendentes</option>
                      {pastorsInOpenSlots.map(([id, name]) => (
                        <option key={id} value={id}>
                          {name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor={dateFilterId}>Filtrar por data (Recife)</Label>
                    <Input
                      id={dateFilterId}
                      type="date"
                      value={dateFilter}
                      onChange={(event) => setDateFilter(event.target.value)}
                    />
                  </div>

                  <div className="flex items-end">
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => {
                        setPastorFilter("all");
                        setDateFilter("");
                      }}
                      disabled={pastorFilter === "all" && !dateFilter}
                    >
                      Limpar filtros
                    </Button>
                  </div>
                </div>

                {openSlotsQuery.isLoading ? (
                  <p role="status" className="text-sm text-muted-foreground">
                    Carregando horários disponíveis...
                  </p>
                ) : openSlotsQuery.isError ? (
                  <p role="alert" className="text-sm text-destructive">
                    {openSlotsQuery.error instanceof Error
                      ? openSlotsQuery.error.message
                      : "Não foi possível carregar os horários disponíveis."}
                  </p>
                ) : filteredOpenSlots.length === 0 ? (
                  <Card>
                    <CardContent className="py-10 text-center text-sm text-muted-foreground">
                      <p>Nenhum horário disponível encontrado para os filtros selecionados.</p>
                      <p className="mt-2">
                        Se precisar enviar um pedido pastoral sem horário marcado, você pode usar a{" "}
                        <Link
                          to="/dashboard/solicitacoes/nova"
                          className="font-medium text-accent underline"
                        >
                          Central de Solicitações
                        </Link>
                        .
                      </p>
                    </CardContent>
                  </Card>
                ) : (
                  <div className="grid gap-4 md:grid-cols-2">
                    {filteredOpenSlots.map((slot) => (
                      <Card key={slot.id} className="border-border/70">
                        <CardHeader className="pb-3">
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div>
                              <CardTitle className="font-serif text-lg">
                                {slot.pastor_name}
                              </CardTitle>
                              <CardDescription className="mt-1 flex items-center gap-1.5">
                                <Calendar aria-hidden="true" className="h-4 w-4 text-accent" />
                                <span>
                                  {formatRecifeSlotSummary(
                                    slot.recife_date,
                                    slot.recife_start_time,
                                    slot.recife_end_time,
                                  )}
                                </span>
                              </CardDescription>
                            </div>
                            <Badge variant="secondary">{MODALITY_LABELS[slot.modality]}</Badge>
                          </div>
                        </CardHeader>
                        <CardContent className="space-y-4">
                          {slot.location_hint && (
                            <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
                              <MapPin aria-hidden="true" className="h-4 w-4 text-accent" />
                              <span>{slot.location_hint}</span>
                            </p>
                          )}

                          <div className="flex flex-wrap gap-2">
                            {slot.can_book_self && (
                              <Button
                                type="button"
                                className="bg-accent hover:bg-accent/90"
                                onClick={() => setBookingDialog({ slot, mode: "self" })}
                              >
                                Agendar para mim
                              </Button>
                            )}
                            {slot.can_book_on_behalf && (
                              <Button
                                type="button"
                                variant={slot.can_book_self ? "outline" : "default"}
                                className={
                                  slot.can_book_self ? undefined : "bg-accent hover:bg-accent/90"
                                }
                                onClick={() => setBookingDialog({ slot, mode: "on_behalf" })}
                              >
                                <UserPlus aria-hidden="true" className="mr-1.5 h-4 w-4" />
                                Agendar em nome de pessoa
                              </Button>
                            )}
                          </div>
                        </CardContent>
                      </Card>
                    ))}
                  </div>
                )}
              </section>
            )}

            {/* ABA 2: MEUS AGENDAMENTOS */}
            {activeTab === "meus" && (
              <section
                id="gabinete-panel-meus"
                role="tabpanel"
                aria-labelledby="gabinete-tab-meus"
                className="space-y-4"
              >
                <h2 className="font-serif text-2xl font-bold">Meus agendamentos</h2>
                <BookingList
                  bookings={myBookingsQuery.data ?? []}
                  isLoading={myBookingsQuery.isLoading}
                  isError={myBookingsQuery.isError}
                  error={myBookingsQuery.error}
                  emptyText="Você ainda não possui agendamentos de gabinete pastoral."
                  viewerScope="mine"
                  isMutating={mutations.changeAppointment.isPending}
                  onChange={setBookingToChange}
                />
              </section>
            )}

            {/* ABA 3: SECRETARIA (restrita à secretaria ativa) */}
            {activeTab === "secretaria" && isSecretary && (
              <section
                id="gabinete-panel-secretaria"
                role="tabpanel"
                aria-labelledby="gabinete-tab-secretaria"
                className="space-y-8"
              >
                <div className="flex gap-3 rounded-lg border border-border bg-muted/40 p-4 text-sm text-muted-foreground">
                  <ShieldCheck aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0 text-accent" />
                  <p>
                    <strong>Visão operacional da secretaria:</strong> agende vagas disponíveis em
                    nome de usuários com conta ou de pessoas externas sem conta. Anotações
                    confidenciais de atendimento são estritamente privadas ao atendente.
                  </p>
                </div>

                <section aria-labelledby="sec-open-slots-heading" className="space-y-3">
                  <h2 id="sec-open-slots-heading" className="font-serif text-2xl font-bold">
                    Vagas disponíveis para agendamento em nome de pessoas
                  </h2>
                  {openSlotsQuery.isLoading ? (
                    <p role="status" className="text-sm text-muted-foreground">
                      Carregando vagas abertas...
                    </p>
                  ) : openSlotsQuery.isError ? (
                    <p role="alert" className="text-sm text-destructive">
                      Não foi possível carregar as vagas abertas.
                    </p>
                  ) : (openSlotsQuery.data ?? []).length === 0 ? (
                    <p className="text-sm text-muted-foreground">Nenhuma vaga aberta no momento.</p>
                  ) : (
                    <div className="grid gap-3 md:grid-cols-2">
                      {(openSlotsQuery.data ?? []).map((slot) => (
                        <Card key={slot.id} className="border-border/70">
                          <CardContent className="flex flex-col justify-between gap-3 pt-5 sm:flex-row sm:items-center">
                            <div className="space-y-1 text-sm">
                              <p className="font-semibold text-foreground">{slot.pastor_name}</p>
                              <p className="text-muted-foreground">
                                {formatRecifeSlotSummary(
                                  slot.recife_date,
                                  slot.recife_start_time,
                                  slot.recife_end_time,
                                )}
                              </p>
                              <p className="text-xs text-muted-foreground">
                                {MODALITY_LABELS[slot.modality]}
                                {slot.location_hint ? ` · ${slot.location_hint}` : ""}
                              </p>
                            </div>
                            <Button
                              type="button"
                              size="sm"
                              className="bg-accent hover:bg-accent/90 shrink-0"
                              onClick={() => setBookingDialog({ slot, mode: "on_behalf" })}
                            >
                              <UserPlus aria-hidden="true" className="mr-1.5 h-4 w-4" />
                              Agendar pessoa
                            </Button>
                          </CardContent>
                        </Card>
                      ))}
                    </div>
                  )}
                </section>

                <section aria-labelledby="sec-bookings-heading" className="space-y-3">
                  <h2 id="sec-bookings-heading" className="font-serif text-2xl font-bold">
                    Agendamentos registrados
                  </h2>
                  <BookingList
                    bookings={secretaryBookingsQuery.data ?? []}
                    isLoading={secretaryBookingsQuery.isLoading}
                    isError={secretaryBookingsQuery.isError}
                    error={secretaryBookingsQuery.error}
                    emptyText="Nenhum agendamento registrado até o momento."
                    viewerScope="secretary"
                    isMutating={mutations.changeAppointment.isPending}
                    onChange={setBookingToChange}
                  />
                </section>
              </section>
            )}

            {/* Agenda própria de pastores e presbíteros ativos */}
            {activeTab === "pastor" && isAttendant && (
              <section
                id="gabinete-panel-pastor"
                role="tabpanel"
                aria-labelledby="gabinete-tab-pastor"
                className="space-y-8"
              >
                <PastorAvailabilityForm
                  isSubmitting={mutations.createSlots.isPending}
                  onCreatePeriod={async (input) => {
                    const created = await mutations.createSlots.mutateAsync(input);
                    return created.length;
                  }}
                />

                <section aria-labelledby="pastor-slots-heading" className="space-y-3">
                  <h2 id="pastor-slots-heading" className="font-serif text-2xl font-bold">
                    Minhas vagas disponibilizadas
                  </h2>
                  {pastorSlotsQuery.isLoading ? (
                    <p role="status" className="text-sm text-muted-foreground">
                      Carregando sua grade de horários...
                    </p>
                  ) : pastorSlotsQuery.isError ? (
                    <p role="alert" className="text-sm text-destructive">
                      {pastorSlotsQuery.error instanceof Error
                        ? pastorSlotsQuery.error.message
                        : "Não foi possível carregar sua grade de horários."}
                    </p>
                  ) : (pastorSlotsQuery.data ?? []).length === 0 ? (
                    <p className="text-sm text-muted-foreground">
                      Você ainda não possui vagas futuras cadastradas.
                    </p>
                  ) : (
                    <div className="grid gap-3 md:grid-cols-2">
                      {(pastorSlotsQuery.data ?? []).map((slot) => (
                        <Card key={slot.id} className="border-border/70">
                          <CardContent className="space-y-3 pt-5">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <p className="text-sm font-semibold text-foreground">
                                {formatRecifeSlotSummary(
                                  slot.recife_date,
                                  slot.recife_start_time,
                                  slot.recife_end_time,
                                )}
                              </p>
                              <Badge variant={slot.status === "open" ? "secondary" : "outline"}>
                                {SLOT_STATUS_LABELS[slot.status]}
                              </Badge>
                            </div>
                            <p className="text-xs text-muted-foreground">
                              {MODALITY_LABELS[slot.modality]}
                              {slot.location_hint ? ` · ${slot.location_hint}` : ""}
                              {slot.active_attendee_name
                                ? ` · Atendido(a): ${slot.active_attendee_name}`
                                : ""}
                            </p>
                            {slot.status === "open" && (
                              <div className="flex flex-wrap gap-2">
                                <Button
                                  type="button"
                                  size="sm"
                                  className="bg-accent hover:bg-accent/90"
                                  onClick={() =>
                                    setBookingDialog({
                                      slot: toOpenSlotFromPastorSlot(slot),
                                      mode: "on_behalf",
                                    })
                                  }
                                >
                                  <UserPlus aria-hidden="true" className="mr-1.5 h-4 w-4" />
                                  Agendar pessoa
                                </Button>
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  disabled={mutations.cancelSlot.isPending}
                                  onClick={() => void handleCancelSlot(slot.id)}
                                >
                                  <XCircle aria-hidden="true" className="mr-1.5 h-4 w-4" />
                                  Encerrar vaga
                                </Button>
                              </div>
                            )}
                            {slot.status === "booked" &&
                              slot.active_booking_status === "confirmed" &&
                              slot.active_booking_id && (
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  onClick={() => {
                                    setBookingToChange({
                                      id: slot.active_booking_id!,
                                      slot: { ...slot, slot_id: slot.id },
                                      attendeeName:
                                        slot.active_attendee_name ?? "Atendimento reservado",
                                      mode: "block",
                                    });
                                  }}
                                >
                                  Bloquear horário
                                </Button>
                              )}
                          </CardContent>
                        </Card>
                      ))}
                    </div>
                  )}
                </section>

                <section aria-labelledby="pastor-bookings-heading" className="space-y-3">
                  <h2 id="pastor-bookings-heading" className="font-serif text-2xl font-bold">
                    Meus atendimentos e anotações confidenciais
                  </h2>
                  <BookingList
                    bookings={pastorBookingsQuery.data ?? []}
                    isLoading={pastorBookingsQuery.isLoading}
                    isError={pastorBookingsQuery.isError}
                    error={pastorBookingsQuery.error}
                    emptyText="Nenhum agendamento vinculado à sua agenda pastoral."
                    viewerScope="pastor"
                    isMutating={
                      mutations.changeAppointment.isPending ||
                      mutations.completeAppointment.isPending
                    }
                    onChange={setBookingToChange}
                    onComplete={handleCompleteBooking}
                    onOpenNotes={(booking) => setNotesBooking(booking)}
                  />
                </section>
              </section>
            )}

            {activeTab === "configuracao" && isAdmin && userId && (
              <section
                id="gabinete-panel-configuracao"
                role="tabpanel"
                aria-labelledby="gabinete-tab-configuracao"
              >
                <ChangePolicy userId={userId} editable />
              </section>
            )}
            {bookingToChange && userId && (
              <ChangeBookingDialog
                booking={bookingToChange}
                allowed={Boolean(changeStillAllowed)}
                selfChangeUntil={activeTab === "meus" ? latestBooking?.self_change_until : null}
                userId={userId}
                onClose={() => setBookingToChange(null)}
                isPending={mutations.changeAppointment.isPending}
                onConfirm={async (input) => {
                  const result = await mutations.changeAppointment.mutateAsync(input);
                  const detail = result.new_booking_id
                    ? "Atendimento remarcado."
                    : "Atendimento cancelado.";
                  setActionBanner({
                    kind: "status",
                    text: input.blockSource ? `Horário bloqueado. ${detail}` : detail,
                  });
                }}
              />
            )}
            <BookingDialog
              slot={bookingDialog?.slot ?? null}
              mode={bookingDialog?.mode ?? "self"}
              open={Boolean(bookingDialog)}
              isSubmitting={mutations.bookSelf.isPending || mutations.bookOnBehalf.isPending}
              onOpenChange={(open) => {
                if (!open) setBookingDialog(null);
              }}
              onSubmitSelf={async (input) => {
                await mutations.bookSelf.mutateAsync(input);
                setActionBanner({
                  kind: "status",
                  text: "Horário reservado com sucesso no fuso de Recife.",
                });
              }}
              onSubmitOnBehalf={async (input) => {
                await mutations.bookOnBehalf.mutateAsync(input);
                setActionBanner({
                  kind: "status",
                  text: "Agendamento em nome da pessoa registrado com sucesso.",
                });
              }}
            />

            {isAttendant && (
              <ConfidentialNotesDialog
                key={notesBooking?.id ?? "closed"}
                userId={userId}
                booking={notesBooking}
                open={Boolean(notesBooking)}
                isSaving={mutations.saveNote.isPending}
                onOpenChange={(open) => {
                  if (!open) setNotesBooking(null);
                }}
                onSaveNote={(input) => mutations.saveNote.mutateAsync(input)}
              />
            )}
          </>
        )}
      </main>

      <SiteFooter />
    </div>
  );
}
