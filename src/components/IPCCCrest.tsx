import { cn } from "@/lib/utils";

interface IPCCCrestProps {
  className?: string;
  variant?: "navy" | "sand" | "bronze";
}

/**
 * Brasão IP Casa Caiada — recriado em SVG seguindo o manual de rebrand.
 * Estrutura: escudo vertical com cruz central, livro aberto na base,
 * raios solares no topo, e fita com o nome da igreja.
 */
export function IPCCCrest({ className, variant = "navy" }: IPCCCrestProps) {
  const stroke =
    variant === "sand" ? "var(--sand)" : variant === "bronze" ? "var(--bronze)" : "var(--navy)";

  return (
    <svg
      viewBox="0 0 200 240"
      xmlns="http://www.w3.org/2000/svg"
      className={cn("h-auto w-full", className)}
      role="img"
      aria-label="Brasão IP Casa Caiada"
    >
      <g fill="none" stroke={stroke} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        {/* Escudo */}
        <path d="M100 18 L172 38 L172 130 C172 178 140 208 100 222 C60 208 28 178 28 130 L28 38 Z" />
        <path
          d="M100 28 L162 46 L162 128 C162 170 134 196 100 210 C66 196 38 170 38 128 L38 46 Z"
          opacity="0.5"
        />

        {/* Raios no topo */}
        <g opacity="0.7">
          <line x1="100" y1="50" x2="100" y2="58" />
          <line x1="84" y1="54" x2="88" y2="62" />
          <line x1="116" y1="54" x2="112" y2="62" />
          <line x1="72" y1="64" x2="78" y2="70" />
          <line x1="128" y1="64" x2="122" y2="70" />
        </g>

        {/* Cruz central */}
        <line x1="100" y1="68" x2="100" y2="148" strokeWidth="4" />
        <line x1="78" y1="92" x2="122" y2="92" strokeWidth="4" />

        {/* Livro aberto (base) */}
        <path d="M58 158 L100 168 L142 158 L142 188 L100 198 L58 188 Z" />
        <line x1="100" y1="168" x2="100" y2="198" />
        <line x1="70" y1="172" x2="92" y2="178" opacity="0.6" />
        <line x1="108" y1="178" x2="130" y2="172" opacity="0.6" />
        <line x1="70" y1="180" x2="92" y2="186" opacity="0.6" />
        <line x1="108" y1="186" x2="130" y2="180" opacity="0.6" />
      </g>
    </svg>
  );
}
