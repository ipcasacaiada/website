import { useEffect, useState } from "react";
import { formatRecifeTimestamp } from "./recife";

export function useDeadlinePassed(iso: string | null) {
  const deadline = iso ? Date.parse(iso) : NaN;
  const passed = Date.now() > deadline;
  const [, setTick] = useState(0);
  useEffect(() => {
    if (!Number.isFinite(deadline) || passed) return;
    let timer: ReturnType<typeof setTimeout>;
    const schedule = () => {
      const remaining = deadline - Date.now() + 1;
      if (remaining <= 0) setTick((tick) => tick + 1);
      else timer = setTimeout(schedule, Math.min(remaining, 2_147_483_647));
    };
    schedule();
    return () => clearTimeout(timer);
  }, [deadline, passed]);
  return passed;
}

export function BookingDeadline({ until, expired }: { until: string; expired: boolean }) {
  return (
    <p className="text-sm text-muted-foreground">
      {expired
        ? "O prazo para alterar pelo portal terminou em "
        : "Você pode cancelar ou remarcar até "}
      <strong>{formatRecifeTimestamp(until)} (Recife)</strong>.{" "}
      {expired && (
        <>
          Para cancelar ou remarcar, ligue para a Secretaria pelo{" "}
          <a className="font-medium text-accent underline" href="tel:+558134323629">
            (81) 3432-3629
          </a>{" "}
          ou fale com o atendente.
        </>
      )}
    </p>
  );
}
