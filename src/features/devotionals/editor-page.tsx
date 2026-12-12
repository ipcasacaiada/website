import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { Link, useBlocker } from "@tanstack/react-router";
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  BookOpen,
  ExternalLink,
  Eye,
  FileEdit,
  Plus,
  RefreshCw,
  ShieldAlert,
  Trash2,
} from "lucide-react";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useAuth } from "@/contexts/AuthContext";
import { EditorialSecondFactor } from "@/features/editorial-auth/EditorialSecondFactor";
import { getEditorialMfaState } from "@/server/editorial-mfa/server-fns";
import {
  DEVOTIONAL_LIMITS,
  editorialGateCode,
  formatRecifeDate,
  newEmptyDraft,
  PASTORAL_KIND_LABELS,
  PASTORAL_KINDS,
  PASTORAL_STATUS_LABELS,
  validateDraftForEditor,
  type ContentBlock,
  type DevotionalDraftFields,
  type DevotionalPermissions,
  type EditorDevotionalDocument,
  type EditorDevotionalEntry,
  type PastoralKind,
} from "./model";
import { DevotionalArticleBody } from "./public-pages";

const API_BASE = "/api/devocionais";

type AccessError = {
  status: number;
  message: string;
};

export function DevotionalDashboardLink() {
  const { user, roles } = useAuth();
  const [allowedAccount, setAllowedAccount] = useState<string>();
  const candidate =
    user && roles.some((role) => ["admin", "pastor", "presbitero"].includes(role))
      ? user.id
      : undefined;

  useEffect(() => {
    let current = true;
    setAllowedAccount(undefined);
    if (candidate) {
      getEditorialMfaState({ data: { scope: "pastoral" } })
        .then((state) => {
          if (
            current &&
            ["needs_enrollment", "needs_verification", "verified", "misconfigured"].includes(
              state.status,
            )
          ) {
            setAllowedAccount(candidate);
          }
        })
        .catch(() => undefined);
    }
    return () => {
      current = false;
    };
  }, [candidate]);

  if (!candidate || allowedAccount !== candidate) return null;

  return (
    <section
      aria-labelledby="devotionals-manage-heading"
      className="mb-8 flex flex-col gap-3 rounded-xl border border-border bg-card p-5 sm:flex-row sm:items-center sm:justify-between"
    >
      <div className="space-y-1">
        <div className="flex items-center gap-2 text-accent">
          <BookOpen className="h-4 w-4" aria-hidden="true" />
          <span className="text-xs font-bold uppercase tracking-wider">Conteúdo pastoral</span>
        </div>
        <h2 id="devotionals-manage-heading" className="font-serif text-xl font-bold text-primary">
          Devocionais e estudos
        </h2>
        <p className="text-sm text-muted-foreground">
          Prepare rascunhos privados, revise a prévia e publique ou retire textos pastorais do site.
        </p>
      </div>
      <Button asChild className="shrink-0 bg-accent text-accent-foreground hover:bg-accent/90">
        <Link to="/dashboard/devocionais">Gerenciar devocionais</Link>
      </Button>
    </section>
  );
}

function BlockEditor({
  block,
  index,
  total,
  disabled,
  onChange,
  onMove,
  onRemove,
}: {
  block: ContentBlock;
  index: number;
  total: number;
  disabled: boolean;
  onChange: (next: ContentBlock) => void;
  onMove: (delta: -1 | 1) => void;
  onRemove: () => void;
}) {
  const typeLabel =
    block.type === "paragraph"
      ? "Parágrafo"
      : block.type === "heading"
        ? `Subtítulo H${block.level}`
        : block.type === "list"
          ? block.ordered
            ? "Lista numerada"
            : "Lista com marcadores"
          : "Link";

  return (
    <div className="space-y-3 rounded-lg border border-border bg-muted/20 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          Trecho {index + 1} · {typeLabel}
        </span>
        <div className="flex items-center gap-1">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            disabled={disabled || index === 0}
            aria-label={`Mover trecho ${index + 1} para cima`}
            onClick={() => onMove(-1)}
          >
            <ArrowUp className="h-4 w-4" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            disabled={disabled || index === total - 1}
            aria-label={`Mover trecho ${index + 1} para baixo`}
            onClick={() => onMove(1)}
          >
            <ArrowDown className="h-4 w-4" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            disabled={disabled || total <= 1}
            aria-label={`Remover trecho ${index + 1}`}
            onClick={onRemove}
          >
            <Trash2 className="h-4 w-4 text-destructive" />
          </Button>
        </div>
      </div>

      {block.type === "paragraph" && (
        <textarea
          rows={4}
          disabled={disabled}
          maxLength={DEVOTIONAL_LIMITS.blockText}
          value={block.text}
          onChange={(event) => onChange({ ...block, text: event.target.value })}
          placeholder="Escreva o parágrafo do texto pastoral…"
          className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
        />
      )}

      {block.type === "heading" && (
        <div className="grid gap-3 sm:grid-cols-[120px_1fr]">
          <select
            disabled={disabled}
            value={block.level}
            aria-label={`Nível do subtítulo do trecho ${index + 1}`}
            onChange={(event) =>
              onChange({ ...block, level: Number(event.target.value) === 3 ? 3 : 2 })
            }
            className="h-10 rounded-md border border-input bg-background px-3 text-sm"
          >
            <option value={2}>Seção (H2)</option>
            <option value={3}>Subseção (H3)</option>
          </select>
          <input
            type="text"
            disabled={disabled}
            maxLength={DEVOTIONAL_LIMITS.blockText}
            value={block.text}
            onChange={(event) => onChange({ ...block, text: event.target.value })}
            placeholder="Título da seção"
            className="h-10 rounded-md border border-input bg-background px-3 text-sm"
          />
        </div>
      )}

      {block.type === "list" && (
        <div className="space-y-2">
          <div className="flex items-center gap-3">
            <label className="inline-flex items-center gap-2 text-xs font-medium text-muted-foreground">
              <input
                type="checkbox"
                disabled={disabled}
                checked={block.ordered}
                onChange={(event) => onChange({ ...block, ordered: event.target.checked })}
              />
              Lista numerada
            </label>
          </div>
          {block.items.map((itemText, itemIndex) => (
            <div key={`${block.id}-${itemIndex}`} className="flex items-center gap-2">
              <input
                type="text"
                disabled={disabled}
                maxLength={DEVOTIONAL_LIMITS.blockText}
                value={itemText}
                onChange={(event) => {
                  const nextItems = [...block.items];
                  nextItems[itemIndex] = event.target.value;
                  onChange({ ...block, items: nextItems });
                }}
                placeholder={`Item ${itemIndex + 1}`}
                className="h-9 flex-1 rounded-md border border-input bg-background px-3 text-sm"
              />
              <Button
                type="button"
                variant="ghost"
                size="icon"
                disabled={disabled || block.items.length <= 1}
                aria-label={`Remover item ${itemIndex + 1}`}
                onClick={() => {
                  const nextItems = block.items.filter((_, idx) => idx !== itemIndex);
                  onChange({ ...block, items: nextItems });
                }}
              >
                <Trash2 className="h-3.5 w-3.5" />
              </Button>
            </div>
          ))}
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={disabled || block.items.length >= DEVOTIONAL_LIMITS.listItems}
            onClick={() => onChange({ ...block, items: [...block.items, ""] })}
          >
            <Plus className="mr-1 h-3.5 w-3.5" />
            Adicionar item
          </Button>
        </div>
      )}

      {block.type === "link" && (
        <div className="grid gap-3 sm:grid-cols-2">
          <input
            type="text"
            disabled={disabled}
            maxLength={DEVOTIONAL_LIMITS.blockText}
            value={block.text}
            onChange={(event) => onChange({ ...block, text: event.target.value })}
            placeholder="Texto visível do link"
            className="h-10 rounded-md border border-input bg-background px-3 text-sm"
          />
          <input
            type="text"
            disabled={disabled}
            maxLength={DEVOTIONAL_LIMITS.url}
            value={block.href}
            onChange={(event) => onChange({ ...block, href: event.target.value })}
            placeholder="https://... ou /agenda"
            className="h-10 rounded-md border border-input bg-background px-3 text-sm"
          />
        </div>
      )}
    </div>
  );
}

export function DevotionalEditorPage({ requestedItemId }: { requestedItemId?: string }) {
  const { user, loading: authLoading } = useAuth();
  const accountId = user?.id;

  const [capabilities, setCapabilities] = useState<DevotionalPermissions | null>(null);
  const [entries, setEntries] = useState<EditorDevotionalEntry[] | null>(null);
  const [accessError, setAccessError] = useState<AccessError | null>(null);

  const [selectedDoc, setSelectedDoc] = useState<EditorDevotionalDocument | null>(null);
  const [draft, setDraft] = useState<DevotionalDraftFields>(() => newEmptyDraft("devocional"));
  const [dirty, setDirty] = useState(false);
  const [previewMode, setPreviewMode] = useState(false);
  const [busy, setBusy] = useState(false);
  const [loadingItem, setLoadingItem] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [validationIssues, setValidationIssues] = useState<string[]>([]);
  const [conflictDetected, setConflictDetected] = useState(false);
  const [confirmWithdraw, setConfirmWithdraw] = useState(false);

  const writingRef = useRef(false);
  const [reloadNonce, setReloadNonce] = useState(0);
  const reload = useCallback(() => setReloadNonce((n) => n + 1), []);

  useBlocker({
    shouldBlockFn: () => {
      if (!dirty) return false;
      return !window.confirm("Há alterações não salvas no rascunho. Deseja sair mesmo assim?");
    },
  });

  const openItem = useCallback(async (id: string) => {
    setLoadingItem(true);
    setErrorMessage(null);
    setValidationIssues([]);
    setConflictDetected(false);
    setConfirmWithdraw(false);
    try {
      const response = await fetch(`${API_BASE}/editor/${encodeURIComponent(id)}`, {
        cache: "no-store",
        credentials: "same-origin",
      });
      if (!response.ok) {
        const body = (await response.json().catch(() => null)) as { error?: string } | null;
        setErrorMessage(body?.error ?? "Não foi possível carregar este texto.");
        return;
      }
      const doc = (await response.json()) as EditorDevotionalDocument;
      setSelectedDoc(doc);
      setDraft(doc.draft);
      setDirty(false);
      setPreviewMode(false);
    } catch {
      setErrorMessage("Não foi possível carregar este texto.");
    } finally {
      setLoadingItem(false);
    }
  }, []);

  useEffect(() => {
    if (authLoading) return;
    if (!accountId) {
      setEntries(null);
      setCapabilities(null);
      setAccessError({ status: 401, message: "Entre no portal para gerenciar devocionais." });
      return;
    }

    let current = true;
    setAccessError(null);

    const loadWorkspace = async () => {
      try {
        const accessRes = await fetch(`${API_BASE}/access`, {
          cache: "no-store",
          credentials: "same-origin",
        });
        if (!current) return;

        if (!accessRes.ok) {
          const body = await accessRes.json().catch(() => null);
          const gate = editorialGateCode(body);
          if (accessRes.status === 401) {
            setAccessError({ status: 401, message: "Entre no portal para gerenciar devocionais." });
          } else if (gate === "mfa_required" || gate === "misconfigured") {
            setAccessError({ status: 403, message: "" });
          } else if (accessRes.status === 403) {
            setAccessError({
              status: accessRes.status,
              message: "Sua conta não possui autorização para editar devocionais e estudos.",
            });
          } else {
            setAccessError({
              status: 503,
              message: "Área editorial temporariamente indisponível.",
            });
          }
          setEntries(null);
          setCapabilities(null);
          return;
        }

        const listRes = await fetch(`${API_BASE}/editor`, {
          cache: "no-store",
          credentials: "same-origin",
        });
        if (!current) return;
        if (!listRes.ok) {
          setAccessError({
            status: listRes.status,
            message: "Não foi possível carregar os textos pastorais.",
          });
          setEntries(null);
          return;
        }

        const data = (await listRes.json()) as {
          capabilities: DevotionalPermissions;
          items: EditorDevotionalEntry[];
        };
        setCapabilities(data.capabilities);
        setEntries(data.items);
        setAccessError(null);

        if (requestedItemId && data.items.some((item) => item.id === requestedItemId)) {
          await openItem(requestedItemId);
        }
      } catch {
        if (!current) return;
        setAccessError({
          status: 503,
          message: "Área editorial temporariamente indisponível.",
        });
      }
    };

    void loadWorkspace();
    return () => {
      current = false;
    };
  }, [accountId, authLoading, reloadNonce, requestedItemId, openItem]);

  const refreshListOnly = useCallback(async () => {
    const listRes = await fetch(`${API_BASE}/editor`, {
      cache: "no-store",
      credentials: "same-origin",
    });
    if (!listRes.ok) return;
    const data = (await listRes.json()) as {
      capabilities: DevotionalPermissions;
      items: EditorDevotionalEntry[];
    };
    setCapabilities(data.capabilities);
    setEntries(data.items);
  }, []);

  const startNewDraft = () => {
    if (dirty && !window.confirm("Descartar alterações não salvas do rascunho atual?")) {
      return;
    }
    setSelectedDoc(null);
    setDraft(newEmptyDraft("devocional"));
    setDirty(false);
    setPreviewMode(false);
    setStatusMessage(null);
    setErrorMessage(null);
    setValidationIssues([]);
    setConflictDetected(false);
    setConfirmWithdraw(false);
  };

  const selectEntry = (id: string) => {
    if (dirty && !window.confirm("Descartar alterações não salvas do rascunho atual?")) {
      return;
    }
    setStatusMessage(null);
    void openItem(id);
  };

  const updateDraft = (updater: (current: DevotionalDraftFields) => DevotionalDraftFields) => {
    setDraft(updater);
    setDirty(true);
    setStatusMessage(null);
    setConflictDetected(false);
  };

  const addBlock = (type: ContentBlock["type"]) => {
    const id = crypto.randomUUID();
    const block: ContentBlock =
      type === "paragraph"
        ? { id, type: "paragraph", text: "" }
        : type === "heading"
          ? { id, type: "heading", level: 2, text: "" }
          : type === "list"
            ? { id, type: "list", ordered: false, items: [""] }
            : { id, type: "link", text: "", href: "" };
    updateDraft((current) => ({ ...current, bodyBlocks: [...current.bodyBlocks, block] }));
  };

  const handleSaveDraft = async (event: FormEvent) => {
    event.preventDefault();
    if (writingRef.current) return;

    const issues = validateDraftForEditor(draft);
    if (issues.length > 0) {
      setValidationIssues(issues);
      setErrorMessage(null);
      return;
    }

    writingRef.current = true;
    setBusy(true);
    setValidationIssues([]);
    setErrorMessage(null);
    setStatusMessage(null);
    setConflictDetected(false);
    setConfirmWithdraw(false);

    try {
      const isCreate = !selectedDoc;
      const endpoint = isCreate
        ? `${API_BASE}/editor`
        : `${API_BASE}/editor/${encodeURIComponent(selectedDoc.id)}`;
      const method = isCreate ? "POST" : "PUT";
      const expectedRevision = isCreate ? 0 : selectedDoc.revision;

      const response = await fetch(endpoint, {
        method,
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ expectedRevision, draft }),
      });

      if (response.status === 401 || response.status === 403) {
        const body = (await response.json().catch(() => null)) as {
          error?: string;
          code?: string;
        } | null;
        if (editorialGateCode(body)) {
          reload();
          return;
        }
        setErrorMessage(body?.error ?? "Sem permissão para salvar este rascunho.");
        return;
      }

      if (response.status === 409) {
        setConflictDetected(true);
        setErrorMessage(
          "O conteúdo mudou em outra sessão ou aba. Recarregue o item antes de salvar novamente.",
        );
        return;
      }

      if (!response.ok) {
        const body = (await response.json().catch(() => null)) as { error?: string } | null;
        setErrorMessage(body?.error ?? "Não foi possível salvar o rascunho.");
        return;
      }

      const saved = (await response.json()) as EditorDevotionalDocument;
      setSelectedDoc(saved);
      setDraft(saved.draft);
      setDirty(false);
      setStatusMessage(
        saved.status === "published"
          ? "Rascunho salvo com sucesso. A versão pública continua preservada até você publicar as alterações."
          : "Rascunho salvo de forma privada.",
      );
      await refreshListOnly();
    } catch {
      setErrorMessage("Não foi possível salvar o rascunho agora.");
    } finally {
      writingRef.current = false;
      setBusy(false);
    }
  };

  const handleTransition = async (action: "publish" | "withdraw") => {
    if (!selectedDoc || writingRef.current) return;
    if (action === "publish" && dirty) {
      setErrorMessage("Salve as alterações do rascunho antes de publicar.");
      return;
    }

    writingRef.current = true;
    setBusy(true);
    setErrorMessage(null);
    setStatusMessage(null);
    setConflictDetected(false);

    try {
      const response = await fetch(`${API_BASE}/editor/${encodeURIComponent(selectedDoc.id)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ action, expectedRevision: selectedDoc.revision }),
      });

      if (response.status === 401 || response.status === 403) {
        const body = (await response.json().catch(() => null)) as {
          error?: string;
          code?: string;
        } | null;
        if (editorialGateCode(body)) {
          reload();
          return;
        }
        setErrorMessage(body?.error ?? "Sem permissão para executar esta ação.");
        return;
      }

      if (response.status === 409) {
        setConflictDetected(true);
        const body = (await response.json().catch(() => null)) as { error?: string } | null;
        setErrorMessage(
          body?.error ?? "O conteúdo mudou em outra sessão. Recarregue antes de continuar.",
        );
        return;
      }

      if (!response.ok) {
        const body = (await response.json().catch(() => null)) as { error?: string } | null;
        setErrorMessage(body?.error ?? "Não foi possível concluir a ação editorial.");
        return;
      }

      const updated = (await response.json()) as EditorDevotionalDocument;
      setSelectedDoc(updated);
      setDraft(updated.draft);
      setDirty(false);
      setConfirmWithdraw(false);
      setStatusMessage(
        action === "publish"
          ? "Texto publicado com sucesso na biblioteca pública."
          : "Texto retirado do site público. O rascunho permanece salvo de forma privada.",
      );
      await refreshListOnly();
    } catch {
      setErrorMessage("Não foi possível concluir a ação editorial.");
    } finally {
      writingRef.current = false;
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-background">
      <SiteHeader />

      <main className="mx-auto max-w-6xl space-y-6 px-4 py-10 md:px-8">
        <div className="space-y-2">
          <Link
            to="/dashboard"
            className="inline-flex items-center gap-2 text-sm text-muted-foreground transition-colors hover:text-accent"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Voltar ao portal
          </Link>
          <h1 className="font-serif text-3xl font-bold text-primary md:text-4xl">
            Gerenciar devocionais e estudos
          </h1>
          <p className="text-sm text-muted-foreground">
            Edição textual com rascunhos privados, prévia restrita e publicação explícita.
          </p>
        </div>

        {accountId && <EditorialSecondFactor scope="pastoral" onVerified={reload} />}

        {accessError ? (
          accessError.message && (
            <div
              role="alert"
              className="flex items-start gap-3 rounded-lg border border-destructive/40 bg-destructive/5 p-5"
            >
              <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-destructive" />
              <div className="space-y-3">
                <p className="text-sm font-medium text-destructive">{accessError.message}</p>
                {accessError.status >= 500 && (
                  <Button type="button" variant="outline" size="sm" onClick={reload}>
                    Tentar novamente
                  </Button>
                )}
              </div>
            </div>
          )
        ) : !entries || !capabilities ? (
          <p role="status" className="text-sm text-muted-foreground">
            Verificando acesso editorial e carregando textos pastorais…
          </p>
        ) : (
          <div className="grid gap-6 lg:grid-cols-[300px_1fr]">
            {/* Lista lateral de textos */}
            <aside className="space-y-4">
              <div className="rounded-lg border border-border bg-muted/30 p-3.5 text-xs leading-relaxed text-muted-foreground">
                {capabilities.canPublish
                  ? "Perfil com publicação: você pode editar rascunhos, publicar no site e retirar publicações."
                  : "Perfil de rascunho próprio: você pode criar e editar seus próprios rascunhos. A publicação e a retirada no site são feitas por um pastor ou administrador."}
              </div>

              <Button
                type="button"
                onClick={startNewDraft}
                disabled={busy}
                className="w-full gap-2"
              >
                <Plus className="h-4 w-4" />
                Novo texto
              </Button>

              <div className="space-y-2">
                <h2 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                  Textos ({entries.length})
                </h2>
                {entries.length === 0 ? (
                  <p className="rounded-lg border border-dashed border-border p-4 text-xs text-muted-foreground">
                    Nenhum texto cadastrado ainda.
                  </p>
                ) : (
                  <ul className="space-y-2">
                    {entries.map((entry) => {
                      const isSelected = selectedDoc?.id === entry.id;
                      return (
                        <li key={entry.id}>
                          <button
                            type="button"
                            onClick={() => selectEntry(entry.id)}
                            className={
                              isSelected
                                ? "w-full rounded-lg border border-accent bg-accent/5 p-3 text-left transition-colors"
                                : "w-full rounded-lg border border-border bg-card p-3 text-left transition-colors hover:border-accent/40"
                            }
                          >
                            <div className="flex flex-wrap items-center justify-between gap-1.5">
                              <span className="text-[11px] font-semibold uppercase tracking-wider text-accent">
                                {PASTORAL_KIND_LABELS[entry.kind]}
                              </span>
                              <Badge
                                variant={entry.status === "published" ? "default" : "secondary"}
                                className="text-[10px]"
                              >
                                {PASTORAL_STATUS_LABELS[entry.status]}
                              </Badge>
                            </div>
                            <p className="mt-1.5 line-clamp-2 font-serif text-sm font-bold text-foreground">
                              {entry.title}
                            </p>
                            <p className="mt-1 text-xs text-muted-foreground">
                              Por {entry.authorDisplayName} · rev. {entry.revision}
                            </p>
                            {entry.hasUnpublishedChanges && (
                              <p className="mt-1 text-[11px] font-medium text-amber-700">
                                Alterações salvas aguardando publicação
                              </p>
                            )}
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            </aside>

            {/* Área principal de edição / prévia */}
            <section className="space-y-5">
              {statusMessage && (
                <Alert>
                  <AlertTitle>Atualização registrada</AlertTitle>
                  <AlertDescription>{statusMessage}</AlertDescription>
                </Alert>
              )}

              {errorMessage && (
                <Alert variant="destructive">
                  <AlertTitle>Não foi possível concluir</AlertTitle>
                  <AlertDescription className="space-y-3">
                    <p>{errorMessage}</p>
                    {conflictDetected && selectedDoc && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="gap-1.5"
                        onClick={() => void openItem(selectedDoc.id)}
                      >
                        <RefreshCw className="h-3.5 w-3.5" />
                        Recarregar versão atual
                      </Button>
                    )}
                  </AlertDescription>
                </Alert>
              )}

              {validationIssues.length > 0 && (
                <Alert variant="destructive">
                  <AlertTitle>Revise os campos antes de salvar</AlertTitle>
                  <AlertDescription>
                    <ul className="mt-1 list-disc space-y-1 pl-4 text-sm">
                      {validationIssues.map((issue) => (
                        <li key={issue}>{issue}</li>
                      ))}
                    </ul>
                  </AlertDescription>
                </Alert>
              )}

              {selectedDoc?.status === "published" && selectedDoc.publishedSnapshot && (
                <div className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="space-y-1 text-sm">
                    <p className="font-semibold text-primary">
                      Publicado no site: “{selectedDoc.publishedSnapshot.title}”
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Publicado em {formatRecifeDate(selectedDoc.publishedSnapshot.publishedAt)} ·
                      revisão pública {selectedDoc.publishedSnapshot.publicationRevision}
                      {selectedDoc.hasUnpublishedChanges
                        ? " · Este rascunho contém alterações ainda não publicadas."
                        : " · O rascunho atual coincide com a versão pública."}
                    </p>
                  </div>
                  <Button asChild variant="outline" size="sm" className="shrink-0 gap-1.5">
                    <Link
                      to="/devocionais/$slug"
                      params={{ slug: selectedDoc.slug }}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      Abrir no site
                      <ExternalLink className="h-3.5 w-3.5" />
                    </Link>
                  </Button>
                </div>
              )}

              <Card className="border-border">
                <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <CardTitle className="font-serif text-2xl">
                      {selectedDoc ? "Editar rascunho" : "Novo rascunho"}
                    </CardTitle>
                    {selectedDoc && (
                      <p className="mt-1 text-xs text-muted-foreground">
                        Status: {PASTORAL_STATUS_LABELS[selectedDoc.status]} · Revisão{" "}
                        {selectedDoc.revision} · Slug público: {selectedDoc.slug}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      variant={previewMode ? "outline" : "secondary"}
                      size="sm"
                      onClick={() => setPreviewMode(false)}
                      className="gap-1.5"
                    >
                      <FileEdit className="h-4 w-4" />
                      Editar
                    </Button>
                    <Button
                      type="button"
                      variant={previewMode ? "secondary" : "outline"}
                      size="sm"
                      onClick={() => setPreviewMode(true)}
                      className="gap-1.5"
                    >
                      <Eye className="h-4 w-4" />
                      Prévia
                    </Button>
                  </div>
                </CardHeader>

                <CardContent>
                  {loadingItem ? (
                    <p role="status" className="py-8 text-sm text-muted-foreground">
                      Carregando rascunho…
                    </p>
                  ) : previewMode ? (
                    <div className="rounded-lg border border-border bg-background p-6">
                      <DevotionalArticleBody
                        kind={draft.kind}
                        title={draft.title}
                        summary={draft.summary}
                        authorDisplayName={draft.authorDisplayName}
                        publishedAt={selectedDoc?.publishedAt ?? null}
                        bodyBlocks={draft.bodyBlocks}
                        preview
                      />
                    </div>
                  ) : (
                    <form onSubmit={(event) => void handleSaveDraft(event)} className="space-y-5">
                      <div className="grid gap-4 sm:grid-cols-2">
                        <label className="grid gap-1.5 text-sm font-medium">
                          Tipo de publicação
                          <select
                            name="kind"
                            disabled={busy || Boolean(selectedDoc)}
                            value={draft.kind}
                            onChange={(event) =>
                              updateDraft((current) => ({
                                ...current,
                                kind: event.target.value as PastoralKind,
                              }))
                            }
                            className="h-10 rounded-md border border-input bg-background px-3 text-sm"
                          >
                            {PASTORAL_KINDS.map((kind) => (
                              <option key={kind} value={kind}>
                                {PASTORAL_KIND_LABELS[kind]}
                              </option>
                            ))}
                          </select>
                        </label>

                        <label className="grid gap-1.5 text-sm font-medium">
                          Autoria exibida
                          <input
                            required
                            name="authorDisplayName"
                            type="text"
                            disabled={busy}
                            maxLength={DEVOTIONAL_LIMITS.author}
                            value={draft.authorDisplayName}
                            onChange={(event) =>
                              updateDraft((current) => ({
                                ...current,
                                authorDisplayName: event.target.value,
                              }))
                            }
                            placeholder="Ex.: Rev. João Silva"
                            className="h-10 rounded-md border border-input bg-background px-3 text-sm"
                          />
                        </label>
                      </div>

                      <label className="grid gap-1.5 text-sm font-medium">
                        Título
                        <input
                          required
                          name="title"
                          type="text"
                          disabled={busy}
                          maxLength={DEVOTIONAL_LIMITS.title}
                          value={draft.title}
                          onChange={(event) =>
                            updateDraft((current) => ({
                              ...current,
                              title: event.target.value,
                            }))
                          }
                          placeholder="Título do devocional ou estudo"
                          className="h-10 rounded-md border border-input bg-background px-3 text-sm"
                        />
                      </label>

                      <label className="grid gap-1.5 text-sm font-medium">
                        Resumo
                        <textarea
                          required
                          name="summary"
                          rows={3}
                          disabled={busy}
                          maxLength={DEVOTIONAL_LIMITS.summary}
                          value={draft.summary}
                          onChange={(event) =>
                            updateDraft((current) => ({
                              ...current,
                              summary: event.target.value,
                            }))
                          }
                          placeholder="Resumo exibido nos cards da biblioteca pública."
                          className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                        />
                      </label>

                      <div className="space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <h3 className="text-sm font-semibold text-foreground">Texto completo</h3>
                          <div className="flex flex-wrap gap-1.5">
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              disabled={busy || draft.bodyBlocks.length >= DEVOTIONAL_LIMITS.blocks}
                              onClick={() => addBlock("paragraph")}
                            >
                              + Parágrafo
                            </Button>
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              disabled={busy || draft.bodyBlocks.length >= DEVOTIONAL_LIMITS.blocks}
                              onClick={() => addBlock("heading")}
                            >
                              + Subtítulo
                            </Button>
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              disabled={busy || draft.bodyBlocks.length >= DEVOTIONAL_LIMITS.blocks}
                              onClick={() => addBlock("list")}
                            >
                              + Lista
                            </Button>
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              disabled={busy || draft.bodyBlocks.length >= DEVOTIONAL_LIMITS.blocks}
                              onClick={() => addBlock("link")}
                            >
                              + Link
                            </Button>
                          </div>
                        </div>

                        <div className="space-y-3">
                          {draft.bodyBlocks.map((block, index) => (
                            <BlockEditor
                              key={block.id}
                              block={block}
                              index={index}
                              total={draft.bodyBlocks.length}
                              disabled={busy}
                              onChange={(nextBlock) =>
                                updateDraft((current) => ({
                                  ...current,
                                  bodyBlocks: current.bodyBlocks.map((item, idx) =>
                                    idx === index ? nextBlock : item,
                                  ),
                                }))
                              }
                              onMove={(delta) =>
                                updateDraft((current) => {
                                  const targetIndex = index + delta;
                                  if (targetIndex < 0 || targetIndex >= current.bodyBlocks.length) {
                                    return current;
                                  }
                                  const nextBlocks = [...current.bodyBlocks];
                                  const [moved] = nextBlocks.splice(index, 1);
                                  nextBlocks.splice(targetIndex, 0, moved);
                                  return { ...current, bodyBlocks: nextBlocks };
                                })
                              }
                              onRemove={() =>
                                updateDraft((current) => ({
                                  ...current,
                                  bodyBlocks: current.bodyBlocks.filter((_, idx) => idx !== index),
                                }))
                              }
                            />
                          ))}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-3 border-t border-border pt-5">
                        <Button type="submit" disabled={busy}>
                          {busy ? "Salvando…" : "Salvar rascunho"}
                        </Button>

                        {selectedDoc && selectedDoc.permissions.canPublish && (
                          <Button
                            type="button"
                            variant="default"
                            className="bg-accent text-accent-foreground hover:bg-accent/90"
                            disabled={
                              busy ||
                              dirty ||
                              (selectedDoc.status === "published" &&
                                !selectedDoc.hasUnpublishedChanges)
                            }
                            onClick={() => void handleTransition("publish")}
                          >
                            {selectedDoc.status === "published"
                              ? "Publicar alterações"
                              : "Publicar no site"}
                          </Button>
                        )}

                        {selectedDoc &&
                          selectedDoc.permissions.canWithdraw &&
                          selectedDoc.status === "published" &&
                          (!confirmWithdraw ? (
                            <Button
                              type="button"
                              variant="outline"
                              disabled={busy}
                              className="border-destructive/40 text-destructive hover:bg-destructive hover:text-white"
                              onClick={() => setConfirmWithdraw(true)}
                            >
                              Retirar do site
                            </Button>
                          ) : (
                            <div className="flex flex-wrap items-center gap-2 rounded-md border border-destructive/40 bg-destructive/5 px-3 py-1.5">
                              <span className="text-xs font-medium text-destructive">
                                Confirmar retirada pública?
                              </span>
                              <Button
                                type="button"
                                size="sm"
                                variant="destructive"
                                disabled={busy}
                                onClick={() => void handleTransition("withdraw")}
                              >
                                Sim, retirar
                              </Button>
                              <Button
                                type="button"
                                size="sm"
                                variant="ghost"
                                disabled={busy}
                                onClick={() => setConfirmWithdraw(false)}
                              >
                                Cancelar
                              </Button>
                            </div>
                          ))}
                      </div>

                      {selectedDoc && selectedDoc.permissions.canPublish && dirty && (
                        <p className="text-xs text-muted-foreground">
                          Salve o rascunho antes de publicar para que a versão publicada corresponda
                          exatamente ao texto revisado.
                        </p>
                      )}
                    </form>
                  )}
                </CardContent>
              </Card>
            </section>
          </div>
        )}
      </main>

      <SiteFooter />
    </div>
  );
}
