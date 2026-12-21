import { describe, expect, it } from "vitest";
import {
  computeSelfChangeUntilIso,
  formatRecifeNotificationSlot,
  isSelfChangeAllowed,
  minutesToTimeString,
  parseTimeToMinutes,
  recifeDateTimeToUtcMs,
  todayInRecife,
  validateAndPreviewRecifePeriod,
} from "./recife";

describe("pastoral-office recife time & cutoff helpers", () => {
  it("parses and formats HH:MM time values cleanly", () => {
    expect(parseTimeToMinutes("08:30")).toBe(510);
    expect(parseTimeToMinutes("23:59")).toBe(1439);
    expect(parseTimeToMinutes("24:00")).toBeNull();
    expect(parseTimeToMinutes("invalid")).toBeNull();
    expect(minutesToTimeString(510)).toBe("08:30");
  });

  it("converts America/Recife date/time to UTC-3 epoch ms and formats notifications", () => {
    const ms = recifeDateTimeToUtcMs("2030-07-02", "15:00");
    expect(ms).toBe(Date.UTC(2030, 6, 2, 18, 0, 0));
    expect(recifeDateTimeToUtcMs("2030-02-30", "15:00")).toBeNull();
    expect(formatRecifeNotificationSlot("2030-07-02", "15:00", "16:00")).toBe(
      "02/07/2030 das 15:00 às 16:00",
    );
    expect(todayInRecife(new Date("2030-07-02T02:30:00.000Z"))).toBe("2030-07-01");
  });

  it("enforces inclusive cutoff boundary down to 1ms on each side", () => {
    // Consulta às 15:00 Recife (18:00 UTC) -> limite inclusivo às 03:00 Recife (06:00 UTC).
    const startsAtMs = recifeDateTimeToUtcMs("2030-07-02", "15:00")!;
    const exactLimitMs = recifeDateTimeToUtcMs("2030-07-02", "03:00")!;

    expect(computeSelfChangeUntilIso(startsAtMs, 12)).toBe("2030-07-02T06:00:00.000Z");
    expect(isSelfChangeAllowed(startsAtMs, 12, exactLimitMs - 1)).toBe(true);
    expect(isSelfChangeAllowed(startsAtMs, 12, exactLimitMs)).toBe(true);
    expect(isSelfChangeAllowed(startsAtMs, 12, exactLimitMs + 1)).toBe(false);

    // Prazo 0h permite até exatamente o início, inclusive.
    expect(isSelfChangeAllowed(startsAtMs, 0, startsAtMs)).toBe(true);
    expect(isSelfChangeAllowed(startsAtMs, 0, startsAtMs + 1)).toBe(false);

    // Prazo negativo ou overflow rejeitado.
    expect(isSelfChangeAllowed(startsAtMs, -1, exactLimitMs)).toBe(false);
    expect(isSelfChangeAllowed(startsAtMs, 1_000_000_000, exactLimitMs)).toBe(false);
  });

  it("validates and previews Recife periods with exact duration multiples and limits", () => {
    const now = new Date("2030-07-01T15:00:00.000Z");

    const ok = validateAndPreviewRecifePeriod({
      recifeDate: "2030-07-02",
      startTime: "14:00",
      endTime: "16:00",
      slotDurationMinutes: 60,
      now,
    });
    expect(ok.valid).toBe(true);
    expect(ok.previewSlots).toEqual([
      { start: "14:00", end: "15:00" },
      { start: "15:00", end: "16:00" },
    ]);

    const nonMultiple = validateAndPreviewRecifePeriod({
      recifeDate: "2030-07-02",
      startTime: "14:00",
      endTime: "15:30",
      slotDurationMinutes: 60,
      now,
    });
    expect(nonMultiple.valid).toBe(false);

    const tooMany = validateAndPreviewRecifePeriod({
      recifeDate: "2030-07-02",
      startTime: "08:00",
      endTime: "16:00",
      slotDurationMinutes: 15,
      now,
    });
    expect(tooMany.valid).toBe(false);

    const past = validateAndPreviewRecifePeriod({
      recifeDate: "2030-07-01",
      startTime: "12:00",
      endTime: "13:00",
      slotDurationMinutes: 60,
      now,
    });
    expect(past.valid).toBe(false);
  });
});
