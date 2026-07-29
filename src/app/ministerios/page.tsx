import { ContentPage } from "@/components/page-shell";
import { ministries } from "@/lib/site-content";
export const metadata = { title: "Ministérios" };
export default function Page() { return <ContentPage eyebrow="Serviço" title="Ministérios" description="Os ministérios organizam dons, vocações e oportunidades de serviço para a edificação da igreja."><div className="grid-cards">{ministries.map(([title, text]) => <article className="card" key={title}><h2 className="text-2xl">{title}</h2><p>{text}</p></article>)}</div></ContentPage>; }
