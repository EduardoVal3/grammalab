import { Suspense, lazy } from 'react';
import { Route, Routes } from 'react-router-dom';
import AppShell from './components/layout/AppShell';
import { SessionProvider } from './context/SessionContext';
import HomePage from './pages/HomePage';

const ComparisonPage = lazy(() => import('./features/comparison/ComparisonPage'));
const ConstructorPage = lazy(() => import('./features/grammars/ConstructorPage'));
const SimulatorPage = lazy(() => import('./features/simulator/SimulatorPage'));
const ExercisesPage = lazy(() => import('./features/exercises/ExercisesPage'));
const WorkspacePlaceholderPage = lazy(() => import('./pages/WorkspacePlaceholderPage'));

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

export default function App() {
  return (
    <SessionProvider>
      <AppShell>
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
      </AppShell>
    </SessionProvider>
  );
}
