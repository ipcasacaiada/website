import Link from "next/link";
import { ComingSoon, ContentPage } from "@/components/page-shell";
export const metadata = { title: "Pequenos Grupos" };
export default function Page() { return <ContentPage eyebrow="Comunhão" title="Pequenos Grupos" description="Ambientes de amizade, estudo bíblico, oração e cuidado mútuo ao longo da semana."><div className="split"><article className="prose-site"><h2>Uma igreja que caminha perto</h2><p>Os PGs ajudam pessoas a construir relacionamentos, conhecer melhor a Palavra e participar da vida da comunidade.</p><Link className="button mt-4" href="/entrar">Tenho interesse em um PG</Link></article><ComingSoon>A lista de grupos, bairros, dias e líderes será administrada pelo portal.</ComingSoon></div></ContentPage>; }
