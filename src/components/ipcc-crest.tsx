type CrestProps = { className?: string; variant?: "navy" | "sand" | "bronze" };

export function IPCCCrest({ className = "", variant = "navy" }: CrestProps) {
  const stroke = variant === "sand" ? "var(--sand)" : variant === "bronze" ? "var(--bronze)" : "var(--navy)";
  return (
    <svg viewBox="0 0 200 240" className={className} role="img" aria-label="Brasão da IP Casa Caiada">
      <g fill="none" stroke={stroke} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M100 18 172 38v92c0 48-32 78-72 92-40-14-72-44-72-92V38Z" />
        <path d="m100 28 62 18v82c0 42-28 68-62 82-34-14-62-40-62-82V46Z" opacity=".5" />
        <g opacity=".7"><path d="M100 50v8M84 54l4 8M116 54l-4 8M72 64l6 6M128 64l-6 6" /></g>
        <path d="M100 68v80M78 92h44" strokeWidth="4" />
        <path d="m58 158 42 10 42-10v30l-42 10-42-10Z" /><path d="M100 168v30M70 172l22 6M108 178l22-6M70 180l22 6M108 186l22-6" opacity=".6" />
      </g>
    </svg>
  );
}
