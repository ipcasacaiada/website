// These are account-wide R2 Standard allowances. See docs/r2.md for sources.
const million = 1_000_000;
const gb = 1_000_000_000;
const categories = [
  {
    key: "bytes",
    label: "Armazenamento",
    unit: gb,
    limit: 10 * gb,
    advice:
      "Reduzir o tamanho dos próximos PDFs e revisar arquivos duplicados e rascunhos. Retirar um boletim do site mantém o arquivo no R2.",
  },
  {
    key: "writes",
    label: "Classe A",
    unit: million,
    limit: million,
    rate: 4.5,
    advice:
      "Revisar importações, envios repetidos e listagens automáticas. Priorizar o envio da edição definitiva.",
  },
  {
    key: "reads",
    label: "Classe B",
    unit: million,
    limit: 10 * million,
    rate: 0.36,
    advice:
      "Investigar picos de acesso e downloads repetidos. Priorizar a leitura do texto alternativo e limitar repetições sem expor o bucket.",
  },
];

function quantity(value) {
  if (!Number.isSafeInteger(value) || value < 0) throw Error("Métrica ausente ou inválida.");
  return value;
}

export function summarize({ bytes, writes, reads }, { storageRate, recent } = {}) {
  if (!Number.isFinite(storageRate) || storageRate <= 0)
    throw Error("Informe a tarifa Standard vigente.");
  return categories.map(({ key, label, unit, limit, rate = storageRate, advice }) => {
    const value = quantity({ bytes, writes, reads }[key]);
    // Early warning for bursts, without assuming the date of the subscription renewal.
    const week = recent && key !== "bytes" ? quantity(recent[key]) : 0;
    const projected = Math.max(value, Math.ceil((week * 31) / 7));
    const percent = (value * 100) / limit;
    const warning =
      percent >= 90
        ? "crítico"
        : percent >= 80
          ? "atenção"
          : percent >= 70
            ? "aviso"
            : projected >= limit
              ? "ritmo alto"
              : "normal";
    const cost = (usage) => Math.max(0, Math.ceil((usage - limit) / unit)) * rate;
    return {
      key,
      label,
      value,
      limit,
      percent,
      warning,
      advice,
      projected,
      unit,
      rate,
      estimated: cost(projected),
    };
  });
}

const num = (n) => n.toLocaleString("pt-BR", { maximumFractionDigits: 4 });
export function report(metrics) {
  const lines = [
    "IPCC · Consumo do R2 Standard na conta",
    "Estimativa preventiva. Confira o período e a cobrança no painel da Cloudflare.",
  ];
  for (const m of metrics) {
    const display = (n) => (m.key === "bytes" ? num(n / gb) + " GB" : num(n) + " operações");
    lines.push(
      "",
      m.label + " — " + m.warning,
      display(m.value) + " de " + display(m.limit) + " (" + num(m.percent) + "%).",
    );
    if (m.warning === "normal") continue;
    if (m.projected > m.value)
      lines.push(
        "Mantido o ritmo dos últimos 7 dias, a projeção em 31 dias é de " +
          display(m.projected) +
          ".",
      );
    lines.push(m.advice);
    lines.push(
      "Se a franquia for ultrapassada, cada bloco adicional de " +
        display(m.unit) +
        " custa US$ " +
        num(m.rate) +
        (m.key === "bytes" ? " por mês." : "."),
    );
    if (m.estimated > 0) {
      if (m.key === "bytes")
        lines.push("Simulação para esse volume mantido durante um ciclo completo.");
      lines.push(
        "O excedente estimado nesse cenário seria de US$ " +
          num(m.estimated) +
          " antes de impostos.",
      );
    }
  }
  lines.push(
    "",
    "Nenhum gasto adicional foi autorizado. Revise o uso em Manage Account → Billing → Billable Usage.",
  );
  return lines.join("\n");
}
