import { Component, Suspense, lazy, type ErrorInfo, type ReactNode } from 'react';
import { Route, Routes } from 'react-router-dom';
import AppShell from './components/layout/AppShell';
import { PaperButton } from './components/ui/PaperControls';
import { SessionProvider } from './context/SessionContext';
import { useRouteSeo } from './hooks/useRouteSeo';
import HomePage from './pages/HomePage';

const ComparisonPage = lazy(() => import('./features/comparison/ComparisonPage'));
const ConstructorPage = lazy(() => import('./features/grammars/ConstructorPage'));
const SimulatorPage = lazy(() => import('./features/simulator/SimulatorPage'));
const ExercisesPage = lazy(() => import('./features/exercises/ExercisesPage'));
const WorkspacePlaceholderPage = lazy(() => import('./pages/WorkspacePlaceholderPage'));

interface ErrorBoundaryState {
  hasError: boolean;
}

class AppErrorBoundary extends Component<{ children: ReactNode }, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(_error: Error, _info: ErrorInfo): void {
    // simplificacion: sin telemetría externa ni exposición de detalles técnicos en UI
  }

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <main className="mx-auto max-w-[960px] px-4 py-14 sm:px-6 lg:px-8">
        <section
          role="alert"
          className="surface-pulp relative rounded-[1px] p-8 sm:p-10"
        >
          <span aria-hidden="true" className="slot-notch-top" />
          <h1 className="type-display text-3xl text-[var(--ink-charcoal)] sm:text-4xl">
            No pudimos mostrar esta sección
          </h1>
          <p className="mt-3 max-w-[58ch] text-base leading-relaxed text-[var(--ink-muted)]">
            Ocurrió un imprevisto al preparar la pantalla. Recarga la página o vuelve al inicio
            para continuar trabajando con normalidad.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <PaperButton
              type="button"
              variant="primary"
              withRivet
              onClick={() => window.location.assign('/')}
            >
              Volver al inicio
            </PaperButton>
            <PaperButton
              type="button"
              variant="secondary"
              onClick={() => window.location.reload()}
            >
              Recargar página
            </PaperButton>
          </div>
        </section>
      </main>
    );
  }
}

function RouteLoadingSheet() {
  return (
    <main className="mx-auto max-w-[960px] px-4 py-12 sm:px-6 lg:px-8">
      <div
        role="status"
        aria-live="polite"
        className="surface-pulp relative rounded-[1px] p-6 sm:p-8"
      >
        <span aria-hidden="true" className="slot-notch-top" />
        <p className="m-0 text-sm font-bold text-[var(--ink-charcoal)]">
          Cargando espacio de trabajo…
        </p>
        <div className="mt-4 space-y-2.5">
          <div className="h-4 w-2/3 rounded-[1px] bg-[var(--pulp-shaded)] animate-pulse" />
          <div className="h-4 w-1/2 rounded-[1px] bg-[var(--pulp-shaded)] animate-pulse" />
        </div>
      </div>
    </main>
  );
}

function AppRoutes() {
  useRouteSeo();

  return (
    <AppErrorBoundary>
      <Suspense fallback={<RouteLoadingSheet />}>
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/comparativa" element={<ComparisonPage />} />
          <Route path="/constructor" element={<ConstructorPage />} />
          <Route path="/simulador" element={<SimulatorPage />} />
          <Route path="/ejercicios" element={<ExercisesPage />} />
          <Route
            path="*"
            element={
              <WorkspacePlaceholderPage
                title="Página no encontrada"
                description="La dirección que buscaste no corresponde a ningún espacio del laboratorio."
              />
            }
          />
        </Routes>
      </Suspense>
    </AppErrorBoundary>
  );
}

export default function App() {
  return (
    <SessionProvider>
      <AppShell>
        <AppRoutes />
      </AppShell>
    </SessionProvider>
  );
}
