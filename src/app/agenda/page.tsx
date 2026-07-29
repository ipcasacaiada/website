import { ContentPage } from "@/components/page-shell";
import { events } from "@/lib/site-content";
export const metadata = { title: "Agenda" };
export default function Page() { return <ContentPage eyebrow="Participe" title="Agenda e horários" description="Encontre os cultos, classes e principais encontros da nossa comunidade."><div className="grid-cards">{events.map((e) => <article className="card" key={e.title}><span className="pill">{e.schedule}</span><h2 className="mt-4 text-2xl">{e.title}</h2><p>{e.description}</p></article>)}</div><p className="mt-8 text-sm text-[#626878]">Os horários acima são conteúdo inicial e devem ser confirmados pela igreja antes da publicação.</p></ContentPage>; }
