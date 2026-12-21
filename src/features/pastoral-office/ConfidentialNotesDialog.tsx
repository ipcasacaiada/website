import { useEffect, useId, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Lock, Pencil, ShieldAlert } from "lucide-react";
import { useConfidentialNotes } from "./hooks";
import { formatRecifeSlotSummary, formatRecifeTimestamp } from "./recife";
import type { PastoralOfficeBookingItem, PastoralOfficeNote } from "./types";

export interface ConfidentialNotesDialogProps {
  userId: string | null;
  booking: PastoralOfficeBookingItem | null;
  open: boolean;
  isSaving: boolean;
  onOpenChange: (open: boolean) => void;
  onSaveNote: (input: {
    bookingId: string;
    content: string;
    noteId?: string | null;
  }) => Promise<PastoralOfficeNote>;
}

export function ConfidentialNotesDialog({
  userId,
  booking,
  open,
  isSaving,
  onOpenChange,
  onSaveNote,
}: ConfidentialNotesDialogProps) {
  const canQuery = Boolean(open && booking && booking.can_access_notes);
  const {
    data: notes = [],
    isLoading,
    isError,
    error,
  } = useConfidentialNotes(userId, booking?.id ?? null, canQuery);
  const [content, setContent] = useState("");
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const textareaId = useId();
  const helpId = useId();

  useEffect(() => {
    if (!open) return;
    setContent("");
    setEditingNoteId(null);
    setFeedback(null);
    setFormError(null);
  }, [open, booking?.id]);

  if (!booking) return null;

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (!booking || isSaving) return;
    setFormError(null);
    setFeedback(null);

    const trimmed = content.trim();
    if (trimmed.length < 1 || trimmed.length > 4000) {
      setFormError("Escreva entre 1 e 4000 caracteres para salvar a anotação confidencial.");
      return;
    }

    try {
      await onSaveNote({
        bookingId: booking.id,
        content: trimmed,
        noteId: editingNoteId,
      });
      setContent("");
      setEditingNoteId(null);
      setFeedback(
        editingNoteId
          ? "Anotação confidencial atualizada."
          : "Anotação confidencial registrada com sigilo pastoral.",
      );
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : "Não foi possível salvar a anotação confidencial.",
      );
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 font-serif text-xl">
            <Lock aria-hidden="true" className="h-5 w-5 text-accent" />
            Anotações confidenciais do gabinete
          </DialogTitle>
          <DialogDescription>
            {booking.attendee_name} ·{" "}
            {formatRecifeSlotSummary(
              booking.recife_date,
              booking.recife_start_time,
              booking.recife_end_time,
            )}
          </DialogDescription>
        </DialogHeader>

        <div className="flex gap-3 rounded-lg border border-amber-300/60 bg-amber-50/70 p-3 text-xs text-amber-950 dark:border-amber-700/50 dark:bg-amber-950/30 dark:text-amber-100">
          <ShieldAlert aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
          <p>
            <strong>Sigilo pastoral:</strong> somente você, como atendente deste agendamento, pode
            ler e registrar estas anotações.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3" noValidate>
          <div className="space-y-1.5">
            <Label htmlFor={textareaId}>
              {editingNoteId ? "Editar anotação confidencial" : "Nova anotação confidencial"}
            </Label>
            <Textarea
              id={textareaId}
              value={content}
              onChange={(event) => setContent(event.target.value)}
              rows={4}
              maxLength={4000}
              placeholder="Registre orientações pastorais, pontos de acompanhamento ou pedidos de oração..."
              aria-describedby={helpId}
              aria-invalid={Boolean(formError)}
            />
            <p id={helpId} className="text-xs text-muted-foreground">
              {content.trim().length}/4000 caracteres. O conteúdo nunca é gravado em registros de
              auditoria.
            </p>
          </div>

          {formError && (
            <p role="alert" className="text-sm text-destructive">
              {formError}
            </p>
          )}
          {feedback && (
            <p role="status" className="text-sm text-emerald-700 dark:text-emerald-400">
              {feedback}
            </p>
          )}

          <div className="flex flex-wrap gap-2">
            <Button type="submit" disabled={isSaving} className="bg-accent hover:bg-accent/90">
              {isSaving
                ? "Salvando..."
                : editingNoteId
                  ? "Salvar alterações"
                  : "Registrar anotação"}
            </Button>
            {editingNoteId && (
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setEditingNoteId(null);
                  setContent("");
                  setFormError(null);
                }}
              >
                Cancelar edição
              </Button>
            )}
          </div>
        </form>

        <section
          aria-label="Anotações registradas"
          className="space-y-2 border-t border-border pt-4"
        >
          <h3 className="text-sm font-semibold text-foreground">Histórico privado</h3>
          {isLoading ? (
            <p role="status" className="text-sm text-muted-foreground">
              Carregando anotações confidenciais...
            </p>
          ) : isError ? (
            <p role="alert" className="text-sm text-destructive">
              {error instanceof Error
                ? error.message
                : "Não foi possível carregar as anotações confidenciais."}
            </p>
          ) : notes.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Nenhuma anotação confidencial registrada para este atendimento.
            </p>
          ) : (
            <ul className="space-y-3">
              {notes.map((note) => (
                <li key={note.id} className="rounded-lg border border-border bg-card p-3 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                    <span>Registrada em {formatRecifeTimestamp(note.created_at)} (Recife)</span>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        setEditingNoteId(note.id);
                        setContent(note.content);
                        setFeedback(null);
                        setFormError(null);
                      }}
                    >
                      <Pencil aria-hidden="true" className="mr-1 h-3.5 w-3.5" />
                      Editar
                    </Button>
                  </div>
                  <p className="whitespace-pre-wrap text-sm text-foreground">{note.content}</p>
                </li>
              ))}
            </ul>
          )}
        </section>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Fechar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
