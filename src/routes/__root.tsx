import { Outlet, Link, createRootRoute, HeadContent, Scripts } from "@tanstack/react-router";
import { getPublicSchedule } from "@/features/agenda/api";
import appCss from "../styles.css?url";
import { AuthProvider } from "@/contexts/AuthContext";
import { Toaster } from "@/components/ui/sonner";

function NotFoundComponent() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="font-serif text-7xl font-bold text-foreground">404</h1>
        <h2 className="mt-4 font-serif text-xl font-semibold text-foreground">
          Página não encontrada
        </h2>
        <p className="mt-2 text-sm text-muted-foreground">
          A página que você procura não existe ou foi movida.
        </p>
        <div className="mt-6">
          <Link
            to="/"
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Voltar ao início
          </Link>
        </div>
      </div>
    </div>
  );
}

export const Route = createRootRoute({
  loader: async () => ({ schedule: await getPublicSchedule() }),
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: "IP Casa Caiada — Igreja Presbiteriana de Casa Caiada" },
      {
        name: "description",
        content: "Portal oficial da Igreja Presbiteriana de Casa Caiada — Olinda - PE.",
      },
      { name: "author", content: "Igreja Presbiteriana de Casa Caiada" },
      { property: "og:title", content: "IP Casa Caiada — Igreja Presbiteriana de Casa Caiada" },
      {
        property: "og:description",
        content: "Portal oficial da Igreja Presbiteriana de Casa Caiada.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
    links: [
      { rel: "stylesheet", href: appCss },
      { rel: "icon", type: "image/svg+xml", href: "/brand/ipcc-compacta.svg" },
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
      {
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=Libre+Baskerville:ital,wght@0,400;0,700;1,400&family=Inter:wght@300;400;500;600;700&display=swap",
      },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
});

// O botão já recebe foco no HTML inicial, enquanto os módulos do cliente carregam.
const mobileMenuScript = `
  (() => {
    const desktop = window.matchMedia("(min-width: 80rem)");
    const getMenu = () => document.getElementById("site-mobile-navigation");

    // A captura permite ativar o diálogo mesmo durante a hidratação do React.
    function openMenu(event) {
      if (desktop.matches || !(event.target instanceof Element)) return;
      const trigger = event.target.closest('button[aria-controls="site-mobile-navigation"]');
      if (!trigger) return;
      const menu = getMenu();
      if (menu && !menu.open) menu.showModal();
    }

    document.addEventListener("click", openMenu, { capture: true });

    desktop.addEventListener("change", () => {
      if (!desktop.matches) return;
      const menu = getMenu();
      if (!menu?.open) return;
      menu.close();
      menu.closest("header")?.querySelector("[data-site-home]")?.focus();
    });
  })();
`;

function RootShell({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR">
      <head>
        <HeadContent />
      </head>
      <body>
        <script dangerouslySetInnerHTML={{ __html: mobileMenuScript }} />
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  return (
    <AuthProvider>
      <Outlet />
      <Toaster />
    </AuthProvider>
  );
}
