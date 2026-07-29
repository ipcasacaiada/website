// @ts-nocheck
import { createFileRoute } from "@tanstack/react-router";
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
  const faqs = [
    {
      q: "Qual o horário dos cultos?",
      a: "Nossos cultos acontecem todos os domingos às 10h (matutino) e às 18h (vespertino). Às 11h30, temos a Escola de Vida (EDV) para todas as idades.",
    },
    {
      q: "Onde a igreja está localizada?",
      a: "Estamos localizados na Rua Exemplo, 123, no Centro de São Paulo, próximo ao metrô. Você pode ver o mapa detalhado em nossa página de Contato ou no rodapé do site.",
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
      <SiteHeader />

      <main className="mx-auto max-w-3xl px-4 py-12 md:px-8">
        <h1 className="font-serif text-4xl font-bold mb-4 text-primary text-center">
          Perguntas Frequentes
        </h1>
        <p className="text-muted-foreground text-center mb-12">
          Encontre respostas para as principais dúvidas sobre nossa igreja e como participar.
        </p>

        <Accordion type="single" collapsible className="w-full">
          {faqs.map((faq, i) => (
            <AccordionItem key={i} value={`item-${i}`}>
              <AccordionTrigger className="text-left font-serif text-lg py-6 hover:text-accent transition-colors">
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
          <a href="/contato" className="text-accent font-bold underline">
            Enviar uma mensagem
          </a>
        </div>
      </main>

      <SiteFooter />
    </div>
  );
}
