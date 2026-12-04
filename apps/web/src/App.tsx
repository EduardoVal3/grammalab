import { Route, Routes } from 'react-router-dom';
import AppShell from './components/layout/AppShell';
import { SessionProvider } from './context/SessionContext';
import ComparisonPage from './features/comparison/ComparisonPage';
import ConstructorPage from './features/grammars/ConstructorPage';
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
          <Route
            path="/simulador"
            element={
              <WorkspacePlaceholderPage
                title="Simulador paso a paso"
                description="Aquí explorarás diagramas AFD, cintas con pila PDA, árboles de derivación CYK y diagnósticos detallados de cada cadena."
              />
            }
          />
          <Route
            path="/ejercicios"
            element={
              <WorkspacePlaceholderPage
                title="Ejercicios y tutor pedagógico"
                description="Aquí practicarás pertenencia, clasificación y corrección de cadenas con seguimiento de progreso y pistas socráticas."
              />
            }
          />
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
