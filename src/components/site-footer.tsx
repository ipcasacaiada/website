import Link from "next/link";
import { IPCCCrest } from "./ipcc-crest";

export function SiteFooter() {
  return <footer className="bg-[#13213f] py-12 text-[#e8e6df]">
    <div className="container-site grid gap-9 md:grid-cols-3">
      <div className="flex gap-4"><IPCCCrest className="w-16 shrink-0" variant="sand" /><div><h2 className="text-lg text-[#eee7cf]">IP Casa Caiada</h2><p className="text-sm text-[#c8cfdb]">Uma igreja reformada, acolhedora e comprometida com o evangelho.</p></div></div>
      <div><h2 className="mb-3 text-lg text-[#eee7cf]">Visite-nos</h2><p className="text-sm text-[#c8cfdb]">Casa Caiada, Olinda — PE</p><div className="mt-3 flex gap-4 text-sm font-bold"><Link href="/agenda">Horários</Link><Link href="/contato">Como chegar</Link></div></div>
      <div><h2 className="mb-3 text-lg text-[#eee7cf]">Acesso rápido</h2><div className="flex flex-wrap gap-x-4 gap-y-2 text-sm"><Link href="/boletins">Boletins</Link><Link href="/dizimos-e-ofertas">Dízimos e ofertas</Link><Link href="/perguntas-frequentes">Perguntas frequentes</Link><Link href="/contato">Contato</Link></div></div>
    </div>
    <div className="container-site mt-9 border-t border-white/15 pt-5 text-xs text-[#aeb7c8]">© {new Date().getFullYear()} Igreja Presbiteriana de Casa Caiada.</div>
  </footer>;
}
