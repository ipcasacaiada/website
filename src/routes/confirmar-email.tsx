import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { z } from "zod";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { AuthShell } from "./login";

const searchSchema = z.object({
  token: z.string().optional(),
});

export const Route = createFileRoute("/confirmar-email")({
  validateSearch: searchSchema,
  component: ConfirmEmailPage,
});

type Status = "loading" | "success" | "error";

function ConfirmEmailPage() {
  const { token } = Route.useSearch();
  const { confirmEmail } = useAuth();
  const [status, setStatus] = useState<Status>("loading");
  const [message, setMessage] = useState("");
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;

    if (!token) {
      setStatus("error");
      setMessage("O link de confirmação está incompleto.");
      return;
    }

    confirmEmail(token)
      .then((result) => {
        if (result.ok) {
          setStatus("success");
        } else {
          setStatus("error");
          setMessage(result.error);
        }
      })
      .catch(() => {
        setStatus("error");
        setMessage("Não foi possível confirmar seu e-mail. Tente novamente.");
      });
  }, [confirmEmail, token]);

  return (
    <AuthShell>
      <h1 className="font-serif text-2xl font-bold text-foreground">Confirmação de e-mail</h1>

      {status === "loading" && (
        <p className="mt-4 text-sm text-muted-foreground">Confirmando seu e-mail...</p>
      )}

      {status === "success" && (
        <>
          <p className="mt-4 text-sm text-muted-foreground">
            Seu e-mail foi confirmado e sua conta está ativa. Você já está conectado.
          </p>
          <Button
            asChild
            className="mt-7 w-full bg-accent text-accent-foreground hover:bg-accent/90"
            size="lg"
          >
            <Link to="/dashboard">Ir para o portal</Link>
          </Button>
        </>
      )}

      {status === "error" && (
        <>
          <p className="mt-4 text-sm text-muted-foreground">{message}</p>
          <p className="mt-3 text-sm text-muted-foreground">
            Entre na sua conta para solicitar um novo link de confirmação.
          </p>
          <Button
            asChild
            className="mt-7 w-full bg-accent text-accent-foreground hover:bg-accent/90"
            size="lg"
          >
            <Link to="/login">Voltar ao acesso</Link>
          </Button>
        </>
      )}
    </AuthShell>
  );
}
