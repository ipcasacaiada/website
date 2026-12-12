import { createFileRoute } from "@tanstack/react-router";
import { useAuth } from "@/contexts/AuthContext";
import { DevotionalEditorPage } from "@/features/devotionals/editor-page";
import { isValidUuid } from "@/features/devotionals/model";

export const Route = createFileRoute("/dashboard/devocionais")({
  validateSearch: (values: Record<string, unknown>): { item?: string } =>
    isValidUuid(values.item) ? { item: values.item } : {},
  component: DevocionaisDashboardRoute,
});

function DevocionaisDashboardRoute() {
  const { item } = Route.useSearch();
  const { user } = useAuth();
  return <DevotionalEditorPage key={user?.id ?? "anonymous"} requestedItemId={item} />;
}
