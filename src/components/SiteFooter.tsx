import { IPCCCrest } from "@/components/IPCCCrest";
import { Link } from "@tanstack/react-router";
import { Instagram, Youtube } from "lucide-react";

export function SiteFooter() {
  return (
    <footer
      id="contato"
      className="mt-24 border-t border-sidebar-border bg-sidebar text-sidebar-foreground"
    >
      <div className="mx-auto grid max-w-7xl gap-10 px-4 py-14 md:grid-cols-3 md:px-8">
        <div className="flex flex-col gap-4">
          <div className="flex items-center gap-3">
            <IPCCCrest className="h-12 w-12" variant="sand" />
            <div className="leading-tight">
              <p className="font-serif text-lg font-bold">IP Casa Caiada</p>
              <p className="text-[10px] uppercase tracking-[0.18em] opacity-70">
                Igreja Presbiteriana de Casa Caiada
              </p>
            </div>
          </div>
          <p className="max-w-xs text-sm leading-relaxed opacity-80">
            Uma igreja que ama a Deus, serve ao próximo e vive a alegria do Evangelho em Olinda.
          </p>
        </div>

        <div>
          <h3 className="mb-4 font-serif text-sm uppercase tracking-widest text-accent">
            Links Rápidos
          </h3>
          <ul className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm opacity-80">
            <li>
              <Link to="/nossa-igreja" className="hover:text-accent">
                Nossa Igreja
              </Link>
            </li>
            <li>
              <Link to="/devocionais" className="hover:text-accent">
                Devocionais
              </Link>
            </li>
            <li>
              <Link to="/agenda" className="hover:text-accent">
                Agenda
              </Link>
            </li>
            <li>
              <Link to="/ministerios" className="hover:text-accent">
                Ministérios
              </Link>
            </li>
            <li>
              <Link to="/doacoes" className="hover:text-accent font-medium text-sand">
                Dízimos e Ofertas
              </Link>
            </li>
            <li>
              <Link to="/contato" className="hover:text-accent">
                Contato
              </Link>
            </li>
            <li>
              <Link to="/faq" className="hover:text-accent">
                Perguntas frequentes
              </Link>
            </li>
          </ul>
        </div>

        <div>
          <h3 className="mb-4 font-serif text-sm uppercase tracking-widest text-accent">
            Programação
          </h3>
          <ul className="space-y-4 text-sm opacity-80">
            <li className="flex justify-between">
              <span>Culto Matutino (Dom)</span>
              <span>09h00</span>
            </li>
            <li className="flex justify-between">
              <span>Escola Dominical (Dom)</span>
              <span>10h30</span>
            </li>
            <li className="flex justify-between">
              <span>Culto Vespertino (Dom)</span>
              <span>18h00</span>
            </li>
            <li className="mt-4 border-t border-sidebar-border/40 pt-4">
              <p className="text-[10px] font-bold uppercase tracking-wider text-accent mb-1">
                Contato
              </p>
              <Link to="/contato" className="text-xs hover:text-accent">
                Fale conosco
              </Link>
              <p className="text-xs mt-1">CNPJ: 24.163.628/0001-76</p>
            </li>
          </ul>
          <div className="mt-6 flex gap-4">
            <a href="#" className="opacity-70 hover:opacity-100" aria-label="Instagram">
              <Instagram className="h-5 w-5" aria-hidden="true" />
            </a>
            <a href="#" className="opacity-70 hover:opacity-100" aria-label="YouTube">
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
            <a
              href="https://www.google.com/maps/place/R.+Alcina+Coelho+de+Carvalho,+700+-+Casa+Caiada,+Olinda+-+PE,+53130-400"
              target="_blank"
              className="ml-2 text-accent underline decoration-accent/30 hover:decoration-accent"
            >
              Abrir no Mapa
            </a>
          </p>
        </div>
      </div>
      <div className="border-t border-sidebar-border/40 py-5 text-center text-xs opacity-60">
        © {new Date().getFullYear()} Igreja Presbiteriana de Casa Caiada · Soli Deo Gloria
      </div>
    </footer>
  );
}
