import type { ReactNode } from "react";

export function PageHero({ eyebrow, title, description }: { eyebrow: string; title: string; description: string }) {
  return <header className="page-hero"><div className="container-site"><p className="eyebrow">{eyebrow}</p><h1>{title}</h1><p>{description}</p></div></header>;
}

export function ContentPage({ eyebrow, title, description, children }: { eyebrow: string; title: string; description: string; children: ReactNode }) {
  return <><PageHero eyebrow={eyebrow} title={title} description={description} /><section className="section"><div className="container-site">{children}</div></section></>;
}

export function ComingSoon({ children = "O conteúdo desta área será publicado pela equipe responsável." }: { children?: ReactNode }) {
  return <div className="empty-state">{children}</div>;
}
