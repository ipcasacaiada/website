import { createFileRoute } from "@tanstack/react-router";
import { BulletinEditorPage } from "@/features/bulletins/pages";

export const Route = createFileRoute("/dashboard/boletins")({
  component: BulletinEditorPage,
});
