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
  email: z.string().trim().email({ message: "E-mail inválido" }).max(255),
});

export const Route = createFileRoute("/recuperar-senha")({
  component: RecoverPasswordPage,
});

function RecoverPasswordPage() {
  const { requestPasswordReset } = useAuth();
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const parsed = schema.safeParse({ email });
    if (!parsed.success) {
      toast.error(parsed.error.issues[0]?.message ?? "Dados inválidos");
      return;
    }

    setLoading(true);
    const result = await requestPasswordReset(parsed.data.email);
    setLoading(false);

    if (!result.ok) {
      toast.error(result.error);
      return;
    }

    setSent(true);
  }

  return (
    <AuthShell>
      <h1 className="font-serif text-2xl font-bold text-foreground">Recuperar senha</h1>

      {sent ? (
        <>
          <p className="mt-4 text-sm text-muted-foreground">
            Se este e-mail estiver cadastrado, enviaremos um link para redefinir a senha. O link
            expira em 1 hora.
          </p>
          <p className="mt-3 text-sm text-muted-foreground">
            Não recebeu? Aguarde alguns instantes e tente novamente.
          </p>
          <Button
            asChild
            className="mt-7 w-full bg-accent text-accent-foreground hover:bg-accent/90"
            size="lg"
          >
            <Link to="/login">Voltar ao acesso</Link>
          </Button>
        </>
      ) : (
        <>
          <p className="mt-1 text-sm text-muted-foreground">
            Informe seu e-mail para receber o link de redefinição.
          </p>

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

            <Button
              type="submit"
              disabled={loading}
              className="w-full bg-accent text-accent-foreground hover:bg-accent/90"
              size="lg"
            >
              {loading ? "Enviando..." : "Enviar link"}
            </Button>
          </form>

          <p className="mt-6 text-center text-sm text-muted-foreground">
            Lembrou a senha?{" "}
            <Link to="/login" className="font-medium text-accent hover:underline">
              Entrar
            </Link>
          </p>
        </>
      )}
    </AuthShell>
  );
}
