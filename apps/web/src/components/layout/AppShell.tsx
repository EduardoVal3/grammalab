import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { useSession } from '../../context/SessionContext';
import AuthDialog from '../../features/auth/AuthDialog';
import {
  CloseMarkIcon,
  FoldEmblemIcon,
  MenuTabsIcon,
  UserStampIcon,
} from '../ui/PaperIcons';

const AuthModalContext = createContext<(mode?: 'login' | 'register') => void>(() => {});

export function useAuthModal() {
  return useContext(AuthModalContext);
}

const NAV_ITEMS = [
  { label: 'Inicio', to: '/' },
  { label: 'Comparativa', to: '/comparativa' },
  { label: 'Constructor', to: '/constructor' },
  { label: 'Simulador', to: '/simulador' },
  { label: 'Ejercicios', to: '/ejercicios' },
];

interface AppShellProps {
  children: ReactNode;
}

export default function AppShell({ children }: AppShellProps) {
  const { user, isAuthenticated, logout } = useSession();
  const [authOpen, setAuthOpen] = useState(false);
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const mobileMenuBtnRef = useRef<HTMLButtonElement | null>(null);

  const openAuth = useCallback((mode: 'login' | 'register' = 'login') => {
    setAuthMode(mode);
    setAuthOpen(true);
    setMobileNavOpen(false);
  }, []);

  useEffect(() => {
    if (!mobileNavOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMobileNavOpen(false);
        mobileMenuBtnRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileNavOpen]);

  return (
    <AuthModalContext.Provider value={openAuth}>
    <div className="min-h-screen flex flex-col">
      <a
        href="#contenido-principal"
        className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 rounded-[1px] border border-[var(--crimson-deep)] bg-[var(--crimson-fold)] px-4 py-2 text-sm font-bold text-[var(--pulp-bright)] shadow-[var(--shadow-crimson)]"
      >
        Saltar al contenido principal
      </a>
      <header className="sticky top-0 z-30 border-b-2 border-[var(--kraft-seam)]/75 bg-[var(--kraft-base)] bg-[url('/textures/kraft-board.png')] bg-[length:512px_512px] shadow-[0_4px_12px_rgba(30,21,10,0.22)]">
        <div className="mx-auto flex max-w-[1320px] items-center justify-between gap-3 px-4 py-2.5 sm:px-6 lg:px-8">
          {/* Brand Die-Cut Plate */}
          <Link
            to="/"
            className="group relative inline-flex items-stretch rounded-[1px] shadow-[var(--shadow-tab)] transition-transform duration-150 hover:-translate-y-px"
            aria-label="GrammaLab — Ir a la portada"
          >
            <span className="surface-crimson flex items-center justify-center px-3 py-2 text-[var(--pulp-bright)]">
              <FoldEmblemIcon className="h-5 w-5" />
            </span>
            <span className="surface-pulp-tab relative flex items-center border-l-0 px-4 py-2 shadow-none">
              <span className="type-mono text-base font-bold tracking-[-0.02em] text-[var(--ink-charcoal)]">
                GrammaLab
              </span>
              <span aria-hidden="true" className="slot-notch-right" />
            </span>
          </Link>

          {/* Desktop Die-Cut Tabbed Navigation Strip */}
          <nav
            aria-label="Navegación principal"
            className="hidden items-center md:flex"
          >
            <ul className="flex items-stretch divide-x divide-[var(--kraft-seam)]/50">
              {NAV_ITEMS.map((item, idx) => (
                <li key={item.to} className="relative flex items-stretch">
                  <NavLink
                    to={item.to}
                    end={item.to === '/'}
                    className={({ isActive }) =>
                      `relative flex items-center px-4 text-sm font-semibold transition-all duration-150 ${
                        isActive
                          ? 'surface-crimson z-10 -my-1 py-2.5 text-[var(--pulp-bright)]'
                          : 'surface-pulp-tab py-2 text-[var(--ink-muted)] hover:bg-[var(--pulp-bright)] hover:text-[var(--ink-charcoal)]'
                      }`
                    }
                  >
                    {({ isActive }) => (
                      <>
                        {idx === 0 && !isActive && (
                          <span aria-hidden="true" className="slot-notch-left" />
                        )}
                        {idx === NAV_ITEMS.length - 1 && !isActive && (
                          <span aria-hidden="true" className="slot-notch-right" />
                        )}
                        {isActive && (
                          <span
                            aria-hidden="true"
                            className="slot-notch-top"
                          />
                        )}
                        <span>{item.label}</span>
                      </>
                    )}
                  </NavLink>
                </li>
              ))}
            </ul>
          </nav>

          {/* Right Account Control + Mobile Menu Trigger */}
          <div className="flex items-center gap-2">
            {isAuthenticated && user ? (
              <div className="surface-pulp-tab relative hidden items-center gap-2.5 rounded-[1px] px-4 py-1.5 sm:inline-flex">
                <span aria-hidden="true" className="slot-notch-left" />
                <span aria-hidden="true" className="slot-notch-right" />
                <UserStampIcon className="h-4 w-4 text-[var(--crimson-fold)]" />
                <span className="max-w-[140px] truncate text-sm font-semibold text-[var(--ink-charcoal)]">
                  {user.name}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    logout();
                    setNotice('Has cerrado sesión. Puedes seguir explorando como invitado.');
                  }}
                  className="cursor-pointer border-l border-[var(--kraft-rule)] pl-2.5 text-xs font-semibold text-[var(--ink-muted)] hover:text-[var(--crimson-fold)]"
                >
                  Salir
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => openAuth('login')}
                className="group relative hidden cursor-pointer items-stretch rounded-[1px] shadow-[var(--shadow-tab)] transition-transform duration-150 hover:-translate-y-px sm:inline-flex"
              >
                <span
                  aria-hidden="true"
                  className="w-2.5 bg-[var(--crimson-fold)]"
                />
                <span className="surface-pulp-tab border-x-0 px-4 py-2 text-sm font-semibold text-[var(--ink-charcoal)] shadow-none group-hover:bg-[var(--pulp-bright)]">
                  Iniciar sesión
                </span>
                <span
                  aria-hidden="true"
                  className="relative flex w-2.5 items-center justify-center bg-[var(--crimson-fold)]"
                >
                  <span className="h-1.5 w-1.5 rounded-full bg-[var(--pulp-bright)]/85" />
                </span>
              </button>
            )}

            <button
              ref={mobileMenuBtnRef}
              type="button"
              onClick={() => setMobileNavOpen((prev) => !prev)}
              aria-expanded={mobileNavOpen}
              aria-label={mobileNavOpen ? 'Cerrar menú' : 'Abrir menú de navegación'}
              className="surface-pulp-tab relative inline-flex cursor-pointer items-center justify-center rounded-[1px] p-2 text-[var(--ink-charcoal)] md:hidden"
            >
              {mobileNavOpen ? (
                <CloseMarkIcon className="h-5 w-5" />
              ) : (
                <MenuTabsIcon className="h-5 w-5" />
              )}
            </button>
          </div>
        </div>

        {/* Mobile Paper Drawer */}
        {mobileNavOpen && (
          <div className="border-t border-[var(--kraft-seam)]/55 bg-[var(--pulp-base)] bg-[url('/textures/pulp-paper.png')] px-4 py-3 shadow-[var(--shadow-sheet)] md:hidden">
            <nav aria-label="Navegación móvil" className="flex flex-col gap-1">
              {NAV_ITEMS.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.to === '/'}
                  onClick={() => setMobileNavOpen(false)}
                  className={({ isActive }) =>
                    `rounded-[1px] px-3.5 py-2.5 text-sm font-semibold ${
                      isActive
                        ? 'surface-crimson text-[var(--pulp-bright)]'
                        : 'text-[var(--ink-charcoal)] hover:bg-[var(--pulp-shaded)]'
                    }`
                  }
                >
                  {item.label}
                </NavLink>
              ))}
            </nav>

            <div className="mt-3 border-t border-[var(--kraft-rule)] pt-3">
              {isAuthenticated && user ? (
                <div className="flex items-center justify-between gap-3">
                  <span className="truncate text-sm font-semibold text-[var(--ink-charcoal)]">
                    {user.name}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      logout();
                      setMobileNavOpen(false);
                      setNotice('Sesión cerrada. Sigues en modo invitado.');
                    }}
                    className="cursor-pointer text-sm font-semibold text-[var(--crimson-fold)] underline"
                  >
                    Cerrar sesión
                  </button>
                </div>
              ) : (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => openAuth('login')}
                    className="surface-crimson flex-1 cursor-pointer rounded-[1px] px-3 py-2 text-sm font-semibold"
                  >
                    Iniciar sesión
                  </button>
                  <button
                    type="button"
                    onClick={() => openAuth('register')}
                    className="surface-pulp-tab flex-1 cursor-pointer rounded-[1px] px-3 py-2 text-sm font-semibold text-[var(--ink-charcoal)]"
                  >
                    Crear cuenta
                  </button>
                </div>
              )}
            </div>
          </div>
        )}
      </header>

      {notice && (
        <div
          role="status"
          className="mx-auto mt-4 w-full max-w-[1320px] px-4 sm:px-6 lg:px-8"
        >
          <div className="surface-pulp flex items-center justify-between gap-4 rounded-[1px] border-[var(--forest-accept)]/50 bg-[var(--forest-tint)] px-4 py-2.5 text-sm font-medium text-[var(--forest-accept)]">
            <span>{notice}</span>
            <button
              type="button"
              onClick={() => setNotice(null)}
              aria-label="Cerrar aviso"
              className="cursor-pointer p-1 hover:opacity-75"
            >
              <CloseMarkIcon className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* Continuous Architectural Scored Kraft Board Frame */}
      <div id="contenido-principal" tabIndex={-1} className="mx-auto flex w-full max-w-[1340px] flex-1 flex-col outline-none">
        <div className="board-frame flex-1">{children}</div>
      </div>

      <footer className="board-seam-top bg-[var(--kraft-deep)]/55">
        <div className="mx-auto flex max-w-[1340px] flex-col items-start justify-between gap-3 px-5 py-5 text-sm text-[var(--ink-charcoal)] sm:flex-row sm:items-center sm:px-8">
          <div className="flex items-start gap-2.5 sm:items-center">
            <span className="surface-crimson inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-[1px]">
              <FoldEmblemIcon className="h-4 w-4" />
            </span>
            <p className="m-0 leading-snug text-[var(--ink-charcoal)]">
              <span className="type-mono font-bold tracking-[-0.02em]">GrammaLab</span>{' '}
              <span>· Laboratorio interactivo de gramáticas formales y autómatas.</span>
            </p>
          </div>
          <nav
            aria-label="Accesos del pie"
            className="flex flex-wrap gap-5 text-xs font-bold text-[var(--ink-charcoal)]"
          >
            <Link to="/comparativa" className="hover:text-[var(--ink-charcoal)] hover:underline">
              Comparativa L₁ y L₂
            </Link>
            <Link to="/constructor" className="hover:text-[var(--ink-charcoal)] hover:underline">
              Constructor
            </Link>
            <Link to="/simulador" className="hover:text-[var(--ink-charcoal)] hover:underline">
              Simulador
            </Link>
            <Link to="/ejercicios" className="hover:text-[var(--ink-charcoal)] hover:underline">
              Ejercicios
            </Link>
          </nav>
        </div>
      </footer>

      <AuthDialog
        open={authOpen}
        initialMode={authMode}
        onClose={() => setAuthOpen(false)}
        onAuthenticated={(msg) => setNotice(msg)}
      />
    </div>
    </AuthModalContext.Provider>
  );
}
