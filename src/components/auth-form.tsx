"use client";

import Link from "next/link";
import { FormEvent, useState } from "react";
import { createClient } from "@/lib/supabase/client";

export function AuthForm({ mode }: { mode: "login" | "signup" }) {
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setLoading(true); setMessage("");
    const data = new FormData(event.currentTarget);
    try {
      const supabase = createClient();
      const email = String(data.get("email") ?? "");
      const password = String(data.get("password") ?? "");
      const result = mode === "login"
        ? await supabase.auth.signInWithPassword({ email, password })
        : await supabase.auth.signUp({
            email,
            password,
            options: {
              data: { full_name: String(data.get("name") ?? "") },
              emailRedirectTo: `${window.location.origin}/auth/callback`,
            },
          });
      if (result.error) throw result.error;
      if (mode === "login") window.location.href = "/area-de-membros";
      else setMessage("Cadastro recebido. Verifique seu e-mail para confirmar a conta.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Não foi possível concluir. Tente novamente.");
    } finally { setLoading(false); }
  }

  return <form className="card mx-auto max-w-md space-y-5" method="post" onSubmit={submit}>
    {mode === "signup" && <label className="block"><span className="mb-1 block font-bold text-[#13213f]">Nome completo</span><input className="min-h-11 w-full rounded border border-[#aaa494] bg-white px-3" name="name" autoComplete="name" required /></label>}
    <label className="block"><span className="mb-1 block font-bold text-[#13213f]">E-mail</span><input className="min-h-11 w-full rounded border border-[#aaa494] bg-white px-3" name="email" type="email" autoComplete="email" required /></label>
    <label className="block"><span className="mb-1 block font-bold text-[#13213f]">Senha</span><input className="min-h-11 w-full rounded border border-[#aaa494] bg-white px-3" name="password" type="password" minLength={8} autoComplete={mode === "login" ? "current-password" : "new-password"} required /></label>
    <button className="button w-full" disabled={loading}>{loading ? "Aguarde…" : mode === "login" ? "Entrar" : "Criar conta"}</button>
    {message && <p role="status" className="rounded bg-[#eee7cf] p-3 text-sm text-[#13213f]">{message}</p>}
    <p className="text-center text-sm text-[#626878]">{mode === "login" ? <>Ainda não tem conta? <Link className="font-bold text-[#13213f] underline" href="/cadastro">Cadastre-se</Link></> : <>Já tem conta? <Link className="font-bold text-[#13213f] underline" href="/entrar">Entrar</Link></>}</p>
  </form>;
}
