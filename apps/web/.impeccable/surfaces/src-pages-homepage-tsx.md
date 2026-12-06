---
version: 1
slug: "src-pages-homepage-tsx"
primary_target: "src/pages/HomePage.tsx"
related_targets: ["src/components/layout/AppShell.tsx"]
---

# Surface Brief — Portada Interactiva GrammaLab (`/`)

- **Scope:** `src/pages/HomePage.tsx` (y shell global compartido en `src/components/layout/AppShell.tsx`)
- **Visitor Mode:** Persuade
- **Audience & Job:** Estudiantes y docentes de Teoría de la Computación en español (en estudio individual o proyectando en aula) que abren GrammaLab por primera vez y necesitan comprobar en segundos que pueden ejecutar gramáticas formales $G=(V,\Sigma,P,S)$ y observar la diferencia real entre memoria finita (AFD) y pila (PDA) sin registro obligatorio.
- **Constraints:** Cero jerga técnica o de infraestructura, cero referencias académicas a cursos/universidades en UI, cero testimonios/métricas inventadas, estructura y número de secciones completamente distintos al frontend previo (sin filas de 4 tarjetas genéricas).
- **Critique Reference:** `.impeccable/mocks/decision/challenger-menagerie.png` (y QUALITY BAR `kinetic-sculpture-automata-crank-paper-menagerie`)

## Direction contract

THESIS: GrammaLab es un autómata mecánico de papel troquelado donde las gramáticas formales cobran vida física al girar una manivela; rechaza de plano el hero SaaS genérico con tarjetas redondeadas e iconos simétricos.

OWN-WORLD: Tablero de cartón kraft cálido con fibra visible (`#C7B597` / `#BA9F7B`), papel blanco pulpa troquelado con muescas y ojales (`#EFECE4` / `#F7F4EC`), tinta carbón tipográfica (`#221F1B`), sombra direccional proyectada desde arriba-izquierda y un único acento carmesí de pliegue activo (`#A92622`), con verde bosque (`#246144`) reservado a veredictos de aceptación. Tipografía condensada de imprenta para titulares, sans-serif técnica clara para interfaz y monoespaciada tabular para símbolos formales.

STORY: El visitante entiende de un vistazo qué hace el laboratorio al ver $L_1$ (AFD de 3 estados) y $L_2$ (pila en fuelle de paréntesis) responder juntos al deslizar o girar la manivela, comprueba con el motor determinista real que puede probar sus propias cadenas sin crear cuenta, y salta en un clic al simulador, la comparativa, el constructor o la práctica.

FIRST VIEWPORT: Barra superior de pestañas troqueladas (`GrammaLab` con emblema carmesí, `Inicio`, `Comparativa`, `Constructor`, `Simulador`, `Ejercicios`, `Iniciar sesión`). Izquierda: titular en bloque carbón/carmesí «ACCIONA LA GRAMÁTICA. OBSERVA CADA TRANSICIÓN.», subtítulo breve sobre $G=(V,\Sigma,P,S)$, campo ranurado de cadena interactivo (`aab` / `(())`) y botones primarios con remache (`Probar simulador` carmesí + `Comparar L₁ y L₂`). Derecha: caja de relieve en cartón kraft con pestañas `L₁ · AFD` (discos `q₀ → q₁ → q₂` unidos por bielas remachadas) y `L₂ · AP (Pila)` (fuelle acordeón 3D en ranura de cartón), sincronizados por una manivela carmesí deslizable sobre riel horizontal con controles de paso (`Paso 1 · 2 · 3 · Avanzar`). Debajo del pliegue: sección asimétrica de dos columnas («Por qué un autómata finito no puede contar» frente al índice vivo de las 6 gramáticas oficiales) y cierre directo al taller de práctica, sin filas de 4 tarjetas.

FORM: `kinetic-sculpture-automata-crank-paper-menagerie` (retador elegido por el usuario, posición de retador competitivo 3 en el sorteo), `seed:ad34c67acfbb7f9d`. Interacción firma: manivela carmesí arrastrable por puntero y teclado que rota físicamente mientras sincroniza el estado activo de $L_1$ (AFD), la cinta de entrada y el fuelle 3D plegable de la pila de $L_2$ (PDA) en tiempo real usando el motor formal determinista.

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
