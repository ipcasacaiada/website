import { defaultParseSearch, defaultStringifySearch } from "@tanstack/react-router";
import { isPastoralKind, PERIOD_PATTERN, type PastoralKind } from "./model";
import { defaultLibraryQuery, type LibraryQuery } from "./library-query";

// O formulário nativo (sem JS) e os links de retorno transportam apenas os filtros públicos da biblioteca.
export const librarySearchMaxLength = 256;

export type LibraryLocation = {
  buscaPastoral?: string;
  tipo?: PastoralKind;
  autoriaPastoral?: string;
  periodo?: string;
  pagina?: number;
};

export function libraryLocation(values: Record<string, unknown>): LibraryLocation {
  const { buscaPastoral, tipo, autoriaPastoral, periodo, pagina } = values;
  const parsedPage =
    typeof pagina === "number"
      ? pagina
      : typeof pagina === "string" && /^\d+$/.test(pagina)
        ? Number(pagina)
        : undefined;

  return {
    buscaPastoral:
      typeof buscaPastoral === "string" &&
      buscaPastoral.length > 0 &&
      buscaPastoral.length <= librarySearchMaxLength
        ? buscaPastoral
        : undefined,
    tipo: isPastoralKind(tipo) ? tipo : undefined,
    // O contrato de autoria permite até 120 caracteres Unicode (até 240 unidades UTF-16).
    autoriaPastoral:
      typeof autoriaPastoral === "string" &&
      autoriaPastoral.trim() &&
      autoriaPastoral !== "all" &&
      autoriaPastoral.length <= 240
        ? autoriaPastoral
        : undefined,
    periodo: typeof periodo === "string" && PERIOD_PATTERN.test(periodo) ? periodo : undefined,
    pagina:
      typeof parsedPage === "number" &&
      Number.isSafeInteger(parsedPage) &&
      parsedPage > 1 &&
      Number.isSafeInteger((parsedPage - 1) * defaultLibraryQuery.pageSize)
        ? parsedPage
        : undefined,
  };
}

export function libraryQueryFromLocation(location: LibraryLocation): LibraryQuery {
  return {
    search: location.buscaPastoral ?? "",
    kind: location.tipo ?? "all",
    author: location.autoriaPastoral ?? "all",
    period: location.periodo ?? "all",
    page: location.pagina ?? 1,
    pageSize: defaultLibraryQuery.pageSize,
  };
}

export function libraryQueryLocation(query: LibraryQuery): LibraryLocation {
  return libraryLocation({
    buscaPastoral: query.search,
    tipo: query.kind,
    autoriaPastoral: query.author,
    periodo: query.period,
    pagina: query.page,
  });
}

export function libraryQuerySuffix(query: LibraryQuery): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(libraryQueryLocation(query))) {
    if (value !== undefined) params.set(key, String(value));
  }
  return params.size ? `?${params}` : "";
}

// Valores enviados por formulários GET nativos são texto literal, inclusive números e aspas.
const textFields = ["buscaPastoral", "autoriaPastoral"] as const;

export function parseCatalogueSearch(search: string) {
  const params = new URLSearchParams(search);
  if (!textFields.some((key) => params.has(key))) return defaultParseSearch(search);
  const literals: Record<string, string> = {};
  for (const key of textFields) {
    const values = params.getAll(key);
    if (values.length === 1) literals[key] = values[0];
    params.delete(key);
  }
  return Object.assign(defaultParseSearch(params.toString()), literals);
}

export function stringifyCatalogueSearch(values: Record<string, unknown>) {
  if (!textFields.some((key) => Object.hasOwn(values, key))) {
    return defaultStringifySearch(values);
  }
  const params = new URLSearchParams(defaultStringifySearch(values));
  for (const key of textFields) {
    const value = values[key];
    if (typeof value === "string") params.set(key, value);
    else params.delete(key);
  }
  return params.size ? `?${params}` : "";
}
