// Public contact details supplied by the church at https://ipcasacaiada.org.br/.
export const secretaryEmail = "secretaria@ipcasacaiada.org.br";
export const secretaryPhone = { href: "tel:+558134323629", label: "(81) 3432-3629" };

export function secretaryMailto(subject?: string) {
  return subject
    ? `mailto:${secretaryEmail}?subject=${encodeURIComponent(subject)}`
    : `mailto:${secretaryEmail}`;
}
