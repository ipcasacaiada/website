// @ts-nocheck
import { createFileRoute } from "@tanstack/react-router";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { Card, CardContent } from "@/components/ui/card";
import { Heart, Landmark, Copy, Check } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/doacoes/")({
  component: DoacoesPage,
});

function DoacoesPage() {
  const [copied, setCopied] = useState<string | null>(null);

  const copyToClipboard = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopied(id);
    setTimeout(() => setCopied(null), 2000);
  };

  const categories = [
    {
      title: "Dízimos",
      desc: "A décima parte dos rendimentos, dedicada à manutenção regular da igreja e do ministério pastoral.",
    },
    {
      title: "Ofertas de Gratidão",
      desc: "Contribuições voluntárias destinadas a projetos específicos e necessidades emergenciais.",
    },
    {
      title: "Ofertas Missionárias",
      desc: "Recurso direcionado exclusivamente para o sustento de missionários e projetos de expansão do Reino.",
    },
    {
      title: "Fundo de Construção",
      desc: "Destinado à manutenção, melhorias e preservação do templo e instalações da igreja.",
    },
  ];

  return (
    <div className="min-h-screen bg-background">
      <SiteHeader />

      <main className="mx-auto max-w-4xl px-4 py-12 md:px-8">
        <div className="text-center mb-16">
          <Heart className="h-12 w-12 text-accent mx-auto mb-6" />
          <h1 className="font-serif text-4xl font-bold mb-4 text-primary">Dízimos e Ofertas</h1>
          <p className="text-muted-foreground max-w-2xl mx-auto leading-relaxed">
            A contribuição financeira na igreja é um ato de adoração e gratidão a Deus pela Sua
            provisão, e o meio pelo qual sustentamos a proclamação do Evangelho e o cuidado com os
            necessitados.
          </p>
        </div>

        {/* Categorias */}
        <div className="grid md:grid-cols-2 gap-6 mb-16">
          {categories.map((cat) => (
            <Card key={cat.title} className="border-border bg-secondary/10">
              <CardContent className="p-6">
                <h3 className="font-serif text-xl font-bold mb-2 text-accent">{cat.title}</h3>
                <p className="text-sm text-muted-foreground leading-relaxed">{cat.desc}</p>
              </CardContent>
            </Card>
          ))}
        </div>

        {/* Dados Bancários */}
        <section className="bg-card border border-border rounded-xl p-8 md:p-12">
          <h2 className="font-serif text-2xl font-bold mb-8 flex items-center gap-3">
            <Landmark className="h-6 w-6 text-accent" /> Dados para Contribuição
          </h2>

          <div className="space-y-8">
            {/* PIX */}
            <div className="p-6 bg-secondary/20 rounded-lg border border-border/50">
              <div className="flex justify-between items-center mb-4">
                <span className="text-xs font-bold uppercase tracking-widest text-muted-foreground">
                  Chave PIX (CNPJ)
                </span>
                <Button
                  variant="ghost"
                  size="sm"
                  className="gap-2 text-accent"
                  onClick={() => copyToClipboard("00.000.000/0001-00", "pix")}
                >
                  {copied === "pix" ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                  {copied === "pix" ? "Copiado" : "Copiar"}
                </Button>
              </div>
              <p className="font-serif text-2xl font-bold">00.000.000/0001-00</p>
              <p className="text-sm text-muted-foreground mt-1">
                Igreja Presbiteriana Conservadora do Centro
              </p>
            </div>

            {/* Transferência */}
            <div className="grid md:grid-cols-2 gap-6">
              <div className="p-6 bg-background rounded-lg border border-border">
                <p className="text-xs font-bold uppercase tracking-widest text-muted-foreground mb-4">
                  Conta Corrente
                </p>
                <div className="space-y-1 text-sm">
                  <p>
                    <span className="text-muted-foreground">Banco:</span> 001 - Banco do Brasil
                  </p>
                  <p>
                    <span className="text-muted-foreground">Agência:</span> 0000-0
                  </p>
                  <p>
                    <span className="text-muted-foreground">Conta:</span> 00000-0
                  </p>
                  <p className="mt-4 pt-4 border-t border-border font-medium">
                    Igreja Presbiteriana Conservadora
                  </p>
                  <p className="text-xs text-muted-foreground">CNPJ: 00.000.000/0001-00</p>
                </div>
              </div>

              <div className="flex flex-col justify-center p-6 italic text-sm text-muted-foreground leading-relaxed bg-secondary/5 rounded-lg border border-dashed border-border">
                “Tudo o que temos vem de ti, e nós apenas te damos o que já é teu.”
                <span className="not-italic font-bold mt-2 text-accent">— 1 Crônicas 29:14</span>
              </div>
            </div>
          </div>
        </section>

        {/* Tabela de Identificação de Centavos */}
        <section className="mt-16 bg-card border border-border rounded-xl p-8 md:p-12">
          <h2 className="font-serif text-2xl font-bold mb-6 text-primary">
            Identificação de Destino (Centavos)
          </h2>
          <p className="text-muted-foreground mb-8">
            Para facilitar a identificação do destino de sua oferta em transferências bancárias ou
            PIX, utilize os centavos conforme a tabela abaixo:
          </p>

          <div className="overflow-hidden rounded-lg border border-border">
            <table className="w-full text-left text-sm">
              <thead className="bg-muted text-muted-foreground uppercase text-[10px] font-bold tracking-wider">
                <tr>
                  <th className="px-6 py-4">Centavos</th>
                  <th className="px-6 py-4">Destino da Oferta</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {[
                  { cents: ",01", destination: "Dízimos" },
                  { cents: ",02", destination: "Ofertas de Gratidão / Gerais" },
                  { cents: ",03", destination: "Ofertas Missionárias" },
                  { cents: ",04", destination: "Fundo de Construção / Reformas" },
                  { cents: ",05", destination: "Ação Social / Diaconia" },
                  { cents: ",06", destination: "Educação Cristã / EDV" },
                  { cents: ",07", destination: "Ministério de Música" },
                ].map((item) => (
                  <tr key={item.cents} className="hover:bg-secondary/5 transition-colors">
                    <td className="px-6 py-4 font-mono font-bold text-accent">{item.cents}</td>
                    <td className="px-6 py-4 font-medium">{item.destination}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-6 text-xs text-muted-foreground italic">
            Exemplo: Para doar R$ 100,00 para Missões, transfira R$ 100,03.
          </p>
        </section>

        <div className="mt-12 text-center text-sm text-muted-foreground">
          <p>
            Para emissão de comprovantes ou dúvidas sobre doações, entre em contato com a Tesouraria
            através do nosso{" "}
            <a href="/contato" className="text-accent underline">
              formulário de contato
            </a>
            .
          </p>
        </div>
      </main>

      <SiteFooter />
    </div>
  );
}
