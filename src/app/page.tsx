import Link from "next/link";
import { IPCCCrest } from "@/components/ipcc-crest";
import { events, leaders } from "@/lib/site-content";

const sections = [
  ["Pequenos Grupos", "Comunidades menores para comunhão, cuidado e crescimento na Palavra.", "/pequenos-grupos"],
  ["Projetos e missões", "Servimos localmente e participamos da missão de Deus para além de nossas fronteiras.", "/missoes"],
  ["Ministérios", "Diferentes dons colocados a serviço da igreja e do próximo.", "/ministerios"],
  ["Classes EDV", "Formação cristã para todas as idades e etapas da caminhada.", "/edv"],
] as const;

export default function Home() {
  return <>
    <section className="hero"><div className="container-site hero-grid"><div><p className="eyebrow text-[#d9c892]">Igreja Presbiteriana de Casa Caiada</p><h1>Conheça nossa igreja e no que cremos</h1><p>Uma comunidade cristã histórica em Olinda, reunida para adorar a Deus, crescer na Palavra e servir ao próximo.</p><div className="mt-7 flex flex-wrap gap-3"><Link className="button button-sand" href="/nossa-igreja">Saiba mais</Link><Link className="button button-ghost-light" href="/contato">Planeje sua visita</Link></div></div><IPCCCrest className="hero-crest" variant="sand" /></div></section>

    <section className="section"><div className="container-site"><p className="eyebrow">Encontre-nos</p><h2 className="section-title">Horários e endereço</h2><div className="grid-cards">{events.map((event) => <article className="card" key={event.title}><span className="pill">{event.schedule}</span><h3 className="mt-4">{event.title}</h3><p>{event.description}</p></article>)}</div><div className="mt-7 rounded-xl border border-[#d8d2c2] bg-white p-6"><div className="split"><div><h3 className="text-2xl">Casa Caiada, Olinda</h3><p className="text-[#626878]">O endereço completo e o mapa oficial serão confirmados antes da publicação.</p><Link className="link-arrow" href="/contato">Ver informações de contato</Link></div><div className="empty-state" aria-label="Espaço reservado para o mapa">Mapa será conectado após a confirmação do endereço</div></div></div></div></section>

    <section className="section section-muted"><div className="container-site"><p className="eyebrow">Próximos encontros</p><h2 className="section-title">Agenda</h2><div className="grid-cards">{events.map((event) => <article className="card" key={event.schedule}><h3>{event.title}</h3><p>{event.schedule}</p></article>)}</div><Link className="link-arrow" href="/agenda">Ver agenda completa</Link></div></section>

    {sections.map(([title, text, href], index) => <section className={`section ${index % 2 ? "section-muted" : ""}`} key={title}><div className="container-site split"><div><p className="eyebrow">Vida da igreja</p><h2 className="section-title">{title}</h2><p className="lead">{text}</p><Link className="link-arrow" href={href}>Conhecer {title.toLowerCase()}</Link></div><div className="card"><p className="eyebrow">Participe</p><h3>Há um lugar para caminhar conosco</h3><p>Conheça a proposta, os responsáveis e as formas de participar.</p></div></div></section>)}

    <section className="section section-navy"><div className="container-site"><p className="eyebrow text-[#d9c892]">Nossa liderança</p><h2 className="section-title">Servindo à igreja</h2><div className="grid-cards">{leaders.map(([name, role]) => <article className="rounded-lg border border-white/15 p-6" key={role}><div className="mb-4 aspect-[4/3] rounded bg-white/10" aria-label={`Foto de ${name}`} /><h3>{name}</h3><p className="text-[#cbd2df]">{role}</p></article>)}</div><Link className="mt-7 inline-flex font-bold text-[#d9c892]" href="/lideranca">Conheça a liderança →</Link></div></section>

    <section className="section"><div className="container-site split"><div><p className="eyebrow">Acompanhe</p><h2 className="section-title">YouTube e Instagram</h2><p className="lead">Assista às mensagens e acompanhe a vida da igreja em nossos canais oficiais. Os links serão cadastrados pela equipe de comunicação.</p></div><div className="card"><h3>Fique por perto</h3><p>Os atalhos para as redes serão publicados após a validação dos perfis oficiais.</p></div></div></section>
    <section className="section section-muted"><div className="container-site"><p className="eyebrow">Nossa família</p><h2 className="section-title">Congregações</h2><p className="lead">Começamos com a igreja principal e deixamos a estrutura preparada para apresentar futuras congregações.</p><Link className="link-arrow" href="/congregacoes">Ver congregações</Link></div></section>
    <section className="section"><div className="container-site text-center"><p className="eyebrow">Primeira visita</p><h2 className="section-title">Ainda tem alguma pergunta?</h2><p className="lead mx-auto">Reunimos respostas simples para ajudar você a conhecer nossa comunidade.</p><Link className="button mt-6" href="/perguntas-frequentes">Perguntas frequentes</Link></div></section>
  </>;
}
