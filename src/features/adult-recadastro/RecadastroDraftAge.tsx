const NOTICE_AGE_MS = 75 * 24 * 60 * 60 * 1000;

const savedDateFormatter = new Intl.DateTimeFormat("pt-BR", {
  dateStyle: "short",
  timeStyle: "short",
  timeZone: "America/Recife",
});

export function RecadastroDraftAge({ lastSavedAt }: { lastSavedAt: string }) {
  const saved = Date.parse(lastSavedAt);
  if (!Number.isFinite(saved)) return null;
  const old = Date.now() - saved >= NOTICE_AGE_MS;

  return (
    <div className="space-y-1 text-sm text-muted-foreground">
      <p>
        Última alteração salva em{" "}
        <time dateTime={lastSavedAt}>{savedDateFormatter.format(saved)}</time>.
      </p>
      {old && (
        <p className="font-medium text-foreground">
          Este rascunho está sem alterações salvas há pelo menos 75 dias.
        </p>
      )}
    </div>
  );
}
