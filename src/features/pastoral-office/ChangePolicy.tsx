import { useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useChangePolicy, useUpdateChangePolicy } from "./hooks";

export function ChangePolicy({ userId, editable = false }: { userId: string; editable?: boolean }) {
  const [expanded, setExpanded] = useState(false);
  const [draft, setDraft] = useState<string | null>(null);
  const policy = useChangePolicy(userId, expanded || editable);
  const update = useUpdateChangePolicy();
  const inputId = useId();
  const panelId = useId();
  const value = draft ?? String(policy.data?.cutoff_hours ?? "");
  const hours = Number(value);
  const valid = value.trim() !== "" && Number.isSafeInteger(hours) && hours >= 0;

  return (
    <div className="space-y-3 rounded-xl border border-border bg-card p-4">
      {editable ? (
        <h2 className="font-serif text-2xl font-bold">Prazo de alteração pelo titular</h2>
      ) : (
        <button
          type="button"
          aria-expanded={expanded}
          aria-controls={panelId}
          className="font-medium text-accent underline"
          onClick={() => setExpanded(!expanded)}
        >
          Consultar prazo para cancelar ou remarcar
        </button>
      )}
      {(editable || expanded) && (
        <div id={panelId} className="space-y-3">
          {policy.isLoading && <p role="status">Carregando prazo...</p>}
          {policy.isError && (
            <p role="alert">
              {policy.error?.message ?? "Não foi possível acessar o prazo de alteração."}
            </p>
          )}
          {policy.isError && (
            <Button variant="outline" onClick={() => void policy.refetch()}>
              Tentar novamente
            </Button>
          )}
          {policy.data && (
            <>
              <p className="text-sm text-muted-foreground">
                {policy.data.cutoff_hours === 0 ? (
                  "O titular pode cancelar ou remarcar até o início do atendimento."
                ) : (
                  <>
                    O titular pode cancelar ou remarcar até{" "}
                    <strong>
                      {policy.data.cutoff_hours} {policy.data.cutoff_hours === 1 ? "hora" : "horas"}
                    </strong>{" "}
                    antes do atendimento.
                  </>
                )}
              </p>
              {editable && (
                <form
                  className="space-y-3"
                  onSubmit={(event) => {
                    event.preventDefault();
                    if (!valid || update.isPending || hours === policy.data?.cutoff_hours) return;
                    update.mutate(hours, { onSuccess: () => setDraft(null) });
                  }}
                >
                  <Label htmlFor={inputId}>Antecedência mínima (horas)</Label>
                  <Input
                    id={inputId}
                    className="max-w-36"
                    type="number"
                    min="0"
                    step="1"
                    value={value}
                    onChange={(event) => {
                      setDraft(event.target.value);
                      update.reset();
                    }}
                    required
                    disabled={update.isPending}
                  />
                  <Button
                    type="submit"
                    disabled={!valid || update.isPending || hours === policy.data.cutoff_hours}
                  >
                    {update.isPending ? "Salvando..." : "Salvar prazo"}
                  </Button>
                  {update.isSuccess && update.data && (
                    <p role="status">
                      Prazo atualizado para {update.data.cutoff_hours} h de antecedência.
                    </p>
                  )}
                  {update.isError && (
                    <p role="alert">
                      {update.error?.message ?? "Não foi possível salvar o prazo."}
                    </p>
                  )}
                </form>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}
