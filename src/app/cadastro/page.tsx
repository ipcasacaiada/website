import { AuthForm } from "@/components/auth-form";
import { ContentPage } from "@/components/page-shell";
export const metadata = { title: "Criar conta" };
export default function Page() { return <ContentPage eyebrow="Primeiro acesso" title="Crie sua conta" description="Toda nova conta começa como visitante. Telefone e data de nascimento serão completados depois no cadastro."><AuthForm mode="signup" /></ContentPage>; }
