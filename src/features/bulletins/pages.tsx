import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { Link, useBlocker } from "@tanstack/react-router";
import { createClientOnlyFn } from "@tanstack/react-start";
import { Calendar, Download, Eye, FileText, ArrowLeft, ShieldAlert } from "lucide-react";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useAuth } from "@/contexts/AuthContext";
import { EditorialSecondFactor } from "@/features/editorial-auth/EditorialSecondFactor";
import {
  editionMatchToken,
  editorBulletinList,
  fileUrl,
  MAX_ALTERNATIVE_LENGTH,
  editorialGateCode,
  MAX_UPLOAD_BYTES,
  publicBulletinList,
  type Bulletin,
  type BulletinState,
  type EditorBulletin,
} from "./model";

const API_BASE = "/api/boletins";
const UNAVAILABLE_MESSAGE = "Boletins temporariamente indisponíveis.";

const rasterizePdfInBrowser = createClientOnlyFn(async (file: File) => {
  const { rasterizePdfFile } = await import("./pdf.client");
  return rasterizePdfFile(file);
});

const STATE_LABELS: Record<BulletinState, string> = {
  draft: "Rascunho",
  current: "Edição atual",
  archived: "Arquivo",
  withdrawn: "Retirada",
};

function formatEditionDate(isoDate: string): string {
  return new Intl.DateTimeFormat("pt-BR", {
    dateStyle: "long",
    timeZone: "UTC",
  }).format(new Date(`${isoDate}T12:00:00Z`));
}

function formatKilobytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  return `${(bytes / 1024).toFixed(1)} KB`;
}

function editorItemPath(edition: Pick<EditorBulletin, "id" | "file_id">): string {
  return `${API_BASE}/editor/${edition.id}/${edition.file_id}`;
}

export function BulletinDashboardLink() {
  const { user, roles } = useAuth();
  const [allowedAccount, setAllowedAccount] = useState<string>();
  const candidate =
    user && roles.some((role) => ["admin", "pastor", "comunicacao"].includes(role))
      ? user.id
      : undefined;
  useEffect(() => {
    let current = true;
    setAllowedAccount(undefined);
    if (candidate) {
      fetch(`${API_BASE}/access`, { credentials: "same-origin", cache: "no-store" })
        .then(async (response) => {
          const gate =
            response.status === 403 && editorialGateCode(await response.json().catch(() => null));
          if (current && (response.status === 204 || gate)) {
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
      aria-labelledby="bulletins-manage-heading"
      className="mb-8 rounded-xl border border-border bg-card p-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"
    >
      <div className="space-y-1">
        <div className="flex items-center gap-2 text-accent">
          <FileText className="h-4 w-4" />
          <span className="text-xs font-bold uppercase tracking-wider">Conteúdo do site</span>
        </div>
        <h2 id="bulletins-manage-heading" className="font-serif text-xl font-bold text-primary">
          Boletins dominicais
        </h2>
        <p className="text-sm text-muted-foreground">
          Envie rascunhos, confira a prévia sanitizada, publique a edição atual ou retire edições.
        </p>
      </div>
      <Button asChild className="bg-accent text-accent-foreground hover:bg-accent/90 shrink-0">
        <Link to="/dashboard/boletins">Gerenciar boletins</Link>
      </Button>
    </section>
  );
}

function PublicEditionCard({
  edition,
  featured = false,
}: {
  edition: Bulletin;
  featured?: boolean;
}) {
  const dateLabel = formatEditionDate(edition.edition_date);
  const inlineHref = fileUrl(edition, "inline");
  const downloadHref = fileUrl(edition, "download");

  return (
    <Card
      className={
        featured
          ? "border-border overflow-hidden"
          : "border-border/80 bg-card transition-colors hover:border-accent/40"
      }
      data-edition-id={edition.id}
      data-edition-state={edition.state}
    >
      <CardContent className={featured ? "p-6 sm:p-8 space-y-5" : "p-5 space-y-4"}>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-accent">
              {featured ? "Edição Atual" : "Arquivo"}
            </p>
            <h3 className="font-serif text-xl font-bold text-foreground mt-1">{dateLabel}</h3>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              asChild
              variant={featured ? "default" : "outline"}
              className={
                featured ? "bg-accent text-accent-foreground hover:bg-accent/90 gap-2" : "gap-2"
              }
            >
              <a
                href={inlineHref}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`Visualizar PDF do boletim de ${dateLabel}`}
              >
                <Eye className="h-4 w-4" />
                Visualizar PDF
              </a>
            </Button>
            <Button asChild variant="outline" className="gap-2">
              <a
                href={downloadHref}
                download={`boletim-${edition.edition_date}.pdf`}
                aria-label={`Baixar PDF do boletim de ${dateLabel}`}
              >
                <Download className="h-4 w-4" />
                Baixar PDF
              </a>
            </Button>
          </div>
        </div>

        <details className="rounded-lg border border-border/70 bg-muted/30 p-4">
          <summary
            className="cursor-pointer text-sm font-medium text-primary select-none"
            aria-label={`Ler boletim em texto de ${dateLabel}`}
          >
            Ler boletim em texto
          </summary>
          <p className="mt-3 whitespace-pre-wrap text-sm leading-relaxed text-foreground">
            {edition.alternative}
          </p>
        </details>
      </CardContent>
    </Card>
  );
}

export function PublicBulletinsPage({ publicEntry }: { publicEntry?: Bulletin[] | null }) {
  const [attempt, setAttempt] = useState(0);
  const [editions, setEditions] = useState<Bulletin[] | undefined>(() =>
    Array.isArray(publicEntry) ? publicEntry : undefined,
  );
  const [error, setError] = useState<string | null>(() =>
    publicEntry === null ? UNAVAILABLE_MESSAGE : null,
  );

  const reload = useCallback(() => {
    setAttempt((n) => n + 1);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    fetch(API_BASE, { cache: "no-store", signal: controller.signal })
      .then(async (response) => {
        if (response.status === 503 && !controller.signal.aborted) setEditions(undefined);
        if (!response.ok) throw new Error(UNAVAILABLE_MESSAGE);
        const parsed = publicBulletinList.parse(await response.json());
        if (!controller.signal.aborted) {
          setEditions(parsed);
          setError(null);
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setError(UNAVAILABLE_MESSAGE);
        }
      });

    return () => controller.abort();
  }, [attempt]);

  useEffect(() => {
    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        reload();
      }
    };
    const onPageShow = () => {
      reload();
    };
    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener("pageshow", onPageShow);
    return () => {
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("pageshow", onPageShow);
    };
  }, [reload]);

  const currentEditions = editions?.filter((e) => e.state === "current") ?? [];
  const archivedEditions = editions?.filter((e) => e.state === "archived") ?? [];

  return (
    <div className="min-h-screen bg-background">
      <SiteHeader skipToContent />

      <main
        id="main-content"
        tabIndex={-1}
        className="mx-auto max-w-5xl px-4 py-12 md:px-8 space-y-10"
      >
        <div className="space-y-2">
          <h1 className="font-serif text-4xl font-bold text-primary">Boletins dominicais</h1>
          <p className="text-muted-foreground">
            Acompanhe a edição atual e o arquivo dos boletins publicados pela igreja.
          </p>
        </div>

        {error && !editions ? (
          <div
            role="alert"
            className="rounded-lg border border-destructive/40 bg-destructive/5 p-6 space-y-4"
          >
            <p className="text-sm font-medium text-destructive">{error}</p>
            <Button variant="outline" onClick={reload}>
              Tentar novamente
            </Button>
          </div>
        ) : !editions ? (
          <p role="status" className="text-muted-foreground">
            Carregando boletins…
          </p>
        ) : (
          <div className="space-y-10">
            <section aria-labelledby="current-edition-heading" className="space-y-4">
              <div className="flex items-center gap-2 text-accent">
                <FileText className="h-5 w-5" />
                <h2
                  id="current-edition-heading"
                  className="font-serif text-2xl font-bold text-foreground"
                >
                  Edição atual
                </h2>
              </div>
              {currentEditions.length > 0 ? (
                <div className="space-y-4">
                  {currentEditions.map((edition) => (
                    <PublicEditionCard
                      key={`${edition.id}-${edition.file_id}`}
                      edition={edition}
                      featured
                    />
                  ))}
                </div>
              ) : (
                <Card className="border-dashed">
                  <CardContent className="p-6 text-sm text-muted-foreground">
                    Nenhuma edição atual publicada.
                  </CardContent>
                </Card>
              )}
            </section>

            <section aria-labelledby="archived-editions-heading" className="space-y-4">
              <div className="flex items-center gap-2 text-accent">
                <Calendar className="h-5 w-5" />
                <h2
                  id="archived-editions-heading"
                  className="font-serif text-2xl font-bold text-foreground"
                >
                  Edições anteriores
                </h2>
              </div>
              {archivedEditions.length > 0 ? (
                <div className="space-y-3">
                  {archivedEditions.map((edition) => (
                    <PublicEditionCard key={`${edition.id}-${edition.file_id}`} edition={edition} />
                  ))}
                </div>
              ) : (
                <Card className="border-dashed">
                  <CardContent className="p-6 text-sm text-muted-foreground">
                    Nenhuma edição no arquivo.
                  </CardContent>
                </Card>
              )}
            </section>
          </div>
        )}
      </main>

      <SiteFooter />
    </div>
  );
}

function EditorEditionCard({
  edition,
  busy,
  onAction,
  onDenied,
}: {
  edition: EditorBulletin;
  busy: boolean;
  onAction: (edition: EditorBulletin) => Promise<void>;
  onDenied: () => void;
}) {
  const [previewUrl, setPreviewUrl] = useState<string>("");
  const [previewedRevision, setPreviewedRevision] = useState<number | null>(null);
  const [previewPending, setPreviewPending] = useState(false);
  const [localMessage, setLocalMessage] = useState("");
  const abortRef = useRef<AbortController | null>(null);

  const dateLabel = formatEditionDate(edition.edition_date);
  const previewConfirmed = previewUrl !== "" && previewedRevision === edition.revision;

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  async function togglePreview() {
    if (previewUrl) {
      setPreviewUrl("");
      return;
    }

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setPreviewPending(true);
    setLocalMessage("");

    try {
      const response = await fetch(editorItemPath(edition), {
        credentials: "same-origin",
        cache: "no-store",
        signal: controller.signal,
      });

      if (response.status === 401 || response.status === 403) {
        onDenied();
        return;
      }

      if (!response.ok || response.headers.get("content-type") !== "application/pdf") {
        throw new Error("PDF privado indisponível.");
      }

      const blob = await response.blob();
      if (controller.signal.aborted) return;

      const objectUrl = URL.createObjectURL(blob);
      setPreviewUrl(objectUrl);
      setPreviewedRevision(edition.revision);
    } catch {
      if (!controller.signal.aborted) {
        setLocalMessage("Não foi possível carregar a prévia privada do PDF.");
      }
    } finally {
      if (!controller.signal.aborted) {
        setPreviewPending(false);
      }
    }
  }

  return (
    <Card
      className="border-border"
      data-editor-edition-id={edition.id}
      data-editor-edition-state={edition.state}
      data-editor-edition-revision={edition.revision}
    >
      <CardContent className="p-5 space-y-4">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="font-serif text-xl font-bold text-foreground">{dateLabel}</h3>
              <Badge variant={edition.state === "current" ? "default" : "secondary"}>
                {STATE_LABELS[edition.state]}
              </Badge>
              <Badge variant="outline">Rev. {edition.revision}</Badge>
            </div>
            <p className="text-xs text-muted-foreground">
              {formatKilobytes(edition.bytes)} · SHA-256 {edition.sha256.slice(0, 12)}…
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={previewPending}
              onClick={() => void togglePreview()}
            >
              {previewUrl
                ? "Fechar prévia"
                : previewPending
                  ? "Carregando prévia…"
                  : "Conferir prévia"}
            </Button>

            {previewUrl && (
              <Button asChild variant="outline">
                <a href={previewUrl} download={`previa-boletim-${edition.edition_date}.pdf`}>
                  Baixar prévia
                </a>
              </Button>
            )}

            {edition.state !== "withdrawn" && (
              <Button
                type="button"
                disabled={
                  busy || previewPending || (edition.state === "draft" && !previewConfirmed)
                }
                onClick={() => void onAction(edition)}
              >
                {edition.state === "draft" ? "Publicar" : "Retirar publicação"}
              </Button>
            )}
          </div>
        </div>

        {edition.state === "draft" && !previewConfirmed && (
          <p className="text-xs text-muted-foreground">
            Abra <strong>Conferir prévia</strong> para inspecionar os bytes reconstruídos antes de
            publicar.
          </p>
        )}

        {previewUrl && (
          <iframe
            className="w-full h-96 rounded-md border border-border bg-white"
            title={`Prévia do boletim de ${dateLabel}`}
            src={previewUrl}
          />
        )}

        {localMessage && (
          <p role="status" className="text-sm text-destructive">
            {localMessage}
          </p>
        )}

        <details className="rounded-md border border-border/60 bg-muted/30 p-3">
          <summary className="cursor-pointer text-sm font-medium text-primary">
            Ler boletim em texto
          </summary>
          <p className="mt-2 whitespace-pre-wrap text-sm text-foreground">{edition.alternative}</p>
        </details>
      </CardContent>
    </Card>
  );
}

export function BulletinEditorPage() {
  const { user, loading: authLoading } = useAuth();
  return (
    <BulletinEditorSession
      key={user?.id ?? "anonymous"}
      accountId={user?.id}
      authLoading={authLoading}
    />
  );
}

function BulletinEditorSession({
  accountId,
  authLoading,
}: {
  accountId?: string;
  authLoading: boolean;
}) {
  const [attempt, setAttempt] = useState(0);
  const [editions, setEditions] = useState<EditorBulletin[] | undefined>(undefined);
  const [accessError, setAccessError] = useState<{ status: number; message: string } | null>(null);
  const [statusMessage, setStatusMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [dirty, setDirty] = useState(false);
  const writingRef = useRef(false);

  const reload = useCallback(() => {
    setAttempt((n) => n + 1);
  }, []);

  useBlocker({
    disabled: !dirty && !busy,
    enableBeforeUnload: dirty || busy,
    shouldBlockFn: () => !window.confirm("Sair antes de concluir a edição do boletim?"),
  });

  useEffect(() => {
    if (authLoading) return;
    if (!accountId) {
      setEditions(undefined);
      setAccessError({
        status: 401,
        message: "Faça login para acessar a gestão de boletins.",
      });
      return;
    }

    const controller = new AbortController();
    fetch(`${API_BASE}/editor`, {
      credentials: "same-origin",
      cache: "no-store",
      signal: controller.signal,
    })
      .then(async (response) => {
        if (response.status === 401) {
          if (!controller.signal.aborted) {
            setEditions(undefined);
            setAccessError({
              status: 401,
              message: "Sessão expirada ou não autenticada. Entre novamente no portal.",
            });
          }
          return;
        }
        if (response.status === 403) {
          const code = editorialGateCode(await response.json().catch(() => null));
          if (!controller.signal.aborted) {
            setEditions(undefined);
            setAccessError({
              status: 403,
              message: code ? "" : "Sua conta não tem permissão para editar os boletins.",
            });
          }
          return;
        }
        if (!response.ok) {
          throw new Error(UNAVAILABLE_MESSAGE);
        }

        const parsed = editorBulletinList.parse(await response.json());
        if (!controller.signal.aborted) {
          setAccessError(null);
          setEditions(parsed);
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setAccessError({ status: 503, message: UNAVAILABLE_MESSAGE });
        }
      });

    return () => controller.abort();
  }, [authLoading, accountId, attempt]);

  async function handleCreateDraft(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editions || writingRef.current) return;

    const form = event.currentTarget;
    const rawForm = new FormData(form);
    const date = rawForm.get("date");
    const alternative = rawForm.get("alternative");
    const pdf = rawForm.get("pdf");

    if (typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      setStatusMessage("Informe uma data válida para a edição.");
      return;
    }
    if (
      typeof alternative !== "string" ||
      !alternative.trim() ||
      alternative.trim().length > MAX_ALTERNATIVE_LENGTH
    ) {
      setStatusMessage("Informe o conteúdo em texto do boletim (até 20.000 caracteres).");
      return;
    }
    if (!(pdf instanceof File) || !pdf.size || pdf.size > MAX_UPLOAD_BYTES) {
      setStatusMessage("Escolha um PDF de até 4 MB.");
      return;
    }

    writingRef.current = true;
    setBusy(true);
    setStatusMessage("Renderizando páginas do PDF e enviando dados inertes…");

    try {
      const raster = await rasterizePdfInBrowser(pdf);

      const uploadForm = new FormData();
      uploadForm.set("date", date);
      uploadForm.set("alternative", alternative.trim());
      uploadForm.set("manifest", JSON.stringify(raster.manifest));
      raster.pageBlobs.forEach((blob, index) => {
        uploadForm.set(`page_${index}`, blob, `page_${index}.bin`);
      });

      const response = await fetch(`${API_BASE}/editor`, {
        method: "POST",
        credentials: "same-origin",
        cache: "no-store",
        body: uploadForm,
      });

      if (response.status === 401 || response.status === 403) {
        setStatusMessage("Acesso editorial expirado ou não autorizado. Confirme o segundo fator.");
        reload();
        return;
      }
      if (response.status === 413) {
        setStatusMessage("O PDF reconstruído excede o limite de 4 MB.");
        return;
      }
      if (response.status === 422) {
        setStatusMessage(
          "O PDF não pôde ser validado. Confira o arquivo e o limite de 32 páginas.",
        );
        return;
      }
      if (!response.ok) {
        setStatusMessage("Falha ao salvar o rascunho. Confira a lista antes de tentar novamente.");
        reload();
        return;
      }

      form.reset();
      setDirty(false);
      setStatusMessage("Rascunho salvo. Confira a prévia privada para publicar.");
      reload();
    } catch (err) {
      setStatusMessage(
        err instanceof Error
          ? err.message
          : "O PDF não pôde ser processado. Confira o arquivo e tente novamente.",
      );
    } finally {
      writingRef.current = false;
      setBusy(false);
    }
  }

  async function handleTransition(edition: EditorBulletin) {
    if (!editions || writingRef.current) return;

    const publishing = edition.state === "draft";
    const confirmed = window.confirm(
      publishing
        ? "Publicar esta edição e arquivar a atual?"
        : "Retirar esta edição da página pública?",
    );
    if (!confirmed) return;

    writingRef.current = true;
    setBusy(true);
    setStatusMessage("");

    try {
      const response = await fetch(editorItemPath(edition), {
        method: "POST",
        credentials: "same-origin",
        cache: "no-store",
        headers: {
          "X-Bulletin-State": editionMatchToken(edition),
          "X-Bulletin-Action": publishing ? "publish" : "withdraw",
        },
      });

      if (response.status === 401 || response.status === 403) {
        setStatusMessage("Sessão editorial expirada ou não autorizado. Confirme o segundo fator.");
      } else if (response.status === 409) {
        setStatusMessage(
          "Alteração não confirmada: a edição mudou ou já existe outra edição publicada para esta data.",
        );
      } else if (!response.ok) {
        setStatusMessage(
          "Alteração não confirmada. Confira as edições e a data antes de tentar novamente.",
        );
      } else {
        setStatusMessage(publishing ? "Edição publicada." : "Publicação retirada.");
      }
    } catch {
      setStatusMessage("Falha de comunicação ao atualizar a edição.");
    } finally {
      reload();
      writingRef.current = false;
      setBusy(false);
    }
  }

  return (
    <div className="min-h-screen bg-background">
      <SiteHeader />

      <main className="mx-auto max-w-5xl px-4 py-12 md:px-8 space-y-6">
        <div className="space-y-2">
          <Link
            to="/dashboard"
            className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-accent transition-colors"
          >
            <ArrowLeft className="h-4 w-4" />
            Voltar ao portal
          </Link>
          <h1 className="font-serif text-4xl font-bold text-primary">Gerenciar boletins</h1>
          <p className="text-sm text-muted-foreground">
            Cada PDF enviado é rasterizado em páginas inertes e reconstruído no servidor antes de
            qualquer prévia ou publicação.
          </p>
        </div>

        {accountId && accessError?.status === 403 && !accessError.message && (
          <EditorialSecondFactor onVerified={reload} />
        )}

        {accessError ? (
          accessError.message && (
            <div
              role="alert"
              className="rounded-lg border border-destructive/40 bg-destructive/5 p-5 flex items-start gap-3"
            >
              <ShieldAlert className="h-5 w-5 text-destructive shrink-0 mt-0.5" />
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
        ) : !editions ? (
          <p role="status" className="text-sm text-muted-foreground">
            Verificando acesso editorial e carregando boletins…
          </p>
        ) : (
          <div className="space-y-8">
            <Card className="border-border">
              <CardHeader>
                <CardTitle className="font-serif text-2xl">Nova edição</CardTitle>
              </CardHeader>
              <CardContent>
                <form
                  onChange={() => setDirty(true)}
                  onSubmit={(e) => void handleCreateDraft(e)}
                  className="grid gap-4"
                >
                  <label className="grid gap-1 text-sm font-medium">
                    Data da edição
                    <input
                      required
                      name="date"
                      type="date"
                      className="rounded-md border border-input bg-background px-3 py-2 text-sm max-w-xs"
                    />
                  </label>

                  <label className="grid gap-1 text-sm font-medium">
                    Conteúdo do boletim em texto
                    <textarea
                      required
                      name="alternative"
                      maxLength={MAX_ALTERNATIVE_LENGTH}
                      aria-describedby="bulletin-alternative-help"
                      rows={5}
                      className="rounded-md border border-input bg-background px-3 py-2 text-sm w-full"
                    />
                  </label>
                  <p id="bulletin-alternative-help" className="text-xs text-muted-foreground">
                    Inclua a programação e os comunicados essenciais para leitura acessível sem o
                    PDF.
                  </p>

                  <label className="grid gap-1 text-sm font-medium">
                    Arquivo PDF (até 4 MB e 32 páginas)
                    <input
                      required
                      name="pdf"
                      type="file"
                      accept="application/pdf,.pdf"
                      className="block text-sm my-1"
                    />
                  </label>

                  <div>
                    <Button type="submit" disabled={busy}>
                      {busy ? "Processando…" : "Salvar rascunho"}
                    </Button>
                  </div>
                </form>
              </CardContent>
            </Card>

            {statusMessage && (
              <p
                role="status"
                className="rounded-md border border-border bg-muted/40 px-4 py-3 text-sm font-medium text-foreground"
              >
                {statusMessage}
              </p>
            )}

            <section aria-labelledby="editor-editions-heading" className="space-y-4">
              <h2 id="editor-editions-heading" className="font-serif text-2xl font-bold">
                Edições
              </h2>
              {editions.length === 0 ? (
                <p className="text-sm text-muted-foreground">Nenhuma edição cadastrada.</p>
              ) : (
                <div className="space-y-4">
                  {editions.map((edition) => (
                    <EditorEditionCard
                      key={edition.id}
                      edition={edition}
                      busy={busy}
                      onAction={handleTransition}
                      onDenied={reload}
                    />
                  ))}
                </div>
              )}
            </section>
          </div>
        )}
      </main>

      <SiteFooter />
    </div>
  );
}
