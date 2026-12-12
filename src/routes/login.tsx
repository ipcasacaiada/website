import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { z } from "zod";
import { toast } from "sonner";
import { useAuth } from "@/contexts/AuthContext";
import { IPCCBrand } from "@/components/IPCCBrand";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const schema = z.object({
  email: z.string().trim().email({ message: "E-mail inválido" }).max(255),
  password: z.string().min(8, { message: "Senha deve ter ao menos 8 caracteres" }).max(128),
});

export const Route = createFileRoute("/login")({
  component: LoginPage,
});

function LoginPage() {
  const navigate = useNavigate();
  const { signIn, resendConfirmation } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const parsed = schema.safeParse({ email, password });
    if (!parsed.success) {
      toast.error(parsed.error.issues[0]?.message ?? "Dados inválidos");
      return;
    }
    setLoading(true);
    const result = await signIn(parsed.data.email, parsed.data.password);
    setLoading(false);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    toast.success("Bem-vindo de volta!");
    void navigate({ to: "/dashboard" });
  }

  async function handleResend() {
    const parsed = schema.shape.email.safeParse(email);
    if (!parsed.success) {
      toast.error("Informe seu e-mail para reenviar a confirmação.");
      return;
    }

    setResending(true);
    const result = await resendConfirmation(parsed.data);
    setResending(false);

    if (!result.ok) {
      toast.error(result.error);
      return;
    }

    toast.success("Se houver uma conta pendente, enviaremos um novo link de confirmação.");
  }

  return (
    <AuthShell>
      <h1 className="font-serif text-2xl font-bold text-foreground">Acesso ao Portal</h1>
      <p className="mt-1 text-sm text-muted-foreground">Entre com suas credenciais de membro.</p>

      <form onSubmit={handleSubmit} className="mt-7 space-y-4">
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
          <div className="flex items-center justify-between">
            <Label htmlFor="password">Senha</Label>
            <Link to="/recuperar-senha" className="text-xs font-medium text-accent hover:underline">
              Esqueceu a senha?
            </Link>
          </div>
          <Input
            id="password"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
        </div>

        <Button
          type="submit"
          disabled={loading}
          className="w-full bg-accent text-accent-foreground hover:bg-accent/90"
          size="lg"
        >
          {loading ? "Entrando..." : "Entrar"}
        </Button>

        <button
          type="button"
          onClick={handleResend}
          disabled={resending}
          className="w-full text-center text-xs text-muted-foreground transition-colors hover:text-accent disabled:opacity-60"
        >
          {resending ? "Reenviando..." : "Não recebeu o e-mail de confirmação? Reenviar"}
        </button>
      </form>

      <p className="mt-6 text-center text-sm text-muted-foreground">
        Ainda não tem conta?{" "}
        <Link to="/signup" className="font-medium text-accent hover:underline">
          Cadastre-se
        </Link>
      </p>
    </AuthShell>
  );
}

export function AuthShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-screen md:grid-cols-2">
      {/* Lado institucional */}
      <aside className="relative hidden flex-col justify-between overflow-hidden bg-navy p-12 text-white [--ring:var(--sand)] md:flex">
        <Link
          to="/"
          className="w-fit rounded-sm focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-sand"
        >
          <IPCCBrand background="dark" className="w-44" />
        </Link>

        <div>
          <IPCCBrand layout="seal" background="dark" decorative className="mb-8 w-40 opacity-70" />
          <blockquote className="font-serif text-2xl italic leading-snug">
            “Confia ao Senhor as tuas obras, e teus pensamentos serão estabelecidos.”
          </blockquote>
          <p className="mt-3 text-xs uppercase tracking-widest text-sand">Provérbios 16:3</p>
        </div>

        <p className="text-[11px] uppercase tracking-[0.25em] opacity-60">Soli · Deo · Gloria</p>
      </aside>

      {/* Formulário */}
      <main className="flex items-center justify-center bg-background p-6 md:p-12">
        <div className="w-full max-w-sm">
          <Link
            to="/"
            className="mb-8 inline-flex rounded-sm transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring md:hidden"
          >
            <IPCCBrand layout="compact" className="w-[76px]" />
          </Link>
          {children}
        </div>
      </main>
    </div>
  );
}
