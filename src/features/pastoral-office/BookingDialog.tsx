import { useEffect, useId, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Calendar, Clock, MapPin, Search, UserCheck, UserPlus } from "lucide-react";
import { PastoralOfficeError, searchPortalAccounts } from "./api";
import { formatRecifeSlotSummary, RECIFE_TIMEZONE_LABEL } from "./recife";
import {
  MODALITY_LABELS,
  type OpenSlotItem,
  type PastoralOfficeAttendeeKind,
  type PortalAccountSuggestion,
} from "./types";

export interface BookingDialogProps {
  slot: OpenSlotItem | null;
  mode: "self" | "on_behalf";
  open: boolean;
  isSubmitting: boolean;
  onOpenChange: (open: boolean) => void;
  onSubmitSelf: (input: {
    slotId: string;
    reasonSummary?: string;
    attendeeContact?: string;
  }) => Promise<void>;
  onSubmitOnBehalf: (input: {
    slotId: string;
    attendeeKind: PastoralOfficeAttendeeKind;
    attendeeUserId?: string | null;
    attendeeName?: string;
    attendeeContact?: string;
    reasonSummary?: string;
  }) => Promise<void>;
}

export function BookingDialog({
  slot,
  mode,
  open,
  isSubmitting,
  onOpenChange,
  onSubmitSelf,
  onSubmitOnBehalf,
}: BookingDialogProps) {
  const effectiveMode = slot?.can_book_on_behalf && mode === "on_behalf" ? "on_behalf" : "self";
  const [attendeeKind, setAttendeeKind] = useState<PastoralOfficeAttendeeKind>("external");
  const [accountQuery, setAccountQuery] = useState("");
  const [accountResults, setAccountResults] = useState<PortalAccountSuggestion[]>([]);
  const [searchingAccounts, setSearchingAccounts] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [selectedAccount, setSelectedAccount] = useState<PortalAccountSuggestion | null>(null);
  const [externalName, setExternalName] = useState("");
  const [contact, setContact] = useState("");
  const [reason, setReason] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const searchAbortRef = useRef<AbortController | null>(null);
  const errorId = useId();
  const externalNameId = useId();
  const accountSearchId = useId();
  const contactId = useId();
  const reasonId = useId();

  useEffect(() => {
    if (!open) {
      searchAbortRef.current?.abort();
      return;
    }
    setAttendeeKind("external");
    setAccountQuery("");
    setAccountResults([]);
    setSearchingAccounts(false);
    setSearchError(null);
    setSelectedAccount(null);
    setExternalName("");
    setContact("");
    setReason("");
    setFormError(null);
  }, [open, slot?.id, effectiveMode]);

  useEffect(() => () => searchAbortRef.current?.abort(), []);

  if (!slot) return null;

  async function handleAccountSearch() {
    const trimmed = accountQuery.trim();
    if (trimmed.length < 2) {
      setSearchError("Digite pelo menos 2 letras do nome para buscar.");
      setAccountResults([]);
      return;
    }
    searchAbortRef.current?.abort();
    const controller = new AbortController();
    searchAbortRef.current = controller;
    setSearchingAccounts(true);
    setSearchError(null);
    try {
      const results = await searchPortalAccounts(trimmed, controller.signal);
      if (!controller.signal.aborted) {
        setAccountResults(results);
        if (results.length === 0) {
          setSearchError("Nenhuma conta ativa encontrada com esse nome.");
        }
      }
    } catch (error) {
      if (!controller.signal.aborted) {
        setSearchError(
          error instanceof Error ? error.message : "Não foi possível buscar contas do portal.",
        );
      }
    } finally {
      if (searchAbortRef.current === controller) {
        setSearchingAccounts(false);
      }
    }
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (!slot || isSubmitting) return;
    setFormError(null);

    const trimmedContact = contact.trim();
    if (trimmedContact && (trimmedContact.length < 3 || trimmedContact.length > 120)) {
      setFormError("O contato deve ter entre 3 e 120 caracteres.");
      return;
    }
    const trimmedReason = reason.trim();
    if (trimmedReason.length > 300) {
      setFormError("O motivo resumido deve ter no máximo 300 caracteres.");
      return;
    }

    try {
      if (effectiveMode === "self") {
        await onSubmitSelf({
          slotId: slot.id,
          attendeeContact: trimmedContact || undefined,
          reasonSummary: trimmedReason || undefined,
        });
      } else if (attendeeKind === "account") {
        if (!selectedAccount) {
          setFormError("Busque e selecione uma conta do portal antes de confirmar.");
          return;
        }
        await onSubmitOnBehalf({
          slotId: slot.id,
          attendeeKind: "account",
          attendeeUserId: selectedAccount.id,
          attendeeContact: trimmedContact || undefined,
          reasonSummary: trimmedReason || undefined,
        });
      } else {
        const trimmedName = externalName.trim();
        if (trimmedName.length < 2 || trimmedName.length > 120) {
          setFormError("Informe o nome completo da pessoa atendida (entre 2 e 120 caracteres).");
          return;
        }
        await onSubmitOnBehalf({
          slotId: slot.id,
          attendeeKind: "external",
          attendeeName: trimmedName,
          attendeeContact: trimmedContact || undefined,
          reasonSummary: trimmedReason || undefined,
        });
      }
      onOpenChange(false);
    } catch (error) {
      if (error instanceof PastoralOfficeError) {
        setFormError(error.message);
      } else if (error instanceof Error) {
        setFormError(error.message);
      } else {
        setFormError("Não foi possível concluir o agendamento.");
      }
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="font-serif text-xl">
            {effectiveMode === "on_behalf"
              ? "Agendar gabinete em nome de outra pessoa"
              : "Confirmar agendamento de gabinete"}
          </DialogTitle>
          <DialogDescription>
            {effectiveMode === "on_behalf"
              ? "Você pode agendar para um usuário com conta no portal ou para uma pessoa externa sem conta."
              : "Revise o horário no fuso de Recife e informe apenas os dados mínimos para o atendimento."}
          </DialogDescription>
        </DialogHeader>

        <div className="rounded-lg border border-border bg-muted/40 p-3 text-sm space-y-1">
          <p className="font-semibold text-foreground">{slot.pastor_name}</p>
          <p className="flex items-center gap-2 text-muted-foreground">
            <Calendar aria-hidden="true" className="h-4 w-4 shrink-0 text-accent" />
            <span>
              {formatRecifeSlotSummary(
                slot.recife_date,
                slot.recife_start_time,
                slot.recife_end_time,
              )}
            </span>
          </p>
          <p className="flex items-center gap-2 text-muted-foreground">
            <Clock aria-hidden="true" className="h-4 w-4 shrink-0 text-accent" />
            <span>
              {MODALITY_LABELS[slot.modality]} · {RECIFE_TIMEZONE_LABEL}
            </span>
          </p>
          {slot.location_hint && (
            <p className="flex items-center gap-2 text-muted-foreground">
              <MapPin aria-hidden="true" className="h-4 w-4 shrink-0 text-accent" />
              <span>{slot.location_hint}</span>
            </p>
          )}
        </div>

        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          {effectiveMode === "on_behalf" && (
            <fieldset className="space-y-3 rounded-lg border border-border p-3">
              <legend className="px-1 text-xs font-bold uppercase tracking-wider text-muted-foreground">
                Pessoa atendida
              </legend>

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <label className="flex cursor-pointer items-center gap-2 rounded-md border border-border p-2.5 text-sm has-[:checked]:border-accent has-[:checked]:bg-accent/5">
                  <input
                    type="radio"
                    name="attendee-kind"
                    value="external"
                    checked={attendeeKind === "external"}
                    onChange={() => {
                      setAttendeeKind("external");
                      setFormError(null);
                    }}
                  />
                  <UserPlus aria-hidden="true" className="h-4 w-4 text-accent" />
                  <span>Pessoa externa (sem conta)</span>
                </label>

                <label className="flex cursor-pointer items-center gap-2 rounded-md border border-border p-2.5 text-sm has-[:checked]:border-accent has-[:checked]:bg-accent/5">
                  <input
                    type="radio"
                    name="attendee-kind"
                    value="account"
                    checked={attendeeKind === "account"}
                    onChange={() => {
                      setAttendeeKind("account");
                      setFormError(null);
                    }}
                  />
                  <UserCheck aria-hidden="true" className="h-4 w-4 text-accent" />
                  <span>Usuário com conta no portal</span>
                </label>
              </div>

              {attendeeKind === "external" ? (
                <div className="space-y-1.5">
                  <Label htmlFor={externalNameId}>Nome completo da pessoa *</Label>
                  <Input
                    id={externalNameId}
                    value={externalName}
                    onChange={(event) => setExternalName(event.target.value)}
                    placeholder="Ex.: Maria de Souza"
                    maxLength={120}
                    required
                    aria-invalid={Boolean(formError && externalName.trim().length < 2)}
                    aria-describedby={formError ? errorId : undefined}
                  />
                </div>
              ) : (
                <div className="space-y-2">
                  <Label htmlFor={accountSearchId}>Buscar conta ativa pelo nome *</Label>
                  <div className="flex gap-2">
                    <Input
                      id={accountSearchId}
                      value={accountQuery}
                      onChange={(event) => setAccountQuery(event.target.value)}
                      onKeyDown={(event) => {
                        if (event.key === "Enter") {
                          event.preventDefault();
                          void handleAccountSearch();
                        }
                      }}
                      placeholder="Digite ao menos 2 letras do nome"
                    />
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => void handleAccountSearch()}
                      disabled={searchingAccounts}
                    >
                      <Search aria-hidden="true" className="mr-1.5 h-4 w-4" />
                      {searchingAccounts ? "Buscando..." : "Buscar"}
                    </Button>
                  </div>

                  {searchError && (
                    <p role="status" className="text-xs text-muted-foreground">
                      {searchError}
                    </p>
                  )}

                  {selectedAccount && (
                    <div
                      role="status"
                      className="flex items-center justify-between rounded-md border border-accent/40 bg-accent/5 px-3 py-2 text-sm"
                    >
                      <span>
                        Selecionado: <strong>{selectedAccount.full_name}</strong>
                      </span>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => setSelectedAccount(null)}
                      >
                        Trocar
                      </Button>
                    </div>
                  )}

                  {!selectedAccount && accountResults.length > 0 && (
                    <ul
                      aria-label="Contas encontradas"
                      className="max-h-40 divide-y divide-border overflow-y-auto rounded-md border border-border"
                    >
                      {accountResults.map((account) => (
                        <li key={account.id}>
                          <button
                            type="button"
                            className="w-full px-3 py-2 text-left text-sm hover:bg-muted focus-visible:bg-muted focus-visible:outline-none"
                            onClick={() => {
                              setSelectedAccount(account);
                              setFormError(null);
                            }}
                          >
                            {account.full_name}
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </fieldset>
          )}

          <div className="space-y-1.5">
            <Label htmlFor={contactId}>Telefone ou contato para retorno (opcional)</Label>
            <Input
              id={contactId}
              value={contact}
              onChange={(event) => setContact(event.target.value)}
              placeholder="Ex.: (81) 99999-0000"
              maxLength={120}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor={reasonId}>Assunto resumido (opcional)</Label>
            <Textarea
              id={reasonId}
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              placeholder="Se desejar, indique brevemente o motivo do encontro (sem detalhes sigilosos)."
              maxLength={300}
              rows={3}
            />
            <p className="text-xs text-muted-foreground">
              {reason.trim().length}/300 caracteres. Este resumo é visível ao atendente e à
              secretaria.
            </p>
          </div>

          {formError && (
            <div
              id={errorId}
              role="alert"
              className="rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive"
            >
              {formError}
            </div>
          )}

          <DialogFooter className="gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={isSubmitting}
            >
              Voltar
            </Button>
            <Button type="submit" disabled={isSubmitting} className="bg-accent hover:bg-accent/90">
              {isSubmitting ? "Confirmando..." : "Confirmar agendamento"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
