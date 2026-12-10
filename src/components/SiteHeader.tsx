// @ts-nocheck
import { Link } from "@tanstack/react-router";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { IPCCCrest } from "@/components/IPCCCrest";
import { Menu, X } from "lucide-react";
import { useState } from "react";

export function SiteHeader() {
  const { isAuthenticated, signOut } = useAuth();
  const [isMenuOpen, setIsMenuOpen] = useState(false);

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
  ];

  return (
    <header className="sticky top-0 z-[100] border-b border-border/60 bg-background/95 backdrop-blur-md">
      <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-4 md:px-8">
        <Link
          to="/"
          className="flex items-center gap-3 transition-opacity hover:opacity-90"
          onClick={() => setIsMenuOpen(false)}
        >
          <IPCCCrest className="h-12 w-12 md:h-14 md:w-14" variant="navy" />
          <div className="flex flex-col leading-tight">
            <span className="font-serif text-lg font-bold tracking-tight text-primary md:text-xl">
              IP Casa Caiada
            </span>
            <span className="hidden text-[10px] uppercase tracking-[0.2em] text-muted-foreground sm:block">
              Igreja Presbiteriana de Casa Caiada
            </span>
          </div>
        </Link>

        {/* Desktop Navigation */}
        <nav className="hidden items-center gap-1 lg:flex">
          {navItems.map((item) => (
            <Link
              key={item.label}
              to={item.to}
              className="rounded-md px-3 py-2 text-sm font-medium text-foreground/70 transition-all hover:bg-accent/10 hover:text-accent"
              activeProps={{ className: "text-accent bg-accent/5" }}
            >
              {item.label}
            </Link>
          ))}
        </nav>

        <div className="flex items-center gap-3">
          <div className="hidden h-6 w-px bg-border/60 lg:block" />

          <div className="hidden items-center gap-2 sm:flex">
            {isAuthenticated ? (
              <>
                <Button asChild variant="ghost" size="sm" className="font-medium">
                  <Link to="/dashboard">Meu Portal</Link>
                </Button>
                <Button
                  onClick={() => void signOut()}
                  size="sm"
                  variant="outline"
                  className="border-accent/20 text-accent hover:bg-accent hover:text-white"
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
                  className="font-medium text-foreground/70 hover:text-accent"
                >
                  <Link to="/login">Entrar</Link>
                </Button>
                <Button
                  asChild
                  size="sm"
                  className="bg-accent font-semibold text-accent-foreground shadow-sm hover:bg-accent/90"
                >
                  <Link to="/signup">Cadastre-se</Link>
                </Button>
              </>
            )}
          </div>

          {/* Mobile Menu Toggle */}
          <Button
            variant="ghost"
            size="icon"
            className="lg:hidden"
            onClick={() => setIsMenuOpen(!isMenuOpen)}
            aria-label="Menu"
          >
            {isMenuOpen ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
          </Button>
        </div>
      </div>

      {/* Mobile Navigation Overlay */}
      {isMenuOpen && (
        <div
          className="fixed inset-0 lg:hidden"
          style={{
            zIndex: 10000,
            backgroundColor: "white",
            position: "fixed",
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            height: "100vh",
            width: "100vw",
          }}
        >
          <div className="flex flex-col h-full w-full">
            {/* Mobile Header Inside Menu */}
            <div className="flex items-center justify-between px-4 py-4 border-b border-gray-100">
              <div className="flex items-center gap-3">
                <IPCCCrest className="h-10 w-10" variant="navy" />
                <span className="font-serif text-lg font-bold text-primary">IP Casa Caiada</span>
              </div>
              <button
                onClick={() => setIsMenuOpen(false)}
                className="p-2 text-gray-500 hover:text-gray-700"
                aria-label="Fechar menu"
              >
                <X className="h-8 w-8" />
              </button>
            </div>

            {/* Menu Items */}
            <nav className="flex-1 overflow-y-auto px-6 py-8">
              <div className="flex flex-col space-y-6">
                {navItems.map((item) => (
                  <Link
                    key={item.label}
                    to={item.to}
                    className="text-2xl font-bold text-gray-900 active:text-accent"
                    onClick={() => setIsMenuOpen(false)}
                  >
                    {item.label}
                  </Link>
                ))}
              </div>

              <div className="mt-12 space-y-4 pb-10">
                <hr className="border-gray-100 mb-8" />
                {isAuthenticated ? (
                  <>
                    <Link
                      to="/dashboard"
                      className="block w-full text-center py-4 bg-primary text-white font-bold rounded-lg"
                      onClick={() => setIsMenuOpen(false)}
                    >
                      Meu Portal
                    </Link>
                    <button
                      onClick={() => {
                        void signOut();
                        setIsMenuOpen(false);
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
                      className="block w-full text-center py-4 bg-accent text-white font-bold rounded-lg"
                      onClick={() => setIsMenuOpen(false)}
                    >
                      Cadastre-se
                    </Link>
                    <Link
                      to="/login"
                      className="block w-full text-center py-4 border-2 border-primary text-primary font-bold rounded-lg"
                      onClick={() => setIsMenuOpen(false)}
                    >
                      Entrar no Portal
                    </Link>
                  </>
                )}
              </div>
            </nav>
          </div>
        </div>
      )}
    </header>
  );
}
