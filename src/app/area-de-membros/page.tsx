import Link from "next/link";
import { redirect } from "next/navigation";
import { ContentPage } from "@/components/page-shell";
import { createClient } from "@/lib/supabase/server";
import { signOut } from "./actions";

export const metadata = { title: "Área de Membros" };

export default async function Page() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/entrar");

  const { data: profile } = await supabase.from("profiles").select("full_name, membership_status").eq("id", user.id).maybeSingle();
  const name = profile?.full_name || user.user_metadata.full_name || "Visitante";

  return <ContentPage eyebrow="Portal interno" title={`Bem-vindo, ${name}`} description="Sua conta está conectada ao novo portal independente da IP Casa Caiada.">
    <div className="grid-cards">
      <article className="card"><span className="pill">{profile?.membership_status === "member" ? "Membro" : "Visitante"}</span><h2 className="mt-4 text-2xl">Seu acesso</h2><p>A fundação de autenticação está ativa. O dashboard e as ações por perfil serão construídos no #0001.</p></article>
      <article className="card"><h2 className="text-2xl">Próximas funcionalidades</h2><p>Completar cadastro, solicitações, avisos e painéis funcionais por papel.</p></article>
      <article className="card"><h2 className="text-2xl">Navegação</h2><p>Enquanto o portal interno evolui, todo o conteúdo institucional continua disponível.</p><Link className="link-arrow" href="/">Voltar ao site</Link></article>
    </div>
    <form action={signOut} className="mt-8"><button className="button button-secondary" type="submit">Sair da conta</button></form>
  </ContentPage>;
}
