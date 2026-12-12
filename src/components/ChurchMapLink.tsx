import { churchAddress } from "@/lib/church-info";

const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(churchAddress)}`;

export function ChurchMapLink({ className }: { className?: string }) {
  return (
    <a href={mapsUrl} target="_blank" rel="noopener noreferrer" className={className}>
      Ver endereço no Google Maps<span className="sr-only"> (abre em nova aba)</span>
    </a>
  );
}
