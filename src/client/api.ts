export interface ApiError {
  ok: false;
  error: string;
}

export async function api<T>(path: string, options: RequestInit = {}): Promise<T> {
  const response = await fetch(path, {
    credentials: "same-origin",
    headers: { "Content-Type": "application/json", ...(options.headers ?? {}) },
    ...options,
  });

  const data = (await response.json().catch(() => null)) as T | ApiError | null;
  if (!response.ok || !data) {
    const message =
      data && typeof data === "object" && "error" in data
        ? data.error
        : "Não foi possível concluir a operação";
    throw new Error(message);
  }
  return data as T;
}

export function post<T>(path: string, body?: unknown): Promise<T> {
  return api<T>(path, { method: "POST", body: JSON.stringify(body ?? {}) });
}

export function patch<T>(path: string, body: unknown): Promise<T> {
  return api<T>(path, { method: "PATCH", body: JSON.stringify(body) });
}
