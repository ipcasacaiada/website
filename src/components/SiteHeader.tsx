import { Link } from "@tanstack/react-router";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { IPCCBrand } from "@/components/IPCCBrand";
import { Menu, X } from "lucide-react";
import { useRef } from "react";

export function SiteHeader({ skipToContent = false }: { skipToContent?: boolean }) {
  const { isAuthenticated, signOut } = useAuth();
  const menuRef = useRef<HTMLDialogElement>(null);

  function closeMenu() {
    menuRef.current?.close();
  }

  const navItems = [
    { label: "Devocionais", to: "/devocionais" },
    { label: "Nossa Igreja", to: "/nossa-igreja" },
    { label: "Agenda", to: "/agenda" },
    { label: "Boletins", to: "/boletins" },
    { label: "Ministérios", to: "/ministerios" },
    { label: "Liderança", to: "/lideranca" },
    { label: "Pequenos Grupos", to: "/pequenos-grupos" },
    { label: "Missões", to: "/missoes" },
    { label: "Perguntas frequentes", to: "/faq" },
  ] as const;

  return (
    <header className="sticky top-0 z-[100] border-b border-border/60 bg-white/95 text-navy backdrop-blur-md [--ring:var(--navy)]">
      {skipToContent && (
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-10 focus:rounded-md focus:bg-navy focus:px-4 focus:py-2 focus:text-white"
        >
          Pular para o conteúdo principal
        </a>
      )}
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3 md:px-8">
        <Link
          data-site-home
          to="/"
          className="shrink-0 rounded-sm transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-navy"
          onClick={closeMenu}
        >
          <IPCCBrand layout="responsive" className="w-[76px] sm:w-44 xl:w-48" />
        </Link>

        {/* Desktop Navigation */}
        <nav className="hidden items-center gap-0.5 xl:flex">
          {navItems.map((item) => (
            <Link
              key={item.label}
              to={item.to}
              className="rounded-md px-2 py-2 text-sm font-medium text-navy/85 transition-colors hover:bg-sand/35 hover:text-navy"
              activeProps={{ className: "bg-sand/35 text-navy" }}
            >
              {item.label}
            </Link>
          ))}
        </nav>

        <div className="flex shrink-0 items-center gap-3">
          <div className="hidden h-6 w-px bg-border/60 xl:block" />

          <div className="hidden items-center gap-2 sm:flex">
            {isAuthenticated ? (
              <>
                <Button
                  asChild
                  variant="ghost"
                  size="sm"
                  className="font-medium hover:bg-sand/35 hover:text-navy"
                >
                  <Link to="/dashboard">Meu Portal</Link>
                </Button>
                <Button
                  onClick={() => void signOut()}
                  size="sm"
                  variant="outline"
                  className="border-navy/20 bg-white text-navy hover:bg-navy hover:text-white"
                >
                  Sair
                </Button>
              </>
            ) : (
              <>
                <Button
                  asChild
                  variant="ghost"
                  size="sm"
                  className="font-medium text-navy/85 hover:bg-sand/35 hover:text-navy"
                >
                  <Link to="/login">Entrar</Link>
                </Button>
                <Button
                  asChild
                  size="sm"
                  className="bg-sand font-semibold text-navy shadow-sm hover:bg-sand/80"
                >
                  <Link to="/signup">Cadastre-se</Link>
                </Button>
              </>
            )}
          </div>

          {/* Mobile Menu Toggle */}
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="text-navy hover:bg-sand/35 hover:text-navy xl:hidden"
            aria-label="Menu"
            aria-haspopup="dialog"
            aria-controls="site-mobile-navigation"
          >
            <Menu className="h-6 w-6" />
          </Button>
        </div>
      </div>

      {/* Mobile Navigation Overlay */}
      <dialog
        ref={menuRef}
        // O navegador pode definir `open` antes de o React hidratar o cabeçalho.
        suppressHydrationWarning
        aria-label="Menu de navegação"
        id="site-mobile-navigation"
        className="fixed inset-0 m-0 h-dvh max-h-none w-full max-w-none bg-white text-navy xl:hidden"
      >
        <div className="flex flex-col h-full w-full">
          {/* Mobile Header Inside Menu */}
          <div className="flex items-center justify-between border-b border-border px-4 py-3">
            <IPCCBrand layout="compact" className="w-[76px]" />
            <form method="dialog">
              <button
                className="rounded-md p-2 text-navy hover:bg-sand/35"
                aria-label="Fechar menu"
              >
                <X className="h-8 w-8" />
              </button>
            </form>
          </div>

          {/* Menu Items */}
          <nav className="flex-1 overflow-y-auto px-6 py-8">
            <div className="flex flex-col space-y-6">
              {navItems.map((item) => (
                <Link
                  key={item.label}
                  to={item.to}
                  className="text-2xl font-bold text-navy active:underline"
                  onClick={closeMenu}
                >
                  {item.label}
                </Link>
              ))}
            </div>

            <div className="mt-12 space-y-4 pb-10">
              <hr className="mb-8 border-border" />
              {isAuthenticated ? (
                <>
                  <Link
                    to="/dashboard"
                    className="block w-full rounded-lg bg-navy py-4 text-center font-bold text-white"
                    onClick={closeMenu}
                  >
                    Meu Portal
                  </Link>
                  <button
                    onClick={() => {
                      void signOut();
                      closeMenu();
                    }}
                    className="block w-full text-center py-4 text-red-600 font-bold"
                  >
                    Sair
                  </button>
                </>
              ) : (
                <>
                  <Link
                    to="/signup"
                    className="block w-full rounded-lg bg-sand py-4 text-center font-bold text-navy"
                    onClick={closeMenu}
                  >
                    Cadastre-se
                  </Link>
                  <Link
                    to="/login"
                    className="block w-full rounded-lg border-2 border-navy py-4 text-center font-bold text-navy"
                    onClick={closeMenu}
                  >
                    Entrar no Portal
                  </Link>
                </>
              )}
            </div>
          </nav>
        </div>
      </dialog>
    </header>
  );
}
