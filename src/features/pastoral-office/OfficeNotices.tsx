import { Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { useAuth } from "@/contexts/AuthContext";

type Notice = { id: string; title: string; body: string; read: boolean; tab: "pastor" | "meus" };
type Page = { items: Notice[]; next: string | null };
const endpoint = "/api/gabinete/avisos";

export function OfficeNotices({ compact = false }: { compact?: boolean }) {
  const { user, loading } = useAuth();
  return user && !loading ? <RecipientNotices key={user.id} compact={compact} /> : null;
}

function RecipientNotices({ compact }: { compact: boolean }) {
  const [cursors, setCursors] = useState<string[]>([]);
  const before = cursors.at(-1);
  const [page, setPage] = useState<Page | null>(null);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  const [opening, setOpening] = useState(false);
  const active = useRef(false);
  const navigate = useNavigate();

  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
    };
  }, []);

  useEffect(() => {
    let controller: AbortController;
    function load() {
      controller?.abort();
      controller = new AbortController();
      const { signal } = controller;
      setPage(null);
      setError("");
      void fetch(before ? endpoint + "?before=" + encodeURIComponent(before) : endpoint, {
        credentials: "same-origin",
        cache: "no-store",
        signal,
      })
        .then(async (response) => {
          if (!response.ok) throw new Error();
          const result: Page = await response.json();
          if (!signal.aborted) setPage(result);
        })
        .catch(() => {
          if (!signal.aborted) setError("Não foi possível consultar os avisos do gabinete.");
        });
    }
    load();
    window.addEventListener("focus", load);
    window.addEventListener("pageshow", load);
    return () => {
      controller.abort();
      window.removeEventListener("focus", load);
      window.removeEventListener("pageshow", load);
    };
  }, [before, retry]);

  async function open(notice: Notice) {
    setOpening(true);
    setError("");
    try {
      const result = await fetch(endpoint + "?id=" + encodeURIComponent(notice.id), {
        method: "PATCH",
        credentials: "same-origin",
        cache: "no-store",
      });
      if (!result.ok) throw new Error();
      if (active.current)
        await navigate({ to: "/dashboard/gabinete", search: { aba: notice.tab } });
    } catch {
      if (active.current) setError("Não foi possível abrir este aviso. Tente novamente.");
    } finally {
      if (active.current) setOpening(false);
    }
  }

  const items = compact ? page?.items.slice(0, 3) : page?.items;
  return (
    <section aria-label="Avisos do gabinete" className="space-y-2">
      <h2 className="font-semibold text-primary">Avisos do gabinete</h2>
      {error && (
        <div role="alert">
          {error}{" "}
          <button type="button" className="underline" onClick={() => setRetry((n) => n + 1)}>
            Atualizar avisos
          </button>
        </div>
      )}
      {!page && !error && <p role="status">Consultando avisos…</p>}
      {items?.length === 0 && (
        <p className="text-sm text-muted-foreground">Nenhum aviso de gabinete nesta página.</p>
      )}
      {items && items.length > 0 && (
        <ul className="divide-y divide-border">
          {items.map((notice) => (
            <li key={notice.id} className="py-2">
              <button
                type="button"
                disabled={opening}
                onClick={() => void open(notice)}
                className="text-left font-medium text-primary underline"
              >
                {notice.title}
              </button>
              <p className="text-sm">{notice.body}</p>
              {notice.read && <span className="text-xs text-muted-foreground">Lido</span>}
            </li>
          ))}
        </ul>
      )}
      {compact && page && page.items.length > 3 && (
        <Link to="/dashboard/avisos" className="underline">
          Ver todos os avisos do gabinete
        </Link>
      )}
      {!compact && (
        <div className="flex gap-4">
          {before && (
            <button
              type="button"
              className="underline"
              onClick={() => setCursors((stack) => stack.slice(0, -1))}
            >
              Avisos mais recentes
            </button>
          )}
          {page?.next && (
            <button
              type="button"
              className="underline"
              onClick={() => setCursors((stack) => [...stack, page.next!])}
            >
              Avisos anteriores
            </button>
          )}
        </div>
      )}
    </section>
  );
}
