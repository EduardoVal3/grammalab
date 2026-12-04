import { Route, Routes } from 'react-router-dom';
import AppShell from './components/layout/AppShell';
import { SessionProvider } from './context/SessionContext';
import HomePage from './pages/HomePage';
import WorkspacePlaceholderPage from './pages/WorkspacePlaceholderPage';

export default function App() {
  return (
    <SessionProvider>
      <AppShell>
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route
            path="/comparativa"
            element={
              <WorkspacePlaceholderPage
                title="Comparativa L₁ y L₂"
                description="Este espacio contrasta paso a paso la memoria finita de un autómata finito frente a la pila de un autómata con pila. Mientras completamos su reconstrucción visual, puedes probar ambos modelos en vivo desde la portada."
              />
            }
          />
          <Route
            path="/constructor"
            element={
              <WorkspacePlaceholderPage
                title="Constructor de gramáticas"
                description="Aquí podrás crear, validar y clasificar tus propias gramáticas formales G = (V, Σ, P, S) junto a las plantillas oficiales."
              />
            }
          />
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
