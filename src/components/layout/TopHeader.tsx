import {
  BarChart3,
  BookOpen,
  Compass,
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
  theme,
  onToggleTheme,
  user,
  onLogin,
  onLogout,
}: TopHeaderProps) {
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

  return (
    <header className="sticky top-0 z-30 border-b border-[var(--border-hairline)] bg-[var(--bg-surface)]/92 backdrop-blur-md">
      <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
        {/* Brand */}
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => onSelectSection("cards")}
            className="flex items-center gap-3 text-left cursor-pointer group"
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[var(--accent-gold)]/45 bg-[#181C20] text-[var(--accent-gold)] shadow-sm transition-transform duration-200 group-hover:scale-[1.03]">
              <BookOpen className="h-5 w-5" />
            </span>
            <div>
              <div className="font-serif-editorial text-lg font-bold leading-none tracking-tight text-[var(--ink-primary)] sm:text-xl">
                Minha Biblioteca
              </div>
              <div className="mt-1 text-[10px] font-bold uppercase tracking-[0.14em] text-[var(--accent-gold)]">
                Acervo &amp; Herança Familiar
              </div>
            </div>
          </button>
        </div>

        {/* Primary Section Switcher (Transitions.dev 16-tabs-sliding) */}
        <div className="order-3 flex w-full justify-start overflow-x-auto pb-0.5 sm:justify-center lg:order-2 lg:w-auto lg:pb-0">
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
        </div>

        {/* Right Controls */}
        <div className="order-2 flex items-center gap-2 lg:order-3">
          <span className="tabular-nums hidden rounded-full border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-3 py-1 text-xs font-semibold text-[var(--ink-muted)] sm:inline-flex">
            {filteredCount === totalCount
              ? `${totalCount} obras`
              : `${filteredCount} de ${totalCount}`}
          </span>

          <button
            type="button"
            onClick={onToggleTheme}
            title={theme === "dark" ? "Mudar para tema claro" : "Mudar para tema escuro"}
            aria-label="Alternar tema"
            className="btn-press inline-flex h-9 w-9 items-center justify-center rounded-full border border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-[var(--ink-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--ink-primary)] cursor-pointer"
          >
            {theme === "dark" ? <Sun className="h-4 w-4 text-[var(--accent-gold)]" /> : <Moon className="h-4 w-4" />}
          </button>

          {user ? (
            <DropdownMenu
              align="right"
              widthClass="w-60"
              trigger={({ toggle }) => (
                <button
                  type="button"
                  onClick={toggle}
                  className="btn-press inline-flex h-9 items-center gap-2 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-subtle)] pl-1.5 pr-3 text-xs font-semibold text-[var(--ink-primary)] hover:border-[var(--border-strong)] cursor-pointer"
                >
                  {user.photoURL ? (
                    <img
                      src={user.photoURL}
                      alt={user.displayName || "Usuário"}
                      className="h-6 w-6 rounded-full object-cover"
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
              className="btn-press inline-flex h-9 items-center gap-1.5 rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3.5 text-xs font-semibold text-[var(--ink-primary)] hover:border-[var(--accent-pine)] hover:text-[var(--accent-pine)] cursor-pointer"
            >
              <LogIn className="h-3.5 w-3.5" />
              <span>Entrar</span>
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
