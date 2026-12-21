interface Metric {
  key: "bytes" | "reads" | "writes";
  warning: "normal" | "aviso" | "atenção" | "crítico" | "ritmo alto";
  value: number;
  limit: number;
}
export function summarize(
  usage: { bytes: number; reads: number; writes: number },
  options: { storageRate: number; recent: { reads: number; writes: number } },
): Metric[];
export function report(metrics: Metric[]): string;
