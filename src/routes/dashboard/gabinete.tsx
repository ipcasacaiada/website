import { createFileRoute } from "@tanstack/react-router";
import { PastoralOfficePage } from "@/features/pastoral-office/PastoralOfficePage";
import type { PastoralOfficeTab } from "@/features/pastoral-office/types";
import { useAuth } from "@/contexts/AuthContext";

export interface PastoralOfficeSearch {
  aba?: PastoralOfficeTab;
}

const VALID_TABS = new Set<PastoralOfficeTab>([
  "agendar",
  "meus",
  "secretaria",
  "pastor",
  "configuracao",
]);

export const Route = createFileRoute("/dashboard/gabinete")({
  validateSearch: (search: Record<string, unknown>): PastoralOfficeSearch => {
    const raw = typeof search.aba === "string" ? search.aba.trim() : "";
    if (VALID_TABS.has(raw as PastoralOfficeTab)) {
      return { aba: raw as PastoralOfficeTab };
    }
    return {};
  },
  component: GabineteRoute,
});

function GabineteRoute() {
  const { aba } = Route.useSearch();
  const { user } = useAuth();
  return <PastoralOfficePage key={user?.id ?? "anonymous"} requestedTab={aba} />;
}
