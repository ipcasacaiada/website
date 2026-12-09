import { createFileRoute, Link } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { z } from "zod";
import { toast } from "sonner";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { AuthShell } from "./login";

const schema = z.object({
  fullName: z.string().trim().min(2, "Nome muito curto").max(120),
  email: z.string().trim().email("E-mail inválido").max(255),
  password: z
    .string()
    .min(8, "Senha deve ter ao menos 8 caracteres")
    .max(128)
    .regex(/[a-z]/, "A senha deve conter letras minúsculas")
    .regex(/[A-Z]/, "A senha deve conter letras maiúsculas")
    .regex(/[0-9]/, "A senha deve conter números"),
});

export const Route = createFileRoute("/signup")({
  component: SignupPage,
});

function SignupPage() {
  const { signUp, resendConfirmation } = useAuth();
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [resending, setResending] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const parsed = schema.safeParse({ fullName, email, password });
    if (!parsed.success) {
      toast.error(parsed.error.issues[0]?.message ?? "Dados inválidos");
      return;
    }
    setLoading(true);
    const result = await signUp(parsed.data);
    setLoading(false);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    setSentTo(parsed.data.email);
    toast.success("Conta criada! Confirme seu e-mail para ativar o acesso.");
  }

  async function handleResend() {
    if (!sentTo) return;

    setResending(true);
    const result = await resendConfirmation(sentTo);
    setResending(false);

    if (!result.ok) {
      toast.error(result.error);
      return;
    }

    toast.success("Se a conta ainda estiver pendente, enviaremos um novo link de confirmação.");
  }

  return (
    <AuthShell>
      <h1 className="font-serif text-2xl font-bold text-foreground">
        {sentTo ? "Confirme seu e-mail" : "Crie sua conta"}
      </h1>

      {sentTo ? (
        <>
          <p className="mt-4 text-sm text-muted-foreground">
            Enviamos um link de confirmação para{" "}
            <strong className="text-foreground">{sentTo}</strong>. Confirme o e-mail para ativar sua
            conta.
          </p>
          <p className="mt-3 text-sm text-muted-foreground">
            O link expira em 24 horas. Confira também a caixa de spam.
          </p>

          <Button
            type="button"
            onClick={handleResend}
            disabled={resending}
            className="mt-7 w-full bg-accent text-accent-foreground hover:bg-accent/90"
            size="lg"
          >
            {resending ? "Reenviando..." : "Reenviar e-mail"}
          </Button>

          <p className="mt-6 text-center text-sm text-muted-foreground">
            Já confirmou?{" "}
            <Link to="/login" className="font-medium text-accent hover:underline">
              Entrar
            </Link>
          </p>
        </>
      ) : (
        <>
          <p className="mt-1 text-sm text-muted-foreground">
            Cadastro inicial — você poderá completar seu perfil em seguida.
          </p>

          <form onSubmit={handleSubmit} className="mt-7 space-y-4">
            <div className="space-y-2">
              <Label htmlFor="fullName">Nome completo</Label>
              <Input
                id="fullName"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                required
                maxLength={120}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="email">E-mail</Label>
              <Input
                id="email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="password">Senha</Label>
              <Input
                id="password"
                type="password"
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                minLength={8}
              />
              <p className="text-xs text-muted-foreground">
                Mínimo de 8 caracteres, com letras maiúsculas, minúsculas e números.
              </p>
            </div>

            <Button
              type="submit"
              disabled={loading}
              className="w-full bg-accent text-accent-foreground hover:bg-accent/90"
              size="lg"
            >
              {loading ? "Criando..." : "Criar conta"}
            </Button>
          </form>

          <p className="mt-6 text-center text-sm text-muted-foreground">
            Já possui conta?{" "}
            <Link to="/login" className="font-medium text-accent hover:underline">
              Entrar
            </Link>
          </p>
        </>
      )}
    </AuthShell>
  );
}
