import { AuthForm } from "@/components/auth-form";
import { ContentPage } from "@/components/page-shell";
export const metadata = { title: "Entrar" };
export default function Page() { return <ContentPage eyebrow="Área de Membros" title="Entrar" description="Acesse seu cadastro, solicitações, avisos e funções da igreja."><AuthForm mode="login" /></ContentPage>; }
