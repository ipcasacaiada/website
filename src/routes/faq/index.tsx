import { displayTime, weekdays } from "@/features/agenda/published";
import { churchAddress } from "@/lib/church-info";
import { createFileRoute, Link, useLoaderData, useHydrated } from "@tanstack/react-router";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";

export const Route = createFileRoute("/faq/")({
  component: FAQPage,
});

function FAQPage() {
  const { schedule } = useLoaderData({ from: "__root__" });
  const hydrated = useHydrated();
  const faqs = [
    {
      q: "Qual o horário dos cultos?",
      a: schedule?.length ? (
        <ul className="list-inside list-disc">
          {schedule.map((entry) => (
            <li key={entry.id}>
              {entry.title} · {weekdays[entry.weekday]} · {displayTime(entry.time)}
            </li>
          ))}
        </ul>
      ) : (
        <Link to="/agenda" className="underline">
          Consultar horários na Agenda
        </Link>
      ),
    },
    {
      q: "Onde a igreja está localizada?",
      a: (
        <>
          Estamos localizados na {churchAddress}. Veja o mapa na página de{" "}
          <Link to="/contato" className="underline">
            Contato
          </Link>
          .
        </>
      ),
    },
    {
      q: "Como posso me tornar membro?",
      a: "O processo de membresia envolve a participação em uma classe de catecúmenos (preparação), onde estudamos as doutrinas básicas e os símbolos de fé da igreja, seguido de profissão de fé e batismo (se necessário).",
    },
    {
      q: "A igreja possui programação para crianças?",
      a: "Sim! Durante os cultos e na Escola de Vida, temos o Ministério Infantil com professores preparados para ensinar a Bíblia de forma adequada para cada faixa etária.",
    },
    {
      q: "O que significa ser uma igreja Presbiteriana Conservadora?",
      a: "Significa que seguimos o governo presbiteriano (por conselho de presbíteros), somos reformados (herdeiros da Reforma do séc. XVI) e conservadores no sentido de zelar pela fidelidade às Escrituras e aos padrões confessionais de Westminster.",
    },
  ];

  return (
    <div className="min-h-screen bg-background">
      <SiteHeader skipToContent />

      <main id="main-content" tabIndex={-1} className="mx-auto max-w-3xl px-4 py-12 md:px-8">
        <h1 className="font-serif text-4xl font-bold mb-4 text-primary text-center">
          Perguntas Frequentes
        </h1>
        <p className="text-muted-foreground text-center mb-12">
          Encontre respostas para as principais dúvidas sobre nossa igreja e como participar.
        </p>

        <Accordion type="single" collapsible className="w-full">
          {faqs.map((faq, i) => (
            <AccordionItem key={i} value={`item-${i}`}>
              <AccordionTrigger
                disabled={!hydrated}
                className="text-left font-serif text-lg py-6 hover:text-accent transition-colors"
              >
                {faq.q}
              </AccordionTrigger>
              <AccordionContent className="text-muted-foreground leading-relaxed text-base pb-6">
                {faq.a}
              </AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>

        <div className="mt-16 p-8 bg-secondary/20 rounded-lg text-center border border-border">
          <h3 className="font-serif text-xl font-bold mb-2">Ainda tem dúvidas?</h3>
          <p className="text-muted-foreground mb-6">
            Se você não encontrou o que procurava, entre em contato conosco.
          </p>
          <Link to="/contato" className="text-accent font-bold underline">
            Contato institucional
          </Link>
        </div>
      </main>

      <SiteFooter />
    </div>
  );
}
