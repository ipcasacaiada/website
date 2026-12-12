import { createFileRoute, Link, Outlet, useLocation } from "@tanstack/react-router";
import { RecadastroNotices } from "@/features/adult-recadastro/RecadastroNotices";
import { OfficeNotices } from "@/features/pastoral-office/OfficeNotices";

export const Route = createFileRoute("/dashboard/avisos")({
  component: AvisosLayout,
});

function AvisosLayout() {
  const location = useLocation();
  const isExact = location.pathname === "/dashboard/avisos";

  if (isExact) {
    return (
      <main className="container mx-auto space-y-6 px-4 py-10">
        <Link to="/dashboard" className="text-sm underline">
          Voltar ao portal
        </Link>
        <h1 className="font-serif text-3xl font-bold text-primary">Avisos internos</h1>
        <RecadastroNotices />
        <OfficeNotices />
      </main>
    );
  }

  return <Outlet />;
}
