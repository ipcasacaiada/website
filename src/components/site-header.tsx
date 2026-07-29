"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { IPCCCrest } from "./ipcc-crest";

const links = [
  ["Nossa igreja", "/nossa-igreja"], ["Agenda", "/agenda"], ["Boletins", "/boletins"],
  ["Ministérios", "/ministerios"], ["Liderança", "/lideranca"], ["Pequenos Grupos", "/pequenos-grupos"],
  ["Missões", "/missoes"], ["Perguntas frequentes", "/perguntas-frequentes"],
] as const;

export function SiteHeader() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  return (
    <header className="sticky top-0 z-50 border-b border-[#d8d2c2] bg-[#f7f5ef]/95 backdrop-blur">
      <div className="container-site flex min-h-20 items-center justify-between gap-5">
        <Link href="/" className="flex items-center gap-3" onClick={() => setOpen(false)} aria-label="IP Casa Caiada — página inicial">
          <IPCCCrest className="w-10" />
          <span className="leading-tight"><strong className="block font-[family-name:var(--font-heading)] text-[#13213f]">IP Casa Caiada</strong><small className="text-[#626878]">Igreja Presbiteriana</small></span>
        </Link>
        <button className="min-h-11 rounded border border-[#13213f] px-3 text-sm font-bold text-[#13213f] lg:hidden" type="button" aria-expanded={open} aria-controls="menu-principal" onClick={() => setOpen(!open)}>{open ? "Fechar" : "Menu"}</button>
        <nav id="menu-principal" aria-label="Navegação principal" className={`${open ? "flex" : "hidden"} absolute left-0 right-0 top-20 flex-col gap-1 border-b bg-[#f7f5ef] p-4 shadow-lg lg:static lg:flex lg:flex-row lg:items-center lg:border-0 lg:bg-transparent lg:p-0 lg:shadow-none`}>
          {links.map(([label, href]) => <Link key={href} href={href} onClick={() => setOpen(false)} aria-current={pathname === href ? "page" : undefined} className={`rounded px-2 py-2 text-sm font-semibold hover:bg-[#eee7cf] ${pathname === href ? "text-[#a87a2e]" : "text-[#13213f]"}`}>{label}</Link>)}
          <Link href="/contato" onClick={() => setOpen(false)} className="rounded px-2 py-2 text-sm font-semibold text-[#13213f] hover:bg-[#eee7cf]">Contato</Link>
          <Link href="/entrar" onClick={() => setOpen(false)} className="button ml-0 text-sm lg:ml-2">Entrar</Link>
        </nav>
      </div>
    </header>
  );
}
