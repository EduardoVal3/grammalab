import { Route, Routes } from 'react-router-dom';
import AppShell from './components/layout/AppShell';
import { SessionProvider } from './context/SessionContext';
import ComparisonPage from './features/comparison/ComparisonPage';
import ConstructorPage from './features/grammars/ConstructorPage';
import SimulatorPage from './features/simulator/SimulatorPage';
import ExercisesPage from './features/exercises/ExercisesPage';
import HomePage from './pages/HomePage';
import WorkspacePlaceholderPage from './pages/WorkspacePlaceholderPage';

export default function App() {
  return (
    <SessionProvider>
      <AppShell>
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
      </AppShell>
    </SessionProvider>
  );
}
