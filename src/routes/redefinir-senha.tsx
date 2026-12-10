import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { z } from "zod";
import { toast } from "sonner";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { AuthShell } from "./login";

const searchSchema = z.object({
  token: z.string().optional(),
});

const schema = z
  .object({
    password: z
      .string()
      .min(8, "Senha deve ter ao menos 8 caracteres")
      .max(128)
      .regex(/[a-z]/, "A senha deve conter letras minúsculas")
      .regex(/[A-Z]/, "A senha deve conter letras maiúsculas")
      .regex(/[0-9]/, "A senha deve conter números"),
    confirmPassword: z.string(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "As senhas não coincidem",
    path: ["confirmPassword"],
  });

export const Route = createFileRoute("/redefinir-senha")({
  validateSearch: searchSchema,
  component: ResetPasswordPage,
});

function ResetPasswordPage() {
  const { token } = Route.useSearch();
  const { resetPassword } = useAuth();
  const navigate = useNavigate();
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!token) return;

    const parsed = schema.safeParse({ password, confirmPassword });
    if (!parsed.success) {
      toast.error(parsed.error.issues[0]?.message ?? "Dados inválidos");
      return;
    }

    setLoading(true);
    const result = await resetPassword(token, parsed.data.password);
    setLoading(false);

    if (!result.ok) {
      toast.error(result.error);
      return;
    }

    toast.success("Senha redefinida! Você já está conectado.");
    void navigate({ to: "/dashboard" });
  }

  return (
    <AuthShell>
      <h1 className="font-serif text-2xl font-bold text-foreground">Definir nova senha</h1>

      {token ? (
        <>
          <p className="mt-1 text-sm text-muted-foreground">
            Escolha uma nova senha para sua conta.
          </p>

          <form onSubmit={handleSubmit} className="mt-7 space-y-4">
            <div className="space-y-2">
              <Label htmlFor="password">Nova senha</Label>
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
            <div className="space-y-2">
              <Label htmlFor="confirmPassword">Confirmar nova senha</Label>
              <Input
                id="confirmPassword"
                type="password"
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                required
              />
            </div>

            <Button
              type="submit"
              disabled={loading}
              className="w-full bg-accent text-accent-foreground hover:bg-accent/90"
              size="lg"
            >
              {loading ? "Salvando..." : "Redefinir senha"}
            </Button>
          </form>
        </>
      ) : (
        <>
          <p className="mt-4 text-sm text-muted-foreground">
            O link de redefinição está incompleto ou expirou.
          </p>
          <Button
            asChild
            className="mt-7 w-full bg-accent text-accent-foreground hover:bg-accent/90"
            size="lg"
          >
            <Link to="/recuperar-senha">Solicitar novo link</Link>
          </Button>
        </>
      )}
    </AuthShell>
  );
}
