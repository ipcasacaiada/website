import { ContentPage } from "@/components/page-shell";
import { leaders } from "@/lib/site-content";
export const metadata = { title: "Liderança" };
export default function Page() { return <ContentPage eyebrow="Serviço e cuidado" title="Nossa liderança" description="Pastores, presbíteros e diáconos chamados a servir e cuidar da igreja."><div className="grid-cards">{leaders.map(([name, role]) => <article className="card" key={role}><div className="mb-5 aspect-[4/3] rounded bg-[#eee7cf]" aria-label={`Espaço para foto de ${name}`} /><h2 className="text-2xl">{name}</h2><p>{role}</p></article>)}</div></ContentPage>; }
