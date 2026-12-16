import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { AlertCircle, Check, Copy, KeyRound, RefreshCw, ShieldCheck } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/components/ui/input-otp";
import type { EditorialMfaScope, EditorialMfaStatus } from "@/server/editorial-mfa/core";
import {
  beginEditorialMfaEnrollment,
  getEditorialMfaState,
  verifyEditorialMfaCode,
} from "@/server/editorial-mfa/server-fns";
import { buildQrSvgPath, generateQrMatrix } from "./qr-svg";

export interface EditorialSecondFactorProps {
  onVerified: () => void;
  scope?: EditorialMfaScope;
}

interface EnrollmentSetup {
  secretBase32: string;
  otpauthUri: string;
  issuer: string;
  accountName: string;
}

function formatBase32Groups(secret: string): string {
  return secret.replace(/(.{4})/g, "$1 ").trim();
}

function formatRemainingLockout(lockedUntil: number, nowMs: number): string {
  const remainingSeconds = Math.max(0, Math.ceil((lockedUntil - nowMs) / 1000));
  const minutes = Math.floor(remainingSeconds / 60);
  const seconds = remainingSeconds % 60;
  if (minutes > 0) {
    return `${minutes} min ${seconds.toString().padStart(2, "0")} s`;
  }
  return `${seconds} s`;
}

export function EditorialSecondFactor({
  onVerified,
  scope = "bulletins",
}: EditorialSecondFactorProps) {
  const [state, setState] = useState<EditorialMfaStatus | { status: "loading" }>({
    status: "loading",
  });
  const [enrollment, setEnrollment] = useState<EnrollmentSetup | null>(null);
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [startingEnrollment, setStartingEnrollment] = useState(false);
  const [copiedSecret, setCopiedSecret] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const loadState = useCallback(async () => {
    try {
      const next = await getEditorialMfaState({ data: { scope } });
      setState(next);
      if (next.status !== "needs_enrollment") {
        setEnrollment(null);
      }
    } catch {
      setState({ status: "misconfigured" });
    }
  }, [scope]);

  useEffect(() => {
    let active = true;
    getEditorialMfaState({ data: { scope } })
      .then((next) => {
        if (!active) return;
        setState(next);
      })
      .catch(() => {
        if (!active) return;
        setState({ status: "misconfigured" });
      });

    return () => {
      active = false;
      setEnrollment(null);
    };
  }, [scope]);

  const lockedUntil =
    state.status === "needs_enrollment" || state.status === "needs_verification"
      ? state.lockedUntil
      : null;

  const isLocked = lockedUntil !== null && lockedUntil > nowMs;

  useEffect(() => {
    if (!isLocked || lockedUntil === null) return;
    const interval = window.setInterval(() => {
      const current = Date.now();
      setNowMs(current);
      if (current >= lockedUntil) {
        window.clearInterval(interval);
        void loadState();
      }
    }, 1000);
    return () => window.clearInterval(interval);
  }, [isLocked, lockedUntil, loadState]);

  const qrSvg = useMemo(() => {
    if (!enrollment) return null;
    try {
      const matrix = generateQrMatrix(enrollment.otpauthUri);
      return buildQrSvgPath(matrix, 4);
    } catch {
      return null;
    }
  }, [enrollment]);

  const handleStartEnrollment = useCallback(async () => {
    setError(null);
    setStartingEnrollment(true);
    try {
      const result = await beginEditorialMfaEnrollment({ data: { scope } });
      if (!result.ok) {
        setError(result.error);
        if (result.code === "already_enrolled") {
          await loadState();
        } else if (result.code === "locked" && result.lockedUntil) {
          setNowMs(Date.now());
          setState({ status: "needs_enrollment", lockedUntil: result.lockedUntil });
        } else if (result.code === "misconfigured") {
          setState({ status: "misconfigured" });
        }
        return;
      }

      setEnrollment({
        secretBase32: result.secretBase32,
        otpauthUri: result.otpauthUri,
        issuer: result.issuer,
        accountName: result.accountName,
      });
      setCode("");
    } catch {
      setError("Não foi possível iniciar a configuração do autenticador.");
    } finally {
      setStartingEnrollment(false);
    }
  }, [loadState, scope]);

  const handleCopySecret = useCallback(async () => {
    if (!enrollment) return;
    try {
      await navigator.clipboard.writeText(enrollment.secretBase32);
      setCopiedSecret(true);
      window.setTimeout(() => setCopiedSecret(false), 2000);
    } catch {
      setCopiedSecret(false);
    }
  }, [enrollment]);

  const handleVerify = useCallback(
    async (event: FormEvent) => {
      event.preventDefault();
      const digitsOnly = code.replace(/\D+/g, "");
      if (digitsOnly.length !== 6) {
        setError("Informe os 6 dígitos exibidos no aplicativo autenticador.");
        return;
      }

      setError(null);
      setSubmitting(true);
      try {
        const result = await verifyEditorialMfaCode({ data: { code: digitsOnly, scope } });
        if (!result.ok) {
          setError(result.error);
          setCode("");
          if (result.code === "locked" && result.lockedUntil) {
            const current = Date.now();
            setNowMs(current);
            setState((prev) =>
              prev.status === "needs_enrollment" || prev.status === "needs_verification"
                ? { status: prev.status, lockedUntil: result.lockedUntil ?? null }
                : prev,
            );
          } else if (result.code === "misconfigured") {
            setState({ status: "misconfigured" });
          } else if (result.code === "unauthenticated" || result.code === "forbidden") {
            await loadState();
          }
          return;
        }

        // Limpa segredo de configuração da memória imediatamente após confirmação pelo servidor.
        setEnrollment(null);
        setCode("");
        setState({ status: "verified", expiresAt: result.expiresAt });
        onVerified();
      } catch {
        setError("Não foi possível confirmar o código agora. Tente novamente.");
      } finally {
        setSubmitting(false);
      }
    },
    [code, loadState, onVerified, scope],
  );

  // Permanece oculto se já autorizado, ainda carregando, não autenticado ou sem permissão editorial.
  if (
    state.status === "loading" ||
    state.status === "verified" ||
    state.status === "unauthenticated" ||
    state.status === "not_eligible"
  ) {
    return null;
  }

  if (state.status === "misconfigured") {
    return (
      <Alert variant="destructive" className="max-w-lg">
        <AlertCircle className="h-4 w-4" />
        <AlertTitle>Segundo fator editorial indisponível</AlertTitle>
        <AlertDescription>
          {scope === "pastoral"
            ? "A proteção em duas etapas para edição de devocionais e estudos não está configurada neste ambiente. Procure a administração do portal."
            : "A proteção em duas etapas para edição de boletins não está configurada neste ambiente. Procure a administração do portal."}
        </AlertDescription>
      </Alert>
    );
  }

  const isEnrollment = state.status === "needs_enrollment";

  return (
    <Card className="max-w-lg border-border">
      <CardHeader className="space-y-1">
        <div className="flex items-center gap-2 text-primary">
          <ShieldCheck className="h-5 w-5" />
          <CardTitle className="font-serif text-xl">
            {isEnrollment ? "Ativar verificação em duas etapas" : "Confirmar sessão editorial"}
          </CardTitle>
        </div>
        <CardDescription>
          {isEnrollment
            ? scope === "pastoral"
              ? "A edição de devocionais e estudos exige um aplicativo autenticador (TOTP) vinculado à sua conta."
              : "A edição de boletins exige um aplicativo autenticador (TOTP) vinculado à sua conta."
            : "Informe o código de 6 dígitos do seu aplicativo autenticador para liberar esta sessão."}
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-5">
        {isLocked && lockedUntil !== null && (
          <Alert variant="destructive">
            <AlertCircle className="h-4 w-4" />
            <AlertTitle>Tentativas temporariamente bloqueadas</AlertTitle>
            <AlertDescription>
              Aguarde {formatRemainingLockout(lockedUntil, nowMs)} antes de tentar um novo código.
            </AlertDescription>
          </Alert>
        )}

        {error && !isLocked && (
          <Alert variant="destructive">
            <AlertCircle className="h-4 w-4" />
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}

        {isEnrollment && !enrollment && (
          <div className="space-y-4">
            <p className="text-sm text-muted-foreground">
              Use Google Authenticator, 1Password, Bitwarden, Authy ou o autenticador do seu
              dispositivo. O código será solicitado a cada nova sessão editorial.
            </p>
            <Button
              type="button"
              onClick={handleStartEnrollment}
              disabled={startingEnrollment || isLocked}
              className="w-full gap-2"
            >
              <KeyRound className="h-4 w-4" />
              {startingEnrollment ? "Gerando chave..." : "Configurar autenticador (TOTP)"}
            </Button>
          </div>
        )}

        {isEnrollment && enrollment && (
          <div className="space-y-4 rounded-lg border border-border bg-muted/30 p-4">
            <div className="space-y-1">
              <p className="text-sm font-medium text-foreground">
                1. Escaneie o QR Code no aplicativo autenticador
              </p>
              <p className="text-xs text-muted-foreground">
                Conta: {enrollment.issuer} ({enrollment.accountName})
              </p>
            </div>

            {qrSvg && (
              <div className="flex justify-center">
                <div className="rounded-lg border border-border bg-white p-3">
                  <svg
                    role="img"
                    aria-label="QR Code para configurar aplicativo autenticador"
                    width={192}
                    height={192}
                    viewBox={`0 0 ${qrSvg.viewBoxSize} ${qrSvg.viewBoxSize}`}
                    shapeRendering="crispEdges"
                  >
                    <rect width={qrSvg.viewBoxSize} height={qrSvg.viewBoxSize} fill="#ffffff" />
                    <path d={qrSvg.pathData} fill="#000000" />
                  </svg>
                </div>
              </div>
            )}

            <div className="space-y-2">
              <p className="text-xs font-medium text-muted-foreground">
                Ou informe a chave manualmente (SHA-1, 6 dígitos, 30s):
              </p>
              <div className="flex items-center gap-2">
                <code className="flex-1 break-all rounded-md border border-border bg-background px-3 py-2 font-mono text-xs select-all">
                  {formatBase32Groups(enrollment.secretBase32)}
                </code>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleCopySecret}
                  className="shrink-0 gap-1.5"
                >
                  {copiedSecret ? (
                    <>
                      <Check className="h-3.5 w-3.5" />
                      Copiada
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      Copiar
                    </>
                  )}
                </Button>
              </div>
            </div>

            <div className="flex justify-end">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={handleStartEnrollment}
                disabled={startingEnrollment || submitting || isLocked}
                className="gap-1.5 text-xs text-muted-foreground"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Gerar nova chave
              </Button>
            </div>
          </div>
        )}

        {(!isEnrollment || enrollment !== null) && (
          <form onSubmit={handleVerify} className="space-y-4">
            <div className="space-y-2">
              <label htmlFor="editorial-totp-code" className="block text-sm font-medium">
                {isEnrollment
                  ? "2. Digite o código de 6 dígitos para ativar"
                  : "Código de 6 dígitos do autenticador"}
              </label>
              <div className="flex justify-center sm:justify-start">
                <InputOTP
                  id="editorial-totp-code"
                  maxLength={6}
                  inputMode="numeric"
                  pattern="^[0-9]+$"
                  autoComplete="one-time-code"
                  value={code}
                  onChange={(nextValue) => setCode(nextValue.replace(/\D+/g, "").slice(0, 6))}
                  disabled={submitting || isLocked}
                >
                  <InputOTPGroup>
                    <InputOTPSlot index={0} />
                    <InputOTPSlot index={1} />
                    <InputOTPSlot index={2} />
                    <InputOTPSlot index={3} />
                    <InputOTPSlot index={4} />
                    <InputOTPSlot index={5} />
                  </InputOTPGroup>
                </InputOTP>
              </div>
            </div>

            <Button
              type="submit"
              disabled={submitting || isLocked || code.length !== 6}
              className="w-full"
            >
              {submitting
                ? "Verificando..."
                : isEnrollment
                  ? "Confirmar e ativar segundo fator"
                  : "Confirmar acesso editorial"}
            </Button>
          </form>
        )}
      </CardContent>
    </Card>
  );
}
