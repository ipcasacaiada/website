import Link from "next/link";
import { ContentPage } from "@/components/page-shell";
import { missions } from "@/lib/site-content";
export const metadata = { title: "Missões" };
export default function Page() { return <ContentPage eyebrow="Até os confins da terra" title="Projetos e missões" description="A missão faz parte da identidade da igreja: proclamamos o evangelho, oramos, contribuímos e servimos."><div className="grid-cards">{missions.map((mission) => <article className="card" key={mission.slug}><h2 className="text-2xl">{mission.title}</h2><p>{mission.summary}</p><Link className="link-arrow" href={`/missoes/${mission.slug}`}>Conhecer projeto</Link></article>)}</div></ContentPage>; }
