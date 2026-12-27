import { useEffect, useState } from "react";
import {
  BarChart3,
  BookOpen,
  Compass,
  Eye,
  Hourglass,
  LogIn,
  LogOut,
  Moon,
  Sun,
  User as UserIcon,
} from "lucide-react";
import type { User } from "firebase/auth";
import { SlidingTabs } from "../ui/SlidingTabs";
import { DropdownMenu } from "../ui/DropdownMenu";
import type { ViewMode } from "../../types/book";

type PrimarySection = "shelf" | "stats" | "insights" | "heranca";

interface TopHeaderProps {
  currentView: ViewMode;
  onSelectSection: (view: ViewMode) => void;
  totalCount: number;
  filteredCount: number;
  loading: boolean;
  theme: "light" | "dark";
  onToggleTheme: () => void;
  user: User | null;
  onLogin: () => void;
  onLogout: () => void;
}

export function TopHeader({
  currentView,
  onSelectSection,
  totalCount,
  filteredCount,
  loading,
  theme,
  onToggleTheme,
  user,
  onLogin,
  onLogout,
}: TopHeaderProps) {
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => {
      const next = window.scrollY > 8;
      setScrolled((prev) => (prev === next ? prev : next));
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const activePrimary: PrimarySection =
    currentView === "stats" || currentView === "insights" || currentView === "heranca"
      ? currentView
      : "shelf";

  const handlePrimaryChange = (sec: PrimarySection) => {
    if (sec === "shelf") {
      if (currentView === "cards" || currentView === "covers" || currentView === "table") return;
      onSelectSection("cards");
    } else {
      onSelectSection(sec);
    }
  };

  const countLabel = loading
    ? "..."
    : filteredCount === totalCount
      ? `${totalCount}`
      : `${filteredCount}/${totalCount}`;

  const mobileNavItems: Array<{ value: PrimarySection; label: string; icon: typeof BookOpen }> = [
    { value: "shelf", label: "Estante", icon: BookOpen },
    { value: "stats", label: "Estatísticas", icon: BarChart3 },
    { value: "insights", label: "Inteligência", icon: Compass },
    { value: "heranca", label: "Herança", icon: Hourglass },
  ];

  return (
    <>
      <header
        data-scrolled={scrolled}
        className={`header-glass sticky top-0 z-30 border-b ${
          scrolled ? "border-[var(--border-hairline)]" : "border-transparent"
        }`}
      >
        <div className="mx-auto flex max-w-[1760px] items-center justify-between gap-3 px-3 py-2.5 sm:px-6 sm:py-3">
          {/* Brand */}
          <div className="flex min-w-0 items-center gap-2.5">
            <button
              type="button"
              onClick={() => onSelectSection("cards")}
              className="group flex min-w-0 items-center gap-2.5 text-left cursor-pointer rounded-xl"
            >
              <span className="flex h-9 w-9 sm:h-10 sm:w-10 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-[#14171A] text-[var(--accent-gold)] shadow-[0_2px_10px_rgba(15,20,25,0.18)] transition-transform duration-200 group-hover:scale-[1.03]">
                <BookOpen className="h-4 w-4 sm:h-[18px] sm:w-[18px]" strokeWidth={1.85} />
              </span>
              <div className="min-w-0">
                <h1 className="font-serif-editorial truncate text-[17px] sm:text-[21px] font-semibold leading-none tracking-[-0.025em] text-[var(--ink-primary)]">
                  Minha Biblioteca
                </h1>
                <div className="mt-1 hidden truncate text-[11px] font-medium leading-none text-[var(--ink-muted)] sm:block">
                  Acervo Pessoal &amp; Herança Familiar
                </div>
              </div>
            </button>
          </div>

          {/* Primary Section Switcher — Desktop & Tablet */}
          <nav
            aria-label="Seções principais da biblioteca"
            className="hidden md:flex md:justify-center"
          >
            <SlidingTabs<PrimarySection>
              ariaLabel="Seções principais da biblioteca"
              size="sm"
              value={activePrimary}
              onChange={handlePrimaryChange}
              items={[
                {
                  value: "shelf",
                  label: (
                    <>
                      <BookOpen className="h-3.5 w-3.5" />
                      <span>Estante</span>
                    </>
                  ),
                },
                {
                  value: "stats",
                  label: (
                    <>
                      <BarChart3 className="h-3.5 w-3.5" />
                      <span>Estatísticas</span>
                    </>
                  ),
                },
                {
                  value: "insights",
                  label: (
                    <>
                      <Compass className="h-3.5 w-3.5" />
                      <span>Inteligência</span>
                    </>
                  ),
                },
                {
                  value: "heranca",
                  label: (
                    <>
                      <Hourglass className="h-3.5 w-3.5 text-[var(--accent-gold)]" />
                      <span>Herança 35 Anos</span>
                    </>
                  ),
                },
              ]}
            />
          </nav>

          {/* Right Controls */}
          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <span
              title={
                loading
                  ? "Carregando acervo"
                  : filteredCount === totalCount
                    ? `${totalCount} obras no acervo`
                    : `${filteredCount} de ${totalCount} obras exibidas`
              }
              className="hidden items-center gap-1.5 rounded-full bg-[var(--bg-subtle)]/85 px-3 py-1.5 text-[11px] font-medium text-[var(--ink-muted)] sm:inline-flex"
            >
              <span className="font-mono-tech font-semibold text-[var(--ink-primary)]">
                {countLabel}
              </span>
              <span>{loading ? "" : "obras"}</span>
            </span>

            {!user && (
              <span
                title="Você está navegando em modo de leitura. Entre com sua conta Google para editar o acervo."
                className="hidden items-center gap-1 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-1 text-[11px] font-medium text-[var(--ink-muted)] xl:inline-flex"
              >
                <Eye className="h-3 w-3 text-[var(--ink-faint)]" />
                <span>Leitura</span>
              </span>
            )}

            <button
              type="button"
              onClick={onToggleTheme}
              title={theme === "dark" ? "Mudar para tema claro" : "Mudar para tema escuro"}
              aria-label={theme === "dark" ? "Mudar para tema claro" : "Mudar para tema escuro"}
              className="btn-press inline-flex h-9 w-9 items-center justify-center rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)]/80 text-[var(--ink-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--ink-primary)] cursor-pointer"
            >
              {theme === "dark" ? (
                <Sun className="h-4 w-4 text-[var(--accent-gold)]" />
              ) : (
                <Moon className="h-4 w-4" />
              )}
            </button>

            {user ? (
              <DropdownMenu
                align="right"
                widthClass="w-60"
                trigger={({ open, toggle }) => (
                  <button
                    type="button"
                    aria-expanded={open}
                    aria-haspopup="menu"
                    onClick={toggle}
                    className="btn-press inline-flex h-9 items-center gap-2 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)]/80 pl-1.5 pr-2.5 sm:pr-3 text-xs font-semibold text-[var(--ink-primary)] hover:border-[var(--border-strong)] cursor-pointer"
                  >
                    {user.photoURL ? (
                      <img
                        src={user.photoURL}
                        alt={user.displayName || "Usuário"}
                        className="h-6 w-6 rounded-full object-cover ring-1 ring-[var(--border-hairline)]"
                      />
                    ) : (
                      <UserIcon className="h-4 w-4 text-[var(--ink-muted)]" />
                    )}
                    <span className="hidden max-w-[110px] truncate sm:inline">
                      {user.displayName || user.email}
                    </span>
                  </button>
                )}
              >
                {(close) => (
                  <div className="p-1">
                    <div className="px-2.5 py-2">
                      <div className="truncate text-xs font-semibold text-[var(--ink-primary)]">
                        {user.displayName || "Administrador"}
                      </div>
                      <div className="truncate text-[11px] text-[var(--ink-muted)]">{user.email}</div>
                    </div>
                    <div className="my-1 border-t border-[var(--border-hairline)]" />
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        close();
                        onLogout();
                      }}
                      className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-semibold text-[var(--accent-terracotta)] hover:bg-[var(--accent-terracotta-soft)] cursor-pointer"
                    >
                      <LogOut className="h-3.5 w-3.5" />
                      Sair da conta
                    </button>
                  </div>
                )}
              </DropdownMenu>
            ) : (
              <button
                type="button"
                onClick={onLogin}
                className="btn-press inline-flex h-9 items-center gap-1.5 rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 sm:px-3.5 text-xs font-semibold text-[var(--ink-primary)] hover:border-[var(--accent-pine)] hover:text-[var(--accent-pine)] cursor-pointer"
              >
                <LogIn className="h-3.5 w-3.5" />
                <span>Entrar</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Mobile Bottom Navigation Bar — translucent floating chrome */}
      <nav
        aria-label="Navegação principal mobile"
        className="header-glass fixed inset-x-0 bottom-0 z-30 border-t border-[var(--border-hairline)] md:hidden"
      >
        <div className="grid grid-cols-4 px-1 py-1">
          {mobileNavItems.map(({ value, label, icon: Icon }) => {
            const active = activePrimary === value;
            return (
              <button
                key={value}
                type="button"
                aria-current={active ? "page" : undefined}
                onClick={() => handlePrimaryChange(value)}
                className={`btn-press flex min-h-[46px] flex-col items-center justify-center gap-0.5 rounded-xl px-1 text-[11px] font-semibold cursor-pointer ${
                  active
                    ? "bg-[var(--accent-pine-soft)] text-[var(--accent-pine)]"
                    : "text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
                }`}
              >
                <Icon
                  className={`h-4 w-4 ${
                    value === "heranca" && !active ? "text-[var(--accent-gold)]" : ""
                  }`}
                />
                <span className="truncate">{label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </>
  );
}
