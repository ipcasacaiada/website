import { socialProfiles } from "@/lib/church-info";
import { displayTime, weekdays } from "@/features/agenda/published";
import { ChurchMapLink } from "@/components/ChurchMapLink";
import { IPCCBrand } from "@/components/IPCCBrand";
import { Link, useLoaderData } from "@tanstack/react-router";
import { Instagram, Youtube } from "lucide-react";

export function SiteFooter() {
  return (
    <footer
      id="contato"
      className="mt-24 border-t border-sidebar-border bg-navy text-white [--ring:var(--sand)]"
    >
      <div className="mx-auto grid max-w-7xl gap-10 px-4 py-14 md:grid-cols-3 md:px-8">
        <div className="flex flex-col gap-4">
          <IPCCBrand background="dark" className="w-48" />
          <p className="max-w-xs text-sm leading-relaxed opacity-80">
            Uma igreja que ama a Deus, serve ao próximo e vive a alegria do Evangelho em Olinda.
          </p>
        </div>

        <div>
          <h3 className="mb-4 font-serif text-sm uppercase tracking-widest text-sand">
            Links Rápidos
          </h3>
          <ul className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,8em),1fr))] gap-x-4 gap-y-2 text-sm opacity-80">
            <li>
              <Link to="/nossa-igreja" className="hover:text-sand">
                Nossa Igreja
              </Link>
            </li>
            <li>
              <Link to="/devocionais" className="hover:text-sand">
                Devocionais
              </Link>
            </li>
            <li>
              <Link to="/agenda" className="hover:text-sand">
                Agenda
              </Link>
            </li>
            <li>
              <Link to="/ministerios" className="hover:text-sand">
                Ministérios
              </Link>
            </li>
            <li>
              <Link to="/pequenos-grupos" className="hover:text-sand">
                Pequenos Grupos
              </Link>
            </li>
            <li>
              <Link to="/doacoes" className="font-medium text-sand hover:text-white">
                Dízimos e Ofertas
              </Link>
            </li>
            <li>
              <Link to="/contato" className="hover:text-sand">
                Contato
              </Link>
            </li>
            <li>
              <Link to="/faq" className="hover:text-sand">
                Perguntas frequentes
              </Link>
            </li>
          </ul>
        </div>

        <div>
          <h3 className="mb-4 font-serif text-sm uppercase tracking-widest text-sand">
            Programação
          </h3>
          <ul className="space-y-4 text-sm opacity-80">
            <FooterSchedule />
            <li className="mt-4 border-t border-sidebar-border/40 pt-4">
              <p className="mb-1 text-[10px] font-bold uppercase tracking-wider text-sand">
                Contato
              </p>
              <Link to="/contato" className="text-xs hover:text-sand">
                Fale conosco
              </Link>
              <p className="text-xs mt-1">CNPJ: 24.163.628/0001-76</p>
            </li>
          </ul>
          <div className="mt-6 flex gap-4">
            <a
              href={socialProfiles.instagram}
              className="opacity-70 hover:opacity-100"
              aria-label="Instagram"
            >
              <Instagram className="h-5 w-5" aria-hidden="true" />
            </a>
            <a
              href={socialProfiles.youtube}
              className="opacity-70 hover:opacity-100"
              aria-label="YouTube"
            >
              <Youtube className="h-5 w-5" aria-hidden="true" />
            </a>
          </div>
        </div>
      </div>
      <div className="mx-auto max-w-7xl px-4 pb-10 md:px-8">
        <div className="rounded-lg bg-sidebar-accent/30 p-4 text-center">
          <p className="text-sm opacity-80">
            <span className="font-bold">Como chegar:</span> Rua Alcina Coelho de Carvalho, 700 -
            Olinda/PE ·
            <ChurchMapLink className="ml-2 text-sand underline decoration-sand/60 hover:decoration-sand" />
          </p>
        </div>
      </div>
      <div className="border-t border-sidebar-border/40 py-5 text-center text-xs opacity-60">
        © {new Date().getFullYear()} Igreja Presbiteriana de Casa Caiada · Soli Deo Gloria
      </div>
    </footer>
  );
}

function FooterSchedule() {
  const { schedule } = useLoaderData({ from: "__root__" });
  if (!schedule?.length)
    return (
      <li>
        <Link to="/agenda" className="underline">
          Consultar horários na Agenda
        </Link>
      </li>
    );
  return schedule.map((entry) => (
    <li className="flex justify-between gap-2" key={entry.id}>
      <span>
        {entry.title} ({weekdays[entry.weekday]})
      </span>
      <span className="shrink-0">{displayTime(entry.time)}</span>
    </li>
  ));
}
