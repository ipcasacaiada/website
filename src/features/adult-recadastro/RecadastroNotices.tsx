import { useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { listRecadastroNotices, markRecadastroNoticeRead } from "./api";
import type { RecadastroNoticeItem } from "./types";

export function RecadastroNotices({ compact = false }: { compact?: boolean }) {
  const { user, loading } = useAuth();
  return user && !loading ? (
    <RecipientRecadastroNotices key={user.id} accountId={user.id} compact={compact} />
  ) : null;
}

function RecipientRecadastroNotices({
  accountId,
  compact,
}: {
  accountId: string;
  compact: boolean;
}) {
  const [items, setItems] = useState<RecadastroNoticeItem[] | null>(null);
  const [retry, setRetry] = useState(0);
  const [opening, setOpening] = useState(false);
  const [error, setError] = useState("");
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
      setError("");
      setItems(null);
      void listRecadastroNotices(accountId, signal)
        .then((result) => {
          if (!signal.aborted) setItems(result);
        })
        .catch(() => {
          if (!signal.aborted) setError("Não foi possível consultar os avisos cadastrais.");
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
  }, [accountId, retry]);

  async function open(notice: RecadastroNoticeItem) {
    setOpening(true);
    setError("");
    try {
      await markRecadastroNoticeRead(accountId, notice.id);
      if (active.current) {
        await navigate({ to: "/dashboard/meus-dados" });
      }
    } catch {
      if (active.current) setError("Não foi possível abrir este aviso.");
    } finally {
      if (active.current) setOpening(false);
    }
  }

  const visible = compact ? items?.slice(0, 3) : items;
  if (compact && !error && (!visible || visible.length === 0)) return null;

  return (
    <section aria-label="Avisos cadastrais" className="space-y-2">
      <h2 className="font-semibold text-primary">Avisos cadastrais</h2>
      {error && (
        <p role="alert" className="text-xs text-destructive">
          {error}{" "}
          <button type="button" className="underline" onClick={() => setRetry((n) => n + 1)}>
            Atualizar avisos
          </button>
        </p>
      )}
      {!error && !items && (
        <p role="status" className="text-xs text-muted-foreground">
          Consultando avisos…
        </p>
      )}
      {visible && visible.length === 0 && (
        <p className="text-sm text-muted-foreground">Nenhum aviso cadastral no momento.</p>
      )}
      {visible && visible.length > 0 && (
        <ul className="divide-y divide-border">
          {visible.map((notice) => (
            <li key={notice.id} className="py-2">
              <button
                type="button"
                disabled={opening}
                onClick={() => void open(notice)}
                className="text-left text-xs font-medium text-primary underline"
              >
                {notice.title}
              </button>
              <p className="text-xs text-muted-foreground">{notice.body}</p>
              {notice.read && <span className="text-[11px] text-muted-foreground">Lido</span>}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
