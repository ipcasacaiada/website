import {
  extractRecifeMonthKey,
  formatPeriodLabel,
  isPastoralKind,
  isValidSlug,
  PERIOD_PATTERN,
  PUBLIC_ID_PATTERN,
  TIMESTAMP_PATTERN,
  type PastoralKind,
  type PublicDevotionalSummary,
} from "./model";

export type LibraryQuery = Readonly<{
  search: string;
  kind: PastoralKind | "all";
  author: string;
  period: string;
  page: number;
  pageSize: number;
}>;

export type LibraryPeriod = Readonly<{ value: string; label: string }>;

export type LibraryPage = Readonly<{
  contractVersion: 1;
  query: LibraryQuery;
  items: PublicDevotionalSummary[];
  total: number;
  pageCount: number;
  authors: string[];
  periods: LibraryPeriod[];
}>;

export const defaultLibraryQuery: LibraryQuery = Object.freeze({
  search: "",
  kind: "all",
  author: "all",
  period: "all",
  page: 1,
  pageSize: 12,
});

export class LibraryContractError extends Error {
  constructor() {
    super("Contrato público da biblioteca incompatível.");
    this.name = "LibraryContractError";
  }
}

function invalid(): never {
  throw new LibraryContractError();
}

function record(value: unknown, fields: readonly string[]): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) invalid();
  const proto: unknown = Object.getPrototypeOf(value);
  if (proto !== Object.prototype && proto !== null) invalid();
  const keys = Reflect.ownKeys(value);
  if (
    keys.length !== fields.length ||
    keys.some((key) => typeof key !== "string" || !fields.includes(key))
  ) {
    invalid();
  }
  if (Object.values(Object.getOwnPropertyDescriptors(value)).some((d) => d.get || d.set)) {
    invalid();
  }
  return value as Record<string, unknown>;
}

function positive(value: unknown): number {
  if (!Number.isSafeInteger(value) || (value as number) < 1) invalid();
  return value as number;
}

function nonnegative(value: unknown): number {
  if (!Number.isSafeInteger(value) || (value as number) < 0) invalid();
  return value as number;
}

function text(value: unknown, allowEmpty = false): string {
  if (typeof value !== "string" || (!allowEmpty && !value.trim())) invalid();
  return value;
}

function month(value: unknown): string {
  const result = text(value);
  if (result !== "all" && !PERIOD_PATTERN.test(result)) invalid();
  return result;
}

function timestamp(value: unknown): string {
  const result = text(value);
  if (!TIMESTAMP_PATTERN.test(result) || !Number.isFinite(Date.parse(result))) invalid();
  return result;
}

function publicKind(value: unknown): PastoralKind {
  if (!isPastoralKind(value)) invalid();
  return value;
}

export function parseLibraryQuery(input: unknown): LibraryQuery {
  const q = record(input, ["search", "kind", "author", "period", "page", "pageSize"]);
  const pageSize = positive(q.pageSize);
  if (pageSize > 50) invalid();
  const page = positive(q.page);
  if (!Number.isSafeInteger((page - 1) * pageSize)) invalid();
  return {
    search: text(q.search, true),
    kind: q.kind === "all" ? "all" : publicKind(q.kind),
    author: text(q.author),
    period: month(q.period),
    page,
    pageSize,
  };
}

function parseSummary(input: unknown): PublicDevotionalSummary {
  const row = record(input, [
    "id",
    "slug",
    "kind",
    "title",
    "summary",
    "authorDisplayName",
    "publishedAt",
  ]);
  const id = text(row.id);
  if (!PUBLIC_ID_PATTERN.test(id)) invalid();
  const slug = text(row.slug);
  if (!isValidSlug(slug)) invalid();
  return {
    id,
    slug,
    kind: publicKind(row.kind),
    title: text(row.title),
    summary: text(row.summary, true),
    authorDisplayName: text(row.authorDisplayName),
    publishedAt: timestamp(row.publishedAt),
  };
}

/**
 * Ordenação idêntica à referência `comparePublicRows` e `cms_library_page_e01`:
 * publishedAt DESC (com precisão até microssegundos), desempate por id ASC.
 */
export function comparePublicRows(
  a: Pick<PublicDevotionalSummary, "publishedAt" | "id">,
  b: Pick<PublicDevotionalSummary, "publishedAt" | "id">,
): number {
  if (!a.publishedAt || !b.publishedAt) return Number(!!b.publishedAt) - Number(!!a.publishedAt);
  const parseTime = (value: string) => {
    const fraction = /\.(\d{1,6})(?=Z|[+-]\d\d:\d\d$)/.exec(value)?.[1] ?? "";
    const seconds = fraction ? value.replace(`.${fraction}`, "") : value;
    return [Date.parse(seconds), Number(fraction.padEnd(6, "0"))] as const;
  };
  const [aSecond, aMicro] = parseTime(a.publishedAt);
  const [bSecond, bMicro] = parseTime(b.publishedAt);
  return bSecond - aSecond || bMicro - aMicro || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
}

export function parseLibraryPage(input: unknown, expectedQuery: LibraryQuery): LibraryPage {
  const raw = record(input, [
    "contractVersion",
    "query",
    "items",
    "total",
    "pageCount",
    "authors",
    "periods",
  ]);
  if (raw.contractVersion !== 1) invalid();
  const query = parseLibraryQuery(raw.query);
  if (JSON.stringify(query) !== JSON.stringify(expectedQuery)) invalid();
  if (!Array.isArray(raw.items) || !Array.isArray(raw.authors) || !Array.isArray(raw.periods)) {
    invalid();
  }
  const total = nonnegative(raw.total);
  const pageCount = nonnegative(raw.pageCount);
  if (pageCount !== Math.ceil(total / query.pageSize)) invalid();
  const expectedLength = Math.min(
    query.pageSize,
    Math.max(0, total - (query.page - 1) * query.pageSize),
  );
  if (raw.items.length !== expectedLength) invalid();
  const items = raw.items.map(parseSummary);
  if (new Set(items.map((item) => item.id)).size !== items.length) invalid();
  if (items.some((item, index) => index > 0 && comparePublicRows(items[index - 1], item) > 0)) {
    invalid();
  }
  const authors = raw.authors.map((author) => text(author));
  if (new Set(authors).size !== authors.length) invalid();
  const periods = raw.periods.map((entry) => {
    const item = record(entry, ["value", "label"]);
    const value = month(item.value);
    if (value === "all") invalid();
    return { value, label: text(item.label) };
  });
  if (new Set(periods.map((item) => item.value)).size !== periods.length) invalid();
  if (periods.some((item, index) => index > 0 && periods[index - 1].value < item.value)) {
    invalid();
  }
  return { contractVersion: 1, query, items, total, pageCount, authors, periods };
}

/**
 * Aplica busca (`pt-BR` case-insensitive em título + resumo), filtros (tipo, autoria, mês em America/Recife),
 * paginação e facetas (autores ordenados por publicação mais recente; meses ordenados descrescente)
 * espelhando exatamente `public.cms_library_page_e01` da referência.
 */
export function buildLibraryPage(
  publishedCorpus: readonly PublicDevotionalSummary[],
  rawQuery: LibraryQuery,
): LibraryPage {
  const query = parseLibraryQuery(rawQuery);
  const sorted = [...publishedCorpus].sort(comparePublicRows);

  // Facetas de todo o corpus publicado (não restringidas pelos filtros ativos).
  const authors: string[] = [];
  const seenAuthors = new Set<string>();
  const monthKeys = new Set<string>();

  for (const item of sorted) {
    if (!seenAuthors.has(item.authorDisplayName)) {
      seenAuthors.add(item.authorDisplayName);
      authors.push(item.authorDisplayName);
    }
    const monthKey = extractRecifeMonthKey(item.publishedAt);
    if (PERIOD_PATTERN.test(monthKey)) {
      monthKeys.add(monthKey);
    }
  }

  const periods: LibraryPeriod[] = Array.from(monthKeys)
    .sort((a, b) => (a < b ? 1 : a > b ? -1 : 0))
    .map((value) => ({ value, label: formatPeriodLabel(value) }));

  const needle = query.search.toLocaleLowerCase("pt-BR");

  const matched = sorted.filter((item) => {
    if (query.kind !== "all" && item.kind !== query.kind) return false;
    if (query.author !== "all" && item.authorDisplayName !== query.author) return false;
    if (query.period !== "all" && extractRecifeMonthKey(item.publishedAt) !== query.period) {
      return false;
    }
    if (
      needle !== "" &&
      !`${item.title} ${item.summary}`.toLocaleLowerCase("pt-BR").includes(needle)
    ) {
      return false;
    }
    return true;
  });

  const total = matched.length;
  const pageCount = Math.ceil(total / query.pageSize);
  const offset = (query.page - 1) * query.pageSize;
  const items = offset < total ? matched.slice(offset, offset + query.pageSize) : [];

  return parseLibraryPage(
    {
      contractVersion: 1,
      query,
      items,
      total,
      pageCount,
      authors,
      periods,
    },
    query,
  );
}
