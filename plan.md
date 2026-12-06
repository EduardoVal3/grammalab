# plan.md — Plan de Desarrollo por Fases y Reparto del Equipo

> **Tablero vivo del proyecto GrammaLab.** Conserva el historial completo de Fases 1–4.2 (motor formal con 140 pruebas y API endurecida con 32 pruebas), incorpora la **Fase 5** para la reconstrucción SaaS desde cero de `apps/web` bajo `/impeccable` (mundo visual **Autómata de Papel con Manivela**) más ajustes puntuales de experiencia en `apps/api`, y pospone el despliegue gratuito en producción a la **Fase 6** hasta validar todo localmente.

**Leyenda de estados:**
- `[ ]` Pendiente
- `[/]` En progreso
- `[x]` Completada y verificada

---

## 1. Resumen de Carga de Trabajo (Equitativa 4 × 4)

| Integrante | Cuenta | Fase 1 | Fase 2 | Fase 3 | Fase 4 | Total |
| :--- | :--- | :--- | :--- | :--- | :--- | :---: |
| **Eduardo Valenzuela** | `20231001440` | `1.1` Monorepo, Docker DB y NestJS/Prisma | `2.2` API de Gramáticas y Simulación | `3.4` FE Ejercicios + Panel Tutor IA | `4.3` Deploy Neon (DB) + Render (API) | **4** |
| **Angela Baires** | `20241900129` | `1.2` Engine: Tipos, Parser y Validador | `2.1` Engine: AFD, PDA y FNC/CYK | `3.3` FE Diagnóstico + Comparativa $L_1$/$L_2$ | `4.1` QA Integral del Motor Formal | **4** |
| **Angel Castillo** | `20251900173` | `1.4` Auth JWT y Seeds PostgreSQL | `2.3` Diagnóstico/Generador + API Ejercicios | `3.2` Backend Asistente IA (Gemini/Groq) | `4.2` Seguridad API y Resiliencia IA | **4** |
| **Jenifer Padilla** | `20241900042` | `1.3` FE Base (React/Vite/Tailwind) y Layout | `2.4` FE Auth, Biblioteca y Constructor | `3.1` FE Visualizador Dual (AFD/PDA/CYK) | `4.4` Deploy FE, Pulido UX y `README.md` | **4** |

---

## 2. Mapa de Dependencias entre Subfases

```mermaid
flowchart TD
    S11["1.1 Eduardo: Monorepo + DB + API Base"] --> S14["1.4 Angel: Auth JWT + Seeds"]
    S11 --> S22["2.2 Eduardo: API Gramáticas"]
    S12["1.2 Angela: Engine Tipos + Parser"] --> S21["2.1 Angela: Engine AFD + PDA + CYK"]
    S12 --> S22
    S12 --> S24["2.4 Jenifer: FE Constructor"]
    S13["1.3 Jenifer: FE Base + Layout"] --> S24
    S14 --> S22
    S14 --> S23["2.3 Angel: Diagnóstico + API Ejercicios"]
    S21 --> S22
    S21 --> S23
    S21 --> S31["3.1 Jenifer: FE Visualizador Dual"]
    S22 --> S24
    S24 --> S31
    S23 --> S32["3.2 Angel: Backend Asistente IA"]
    S23 --> S33["3.3 Angela: FE Diagnóstico + L1/L2"]
    S23 --> S34["3.4 Eduardo: FE Ejercicios + Tutor IA"]
    S31 --> S33
    S32 --> S34
    S33 --> S41["4.1 Angela: QA Motor Formal"]
    S34 --> S42["4.2 Angel: Seguridad + Resiliencia IA"]
    S41 --> S43["4.3 Eduardo: Deploy Neon + Render"]
    S42 --> S43
    S43 --> S44["4.4 Jenifer: Deploy FE + UX + README"]
```

---

## 3. Detalle de Fases y Subfases

### FASE 1: Cimientos del Monorepo, Base de Datos y Contratos Base
*Meta: Tener el monorepo listo para compilar, PostgreSQL 17 operativo (Docker o local), esquema Prisma migrado, tipos/parser base del motor formal, esqueleto del frontend y autenticación + datos semilla.*

- [x] **Subfase 1.1 — Inicialización del Monorepo, PostgreSQL 17 (Docker opcional) y NestJS + Prisma Base**
  - **Responsable:** Eduardo Valenzuela (`20231001440`)
  - **Depende de:** Ninguna
  - **Alcance / Carpeta principal:** `package.json` raíz, `.gitignore`, `docker-compose.yml`, `apps/api/prisma/schema.prisma`, `apps/api/src/{prisma,health,common,app.module.ts,main.ts}`, `apps/api/.env.example`.
  - **Entregables:**
    - Configurar `npm workspaces` (`packages/*`, `apps/*`) y scripts raíz (`db:up`, `db:down`, `db:migrate`, `db:seed`, `dev:api`, `dev:web`, `dev`, `build`, `test`, `typecheck`).
    - Crear `docker-compose.yml` **únicamente** con `postgres:17-alpine`, volumen persistente y `healthcheck`.
    - Inicializar `apps/api` (NestJS + TypeScript strict + `ValidationPipe` global + CORS por `CORS_ORIGIN` + prefijo `/api`).
    - Definir `schema.prisma` completo (`users`, `grammars`, `exercises`, `exercise_attempts`, `ai_interactions`), generar migración inicial y exponer `GET /api/health` verificando conectividad real a PostgreSQL.
    - Documentar en `apps/api/.env.example` la configuración tanto para Docker como para PostgreSQL 17 local.
  - **Criterios de aceptación (DoD):** `apps/api` arranca en host local contra PostgreSQL 17 (Docker o local), `prisma migrate dev` corre limpio y `GET /api/health` responde `200 OK` con `{ status: "ok", db: "connected" }`.

- [x] **Subfase 1.2 — Paquete Compartido `@grammalab/formal-engine`: Tipos, Parser, Validador y Clasificador**
  - **Responsable:** Angela Baires (`20241900129`)
  - **Depende de:** Ninguna *(puede iniciar en paralelo a 1.1; al fusionar se vincula a `npm workspaces`)*
  - **Alcance / Carpeta principal:** `packages/formal-engine/src/{types,parser,index.ts}` + tests Vitest.
  - **Entregables:**
    - Definir interfaces compartidas de `Grammar`, `Production`, `GrammarValidationResult`, `ChomskyType`, `SimulationStep`, `SimulationResult`, `DiagnosticResult`, `ExercisePayload` y `EvaluationResult`.
    - Implementar parser de producciones desde texto (`S -> aSb | ε`, soportando `ε`, `lambda`, `''`) y constructor estructurado.
    - Implementar validador formal ($V \cap \Sigma = \emptyset$, $S \in V$, símbolos declarados, símbolos inalcanzables/improductivos) y clasificador estructural (**Tipo 3 Regular** lineal derecha/izquierda vs. **Tipo 2 Libre de Contexto** indicando qué reglas rompen regularidad).
    - Escribir batería inicial de tests unitarios en Vitest.
  - **Criterios de aceptación (DoD):** El paquete compila sin dependencias externas de UI/backend y todos los tests unitarios de parser, validación y clasificación pasan.

- [x] **Subfase 1.3 — Inicialización del Frontend (`apps/web`: React + Vite + Tailwind) y Layout Base**
  - **Responsable:** Jenifer Padilla (`20241900042`)
  - **Depende de:** Ninguna *(puede iniciar en paralelo a 1.1)*
  - **Alcance / Carpeta principal:** `apps/web/src/{api,context,components,pages,App.tsx,main.tsx}`, `apps/web/.env.example`.
  - **Entregables:**
    - Inicializar `apps/web` con Vite + React + TypeScript + Tailwind CSS + `react-router-dom`.
    - Implementar cliente HTTP tipado (`src/api/client.ts`) apuntando a `VITE_API_URL`, adjuntando JWT si existe y detectando respuestas lentas (*cold start* de Render).
    - Crear `SessionContext` soportando **modo invitado** (`sessionKey` persistente + `localStorage`) y **usuario autenticado**.
    - Crear layout principal responsivo, navegación entre secciones (*Inicio / Comparativa*, *Constructor*, *Simulador*, *Ejercicios*), manejo de errores y banner de estado del servidor (`/api/health`).
  - **Criterios de aceptación (DoD):** `apps/web` arranca en `http://localhost:5173`, navega entre rutas base, compila con `npm run build` sin errores de tipos y muestra el estado de conexión con la API.

- [x] **Subfase 1.4 — Autenticación Ligera (JWT) y Seeds Oficiales en PostgreSQL**
  - **Responsable:** Angel Castillo (`20251900173`)
  - **Depende de:** `1.1`
  - **Alcance / Carpeta principal:** `apps/api/src/auth/*`, `apps/api/prisma/seed.ts`.
  - **Entregables:**
    - Implementar `POST /api/auth/register`, `POST /api/auth/login` y `GET /api/auth/me` con `bcrypt`, `@nestjs/jwt`, `JwtAuthGuard` y `OptionalJwtAuthGuard`.
    - Crear `apps/api/prisma/seed.ts` **idempotente** que cargue plantillas oficiales de gramáticas y ejercicios en los 3 niveles:
      - $L_1$: cadenas sobre $\{a, b\}$ terminadas en `ab` (Regular).
      - $L_2$: paréntesis balanceados $\{ (^n )^n \mid n \ge 0 \}$ (Libre de Contexto).
      - Ejemplos adicionales: $a^n b^n$, identificadores regulares, palíndromos simples y expresiones aritméticas básicas.
  - **Criterios de aceptación (DoD):** Registro/login/me funcionan con validación DTO, nunca exponen `passwordHash`, y `npm run db:seed` puede ejecutarse 2 veces seguidas sin duplicar registros.

---

### FASE 2: Motor Formal Completo y API Core
*Meta: Completar el núcleo algorítmico (AFD, PDA, CYK, diagnósticos y generador), exponer los endpoints de gramáticas y ejercicios en NestJS, y construir el editor/biblioteca en el frontend.*

- [x] **Subfase 2.1 — Motor Dual Completo: Reconocedor Regular (AFD) y Libre de Contexto (PDA + FNC/CYK)**
  - **Responsable:** Angela Baires (`20241900129`)
  - **Depende de:** `1.2`
  - **Alcance / Carpeta principal:** `packages/formal-engine/src/{dfa,pda,cyk}/*` + tests Vitest.
  - **Entregables:**
    - **Módulo AFD:** Conversión de gramática regular lineal derecha $\rightarrow$ AFN-$\varepsilon$ $\rightarrow$ AFD (subconjuntos), soporte de definición directa de AFD, y simulador paso a paso retornando grafo (`nodes`, `edges`) y traza completa.
    - **Módulo PDA:** Simulador paso a paso (cinta, estado, pila con operaciones `push`/`pop`/`noop`) con protección contra bucles $\varepsilon$ (`MAX_STEPS`) y soporte nativo para lenguajes anidados como $L_2$ y $a^n b^n$.
    - **Módulo FNC/CYK:** Conversión de GLC válida a Forma Normal de Chomsky, tabla CYK y reconstrucción de árbol de derivación para pertenencia general de GLC.
  - **Criterios de aceptación (DoD):** Pruebas unitarias pasando para $L_1$, $L_2$, $\varepsilon$, cadenas válidas/inválidas, ciclos $\varepsilon$ y GLC generales en CYK.

- [x] **Subfase 2.2 — API REST de Gramáticas y Simulación (`apps/api/src/grammars`)**
  - **Responsable:** Eduardo Valenzuela (`20231001440`)
  - **Depende de:** `1.1`, `1.2`, `1.4`, `2.1`
  - **Alcance / Carpeta principal:** `apps/api/src/grammars/*`.
  - **Entregables:**
    - Implementar `GET /api/grammars`, `GET /api/grammars/:id`, `POST /api/grammars`, `PATCH /api/grammars/:id`, `DELETE /api/grammars/:id` respetando permisos de dueño e inmutabilidad de `isTemplate = true`.
    - Implementar `POST /api/grammars/validate` y `POST /api/grammars/simulate` delegando al paquete `@grammalab/formal-engine`.
    - DTOs estrictos y pruebas de controlador/servicio.
  - **Criterios de aceptación (DoD):** CRUD completo persistido en PostgreSQL 17, validaciones formales activas y simulación funcional para AFD, PDA y CYK vía API.

- [x] **Subfase 2.3 — Diagnóstico Formal, Generador de Ejercicios y API de Ejercicios (`apps/api/src/exercises`)**
  - **Responsable:** Angel Castillo (`20251900173`)
  - **Depende de:** `1.4`, `2.1`
  - **Alcance / Carpeta principal:** `packages/formal-engine/src/{diagnostics,generator}/*`, `apps/api/src/exercises/*`.
  - **Entregables:**
    - En `@grammalab/formal-engine`: diagnóstico exacto de rechazo (índice/símbolo, sin transición AFD, estado no aceptador, subdesbordamiento o residuo de pila PDA, fallo CYK), generador de contraejemplos, sugerencia de corrección mínima válida y generador paramétrico de cadenas válidas y *near-miss*.
    - En `apps/api/src/exercises`: `GET /api/exercises`, `POST /api/exercises/generate`, `POST /api/exercises/:id/evaluate` (verificación determinista + persistencia en `exercise_attempts`) y `GET /api/exercises/progress`.
  - **Criterios de aceptación (DoD):** Evaluaciones persistidas correctamente para usuarios JWT e invitados (`sessionKey`), diagnósticos verificados con tests unitarios para $L_1$ (`aba`) y $L_2$ (`(()`, `())`).

- [x] **Subfase 2.4 — Frontend: Autenticación, Biblioteca y Constructor de Gramáticas**
  - **Responsable:** Jenifer Padilla (`20241900042`)
  - **Depende de:** `1.2`, `1.3`, `2.2`
  - **Alcance / Carpeta principal:** `apps/web/src/features/{auth,grammars}/*`.
  - **Entregables:**
    - Vistas/modales de registro, inicio de sesión y cambio transparente con modo invitado.
    - Biblioteca de gramáticas (plantillas oficiales + propias) con filtros por tipo (Tipo 3 / Tipo 2).
    - Constructor interactivo $G = (V, \Sigma, P, S)$ (formulario guiado + editor textual rápido) con validación instantánea en cliente usando `@grammalab/formal-engine`, insignia automática de Jerarquía de Chomsky y exportar/importar JSON.
  - **Criterios de aceptación (DoD):** Un usuario puede cargar una plantilla, crear/editar una gramática propia, ver errores sintácticos en tiempo real, guardarla en PostgreSQL (si está logueado) y exportarla en JSON.

---

### FASE 3: Visualización Interactiva e Integración del Asistente de IA
*Meta: Entregar la experiencia completa del laboratorio visual paso a paso, el diagnóstico interactivo, los ejercicios y el asistente pedagógico con IA con respaldo gratuito.*

- [x] **Subfase 3.1 — Frontend: Visualizador del Motor Dual (AFD con React Flow + Pila PDA + Árbol CYK)**
  - **Responsable:** Jenifer Padilla (`20241900042`)
  - **Depende de:** `2.1`, `2.4`
  - **Alcance / Carpeta principal:** `apps/web/src/features/simulator/*`.
  - **Entregables:**
    - Lienzo interactivo de **AFD** con React Flow: estados iniciales/aceptación diferenciados, resaltado dinámico del estado y transición activa en cada paso.
    - Visualizador de **PDA**: cinta de entrada con cabezal móvil, estado de control y pila vertical con animaciones claras de `push` / `pop`.
    - Vista de **CYK**: árbol de derivación interactivo (y tabla opcional colapsable) para gramáticas libres de contexto.
    - Barra de controles: paso anterior, paso siguiente, reproducir/pausar, velocidad, reiniciar y tabla de configuraciones instantáneas.
  - **Criterios de aceptación (DoD):** Ejecutar paso a paso `aab`/`aba` en $L_1$ y `(())`/`(()` en $L_2$ sin congelar la UI, con sincronización exacta entre cinta, diagrama/pila y tabla de trazas.

- [x] **Subfase 3.2 — Backend: Asistente Pedagógico con IA (`apps/api/src/assistant`)**
  - **Responsable:** Angel Castillo (`20251900173`)
  - **Depende de:** `2.3`
  - **Alcance / Carpeta principal:** `apps/api/src/assistant/*`.
  - **Entregables:**
    - Integración de proveedor principal **Google AI Studio (`@google/genai`, Gemini Flash Free)** y proveedor de respaldo **Groq Cloud API (Free)** ante HTTP `429`, 5xx o timeout.
    - Fallback determinista limpio cuando no haya cuota o claves configuradas.
    - Endpoints `POST /api/assistant/hint` (Niveles 1, 2 y 3 con *system prompt* socrático), `POST /api/assistant/explain` y `POST /api/assistant/chat` (contexto compacto limitado a últimos 6 mensajes).
    - Protección con `@nestjs/throttler` y registro en `ai_interactions` (sin datos personales).
  - **Criterios de aceptación (DoD):** Los 3 endpoints funcionan con Gemini, conmutan automáticamente a Groq al simular `429` y degradan a respuesta determinista sin error 500 si ambos fallan.

- [x] **Subfase 3.3 — Frontend: Panel de Diagnóstico Formal, Contraejemplos y Vista Comparativa ($L_1$ vs. $L_2$)**
  - **Responsable:** Angela Baires (`20241900129`)
  - **Depende de:** `2.3`, `3.1`
  - **Alcance / Carpeta principal:** `apps/web/src/features/diagnostics/*`.
  - **Entregables:**
    - Panel de diagnóstico visual: resalta el índice y carácter exacto del fallo en la cadena, muestra estado residual de pila o transición faltante, contraejemplo y botón **"Probar cadena corregida"** conectado al simulador.
    - Vista didáctica comparativa lado a lado del caso base ($L_1$ terminación `ab` en AFD vs. $L_2 = \{ (^n )^n \mid n \ge 0 \}$ en PDA), destacando visualmente la diferencia entre memoria finita y pila.
  - **Criterios de aceptación (DoD):** Al evaluar una cadena inválida, el usuario ve la causa exacta y puede cargar la sugerencia corregida en 1 clic; la vista comparativa ejecuta ambos modelos de forma interactiva.

- [x] **Subfase 3.4 — Frontend: Módulo de Ejercicios Interactivos, Progreso y Panel del Tutor IA**
  - **Responsable:** Eduardo Valenzuela (`20231001440`)
  - **Depende de:** `2.3`, `3.2`
  - **Alcance / Carpeta principal:** `apps/web/src/features/{exercises,assistant}/*`.
  - **Entregables:**
    - Interfaz de práctica para las 3 modalidades (`MEMBERSHIP`, `CLASSIFICATION`, `CORRECTION`), filtros por dificultad y botón para generar nuevos ejercicios dinámicos.
    - Retroalimentación determinista inmediata + tablero de progreso/racha conectado a `GET /api/exercises/progress` (y respaldo local en modo invitado).
    - Panel lateral del **Asistente IA**: botones de **Pista Nivel 1 / 2 / 3**, botón **"Explicar mi error"** conectado al diagnóstico real y **chat contextual** del ejercicio, mostrando badge discreto si opera en modo respaldo/determinista.
  - **Criterios de aceptación (DoD):** Flujo completo de práctica: resolver ejercicio $\rightarrow$ fallar intencionalmente $\rightarrow$ ver diagnóstico exacto $\rightarrow$ pedir Pista Nivel 1/2/3 y explicación IA $\rightarrow$ corregir y registrar acierto.

---

### FASE 4: Calidad del Motor Formal y Seguridad de API
*Meta: Endurecer el motor determinista y la API antes de la reconstrucción SaaS del frontend y del despliegue gratuito.*

- [x] **Subfase 4.1 — Pruebas Integrales del Motor Formal y Consistencia Cliente–Servidor**
  - **Responsable:** Angela Baires (`20241900129`)
  - **Depende de:** `3.1`, `3.3`
  - **Alcance / Carpeta principal:** `packages/formal-engine/tests/*`.
  - **Entregables:**
    - Suite exhaustiva de casos borde: gramáticas regulares derechas e izquierdas, $\varepsilon$-producciones, recursión izquierda en GLC/CYK, cadenas vacías, PDA con cierres de más y aperturas sin cerrar, contraejemplos y tope `MAX_STEPS`.
    - Verificación de que el motor en frontend y backend produce resultados idénticos sobre un catálogo de pruebas compartido.
  - **Criterios de aceptación (DoD):** `npm run test` en `@grammalab/formal-engine` pasa al 100 % sin advertencias ni regresiones.

- [x] **Subfase 4.2 — Seguridad, Endurecimiento de API y Pruebas de Resiliencia IA**
  - **Responsable:** Angel Castillo (`20251900173`)
  - **Depende de:** `3.2`, `3.4`
  - **Alcance / Carpeta principal:** `apps/api/test/*`, revisión de `apps/api/src/**`.
  - **Entregables:**
    - Pruebas de integración (Jest/Supertest) cubriendo `health`, `auth`, `grammars`, `exercises/evaluate` y `assistant` (mockeando respuestas de Gemini/Groq para validar conmutación ante `429` y fallback determinista).
    - Auditoría de seguridad: CORS por entorno, validación DTO, rate limiting activo, protección de `isTemplate`, cero secretos expuestos y mensajes de error limpios.
  - **Criterios de aceptación (DoD):** Suite de pruebas de `apps/api` pasa al 100 % y lista de verificación de seguridad completada.

---

### FASE 5: Reconstrucción SaaS del Frontend (`apps/web`) y Ajustes Puntuales de Experiencia (Local)
*Meta: Reemplazar por completo el frontend previo (`1.3`, `2.4`, `3.1`, `3.3`, `3.4`) por un producto SaaS educativo original en español natural (cero jerga técnica/de infraestructura), construido con `/impeccable` en el mundo visual **Autómata de Papel con Manivela** (`kinetic-sculpture-automata-crank-paper-menagerie`, `seed:ad34c67acfbb7f9d`), con revisión visual local en cada subfase.*

- [x] **Subfase 5.0 — Ajustes Puntuales de Experiencia en `apps/api`**
  - **Responsable:** Eduardo Valenzuela (`20231001440`)
  - **Depende de:** `4.2`
  - **Alcance / Carpeta principal:** `apps/api/src/{auth,exercises}/*`, `contexto-general.md`.
  - **Entregables:**
    - Transferencia automática de `exercise_attempts` e `ai_interactions` de invitado (`sessionKey` vía body o header `x-session-key`) al `userId` en `POST /api/auth/register` y `POST /api/auth/login` (retornando `migratedAttempts`).
    - Ocultar `grammar.type` (`null`) en respuestas de ejercicios `CLASSIFICATION` (`GET /api/exercises`, `GET /api/exercises/:id`, `POST /api/exercises/generate`) para no filtrar la respuesta antes de evaluar.
    - Habilitar `OptionalJwtAuthGuard` en `GET /api/exercises` para incluir ejercicios sobre gramáticas privadas propias del usuario autenticado.
    - Pruebas de regresión en Jest/Supertest.
  - **Criterios de aceptación (DoD):** `npm run typecheck`, `npm run test` y `npm run build` pasan al 100 % en `formal-engine` y `api` sin romper contratos existentes.

- [x] **Subfase 5.1 — Limpieza de `apps/web`, Nuevo Scaffold, Sistema Visual (`DESIGN.md`) y Portada Interactiva `/` (`comp-first`)**
  - **Responsable:** Eduardo Valenzuela (`20231001440`)
  - **Depende de:** `5.0`
  - **Alcance / Carpeta principal:** `apps/web/*` (conservando `PRODUCT.md`, `.impeccable/` y `.env.example`), `apps/web/DESIGN.md`, `apps/web/.impeccable/design.json`.
  - **Entregables:**
    - Eliminar el `apps/web` anterior y crear scaffold limpio (React + Vite + Tailwind CSS v4 + TypeScript strict + React Router + `@grammalab/formal-engine`).
    - Ronda `comp-first` de 3 composiciones para `/` (`challenger-menagerie.png` como Opción 1 + 2 variaciones) con aprobación explícita de Eduardo antes de escribir código, más generación de láminas/texturas de papel/kraft (`comp-spec` + `plates`).
    - Shell de navegación limpio sin jerga técnica ni indicador de servidor, modal de autenticación (modo invitado fluido + migración de progreso al crear cuenta/iniciar sesión) y portada interactiva `/` con demostración viva $L_1$ (AFD) vs. $L_2$ (pila en fuelle PDA) accionable por manivela/pasos.
    - Revisión con `impeccable first-viewport` + `impeccable-finish-reviewer` y generación de `DESIGN.md` + `.impeccable/design.json`.
  - **Criterios de aceptación (DoD):** Portada verificada visualmente en escritorio y móvil con aprobación local, cero jerga técnica, `DESIGN.md` generado y `typecheck`/`build` verdes.

- [x] **Subfase 5.2 — Comparativa Didáctica ($L_1$ vs. $L_2$) y Biblioteca + Constructor de Gramáticas (`/comparativa`, `/constructor`)**
  - **Responsable:** Eduardo Valenzuela (`20231001440`)
  - **Depende de:** `5.1`
  - **Alcance / Carpeta principal:** `apps/web/src/features/{comparison,grammars}/*`.
  - **Entregables:**
    - Diseño `code-first` en modo *Operate* heredando `DESIGN.md` (hojas limpias de papel pulpa, alto contraste en proyector, estructura original sin copiar el frontend previo).
    - `/comparativa`: laboratorio lado a lado $L_1$ (AFD memoria finita) vs. $L_2$ (PDA pila LIFO) con ejecución sincronizada/individual, ejemplos rápidos y enlace directo al simulador.
    - `/constructor`: biblioteca limpia (6 plantillas oficiales + gramáticas propias con filtros Tipo 3 / Tipo 2 y búsqueda) + constructor dual $G = (V, \Sigma, P, S)$ (formulario guiado y editor textual rápido con `ε`), validación/clasificación instantánea, persistencia CRUD en PostgreSQL e importar/exportar JSON.
  - **Criterios de aceptación (DoD):** Capturas `impeccable shot` revisadas en local (escritorio + móvil) y flujo CRUD + validación verificado contra la API local.

- [x] **Subfase 5.3 — Simulador Paso a Paso Dual (AFD, PDA, CYK) y Diagnóstico Formal (`/simulador`)**
  - **Responsable:** Eduardo Valenzuela (`20231001440`)
  - **Depende de:** `5.2`
  - **Alcance / Carpeta principal:** `apps/web/src/features/{simulator,diagnostics}/*`.
  - **Entregables:**
    - Grafo interactivo **AFD** (`@xyflow/react`) estilizado dentro del sistema visual, visualizador **PDA** con cinta móvil + unidad de control + pila vertical plegable animada (`push`/`pop`), y vista **CYK** con árbol interactivo y tabla triangular colapsable.
    - Controles unificados de reproducción sincronizados con tabla de configuraciones instantáneas.
    - Panel de diagnóstico exacto (índice/carácter del fallo, estado o pila residual, contraejemplo y botón *"Probar cadena corregida"* en 1 clic).
  - **Criterios de aceptación (DoD):** Capturas `impeccable shot` verificadas en `aab`/`aba` ($L_1$), `(())`/`(()` ($L_2$) y árbol CYK sin congelar la UI.

- [x] **Subfase 5.4 — Ejercicios Interactivos, Progreso y Tutor Pedagógico (`/ejercicios`)**
  - **Responsable:** Eduardo Valenzuela (`20231001440`)
  - **Depende de:** `5.3`
  - **Alcance / Carpeta principal:** `apps/web/src/features/{exercises,assistant}/*`.
  - **Entregables:**
    - Flujo de práctica enfocado para las 3 modalidades (`Pertenencia`, `Clasificación`, `Corrección`), filtros por modalidad/dificultad, generador dinámico, resumen sobrio de precisión/racha e historial (sincronizado entre invitado y cuenta).
    - Panel del **Tutor Pedagógico**: pistas socráticas progresivas (Nivel 1–3), *"Explicar mi error"* con diagnóstico real y chat contextual acotado (máx. 6 turnos), 100 % en español natural sin exponer proveedores ni códigos internos.
    - Pruebas unitarias en Vitest cubriendo servicios y flujos críticos del nuevo frontend.
  - **Criterios de aceptación (DoD):** Flujo completo fallo → diagnóstico → pista → corrección verificado con capturas `impeccable shot` y pruebas Vitest pasando.

- [x] **Subfase 5.5 — Auditoría Integral UX, Accesibilidad y Consistencia Local**
  - **Responsable:** Eduardo Valenzuela (`20231001440`)
  - **Depende de:** `5.4`
  - **Alcance / Carpeta principal:** `apps/web/**`.
  - **Entregables:**
    - Pasada completa de `/impeccable critique`, `audit` y `polish` sobre las 5 rutas en escritorio y móvil (teclado, contraste de proyector, estados vacíos/carga/error, auditoría cero jerga técnica).
    - Verificación E2E local del caso canónico ($L_1$ vs. $L_2$, constructor, simulador, ejercicios, tutor y migración invitado → cuenta).
  - **Criterios de aceptación (DoD):** `npm run typecheck`, `npm run test` y `npm run build` verdes en los 3 workspaces y aprobación visual final antes de desplegar.

---

### FASE 6: Despliegue Gratuito en Producción y Documentación Final *(Pospuesta hasta cerrar Fase 5 en local)*
*Meta: Dejar GrammaLab desplegado en producción 100 % gratis y documentado una vez validado localmente el nuevo frontend.*

- [x] **Subfase 6.1 (ex 4.3) — Despliegue Gratuito de Base de Datos (Neon PostgreSQL 17) y Backend (Render Free)**
  - **Responsable:** Eduardo Valenzuela (`20231001440`)
  - **Depende de:** `5.5`
  - **Alcance / Carpeta principal:** Configuración de despliegue en Neon y Render + scripts de build producción en `package.json` / `apps/api`.
  - **Entregables:**
    - Crear proyecto gratuito en **Neon (PostgreSQL 17)**, aplicar migraciones (`prisma migrate deploy`) y ejecutar `seed.ts` oficial.
    - Desplegar `apps/api` en **Render (Web Service Free)** conectado a GitHub con variables seguras (`DATABASE_URL`, `JWT_SECRET`, `GEMINI_API_KEY`, `GROQ_API_KEY`, `CORS_ORIGIN`).
    - Verificar `GET /api/health`, evaluación de ejercicios y respuesta del asistente IA en la URL pública de producción.
  - **Criterios de aceptación (DoD):** API y PostgreSQL 17 activos en producción con costo 0 USD, migraciones y plantillas aplicadas y endpoints públicos respondiendo correctamente.

- [x] **Subfase 6.2 (ex 4.4) — Despliegue Gratuito del Frontend (Vercel / Cloudflare Pages) y `README.md`**
  - **Responsable:** Eduardo Valenzuela (`20231001440`)
  - **Depende de:** `6.1`
  - **Alcance / Carpeta principal:** Configuración SPA (`vercel.json` o `_redirects`), `README.md` raíz.
  - **Entregables:**
    - Desplegar `apps/web` en **Vercel (Hobby)** o **Cloudflare Pages (Free)** apuntando a la URL de Render (`VITE_API_URL`), verificando CORS y recarga directa de rutas SPA.
    - Verificación end-to-end en producción del caso canónico ($L_1$ vs. $L_2$ + ejercicio + diagnóstico + Tutor IA) y manejo amable de arranque en frío.
    - Redactar `README.md` con guía clara de ejecución local (tanto con **Docker PostgreSQL 17** como con **PostgreSQL 17 instalado localmente**), variables de entorno y enlaces de producción.
  - **Criterios de aceptación (DoD):** Sistema completo accesible en URL pública gratuita, probado de punta a punta y documentado para cualquier evaluador o integrante.

---

## 4. Registro de Avances / Handoffs

> **Obligatorio para agentes e integrantes:** Agrega una fila al finalizar cada subfase (o al pausar con cambios relevantes en contratos/esquema) para coordinar al resto del equipo.

| Fecha | Integrante | Subfase | Estado | Resumen de Cambios / Notas para Siguientes Subfases |
| :--- | :--- | :--- | :---: | :--- |
| 2026-11-24 | Eduardo Valenzuela / Setup | `0.0` | `[x]` | Se crearon los archivos base de contexto y orquestación para agentes (`AGENTS.md`, `contexto-general.md`, `plan.md`, `workflow.md`, `rules.md`, `.gitignore`) y se inicializó el repositorio Git/GitHub en `main`. Listo para iniciar Fase 1 en paralelo (`1.1`, `1.2`, `1.3`). |
| 2026-11-24 | Eduardo Valenzuela | `1.1` | `[x]` | Monorepo `npm workspaces` (`packages/*`, `apps/*`) con scripts raíz, `docker-compose.yml` exclusivo de `postgres:17-alpine`, `apps/api` (NestJS 11 + TypeScript strict + `ValidationPipe` global + CORS por `CORS_ORIGIN` + `PrismaExceptionFilter`), `schema.prisma` completo con migración inicial `20261125033829_init` aplicada y `GET /api/health` verificado (`200 OK`, `db: "connected"`). **Notas de handoff:** `PrismaModule` es global (`PrismaService`), `package.json` de `@grammalab/api` ya configura `prisma.seed` apuntando a `prisma/seed.ts` para Subfase `1.4` (Angel), y los scripts raíz usan `--workspaces --if-present` para integrar automáticamente `packages/formal-engine` (`1.2`) y `apps/web` (`1.3`) al hacer merge. |
| 2026-11-26 | Jenifer Padilla | `1.3` | `[x]` | Se inicializó `apps/web` con React, Vite, TypeScript, Tailwind CSS y React Router DOM. Se implementó el cliente HTTP tipado en `src/api/client.ts`, con soporte para JWT y detección de tiempos de espera. Se creó `SessionContext` para gestionar sesiones de invitados mediante `localStorage` y usuarios autenticados. Se desarrolló el layout responsive con navegación entre Inicio, Comparativa (pantalla provisional), Constructor, Simulador y Ejercicios, además del componente de estado de conexión de `/api/health`. **Verificación:** frontend ejecutado en `localhost:5173`, navegación comprobada y compilación de producción exitosa. **Notas de handoff:** queda pendiente confirmar con la integración backend el mecanismo de envío de `sessionKey` en las solicitudes HTTP. No se implementaron encabezados no definidos en el contrato ni funcionalidades de persistencia de ejercicios, correspondientes a subfases posteriores. |
| 2026-11-29 | Jenifer Padilla | `2.4` | `[/]` | Se implementó el módulo frontend de autenticación (`apps/web/src/features/auth/{authService.ts,AuthModal.tsx,AuthStatusControl.tsx}`), biblioteca de gramáticas con filtros Tipo 3 / Tipo 2 y origen (`GrammarLibrary.tsx`), y constructor dual $G=(V,\Sigma,P,S)$ con formulario guiado, editor textual rápido (`ε`/`lambda`/`''`), validación formal en tiempo real, insignia de Jerarquía de Chomsky y exportar/importar JSON (`apps/web/src/features/grammars/*`), conectados en `App.tsx`. **Verificación:** `npm --workspace=@grammalab/web run typecheck` y `build` exitosos, y verificación del validador/parser stub sobre $L_1$, $L_2$, lineal izquierda/mezclada y casos borde. **Notas de handoff (Opción A):** queda en `[/]` únicamente pendiente de reemplazar los stubs marcados con `// TODO(integracion)` cuando se fusionen en `desarrollo` las subfases `1.2` (`@grammalab/formal-engine`), `1.4` (`/api/auth/*` y seeds) y `2.2` (`/api/grammars/*`) para validar persistencia real en PostgreSQL 17. |
| 2026-11-30 | Angela Baires | `1.2` | `[x]` | Creado `packages/formal-engine` (TS puro, CommonJS, Vitest; 54 tests). Exporta tipos `Grammar`, `Production`, `GrammarType`, `RegularLinearity`, `GrammarValidationResult`, `NonRegularProductionDetail` y funciones `isEpsilonToken`, `tokenizeRightHandSide`, `parseProductionsFromText`, `inferDefinitionFromText`, `formatProduction`, `validateAndClassifyGrammar`, con los mismos nombres y firmas que `formalEngineStub.ts` de la 2.4 para que Jenifer solo cambie el import. ε se representa como `right: []`. Ejecutar `npm install` tras hacer pull para enlazar el workspace y `npm run build --workspace=@grammalab/formal-engine` antes de usarlo en `api`/`web`. |
| 2026-11-30 | Angela Baires | `2.1` | `[x]` | Motor dual en `packages/formal-engine` (104 tests). **AFD:** `grammarToNFA` (lineal derecha e izquierda) → `nfaToDFA` (subconjuntos, estados `q0…` con `subsets`) → `simulateDFA`; L1 da el AFD de 3 estados q0/q1/q2. `automatonToGraph` entrega `{ nodes, edges }` para React Flow. **PDA:** `simulatePDA(pda, input)` (búsqueda en anchura con `MAX_STEPS`/`MAX_CONFIGURATIONS`), `grammarToPDA`/`simulateGrammarPDA` para cualquier GLC y `L2_PARENTHESES_PDA` listo para el seed de L2 (`pdaConfig`). **CYK:** `toCNF` + `cykParse` con tabla y árbol. Contrato común `SimulationResult` con `steps[]` (estado, posición, símbolo, pila, operación) y `failure { reason, position, symbol, state, stack, message }` → base para el diagnóstico de la 2.3 (Angel), `/simulate` de la 2.2 (Eduardo) y el visualizador de la 3.1 (Jenifer). Detalle en `contexto-general.md` §3.3. |
| 2026-12-02 | Angel Castillo | `1.4` | `[x]` | Auth en `apps/api/src/auth` (`register`, `login`, `me`; `JwtAuthGuard` y `OptionalJwtAuthGuard` exportados y `AuthModule` global, así que basta `@UseGuards(...)`). Respuesta: `{ user, accessToken }`; el JWT lleva `sub` (id) y `email`. Seeds idempotentes (upsert por id fijo) en `prisma/seed.ts` (6 plantillas: L1, L2 con `pdaConfig`, a^n b^n, identificadores, palíndromos, aritméticas) y `prisma/seed-exercises.ts` (9 ejercicios, 3 modos × 3 dificultades). Contrato de ejercicios: MEMBERSHIP `payload {input}` o `{candidates}` → `expected {accepted}` o `{validStrings}`; CLASSIFICATION `payload {options, justifications?}` → `expected {chomskyType, justificationId?}`; CORRECTION `payload {input}` → `expected {exampleCorrection}` (el evaluador debe validar con el motor, no solo comparar). Nota: `()()` no pertenece a L2. Agregar `JWT_SECRET` y `JWT_EXPIRES_IN` al `.env`. |
| 2026-12-03 | Eduardo Valenzuela | `2.2` | `[x]` | API REST en `apps/api/src/grammars`: CRUD completo (`GET/POST/PATCH/DELETE /api/grammars`) con `JwtAuthGuard`/`OptionalJwtAuthGuard`, verificación de dueño e inmutabilidad de `isTemplate = true` (403); clasificación autoritativa siempre calculada por `@grammalab/formal-engine`; `POST /api/grammars/validate` (acepta `grammar`/`definitionJson` o `text`) y `POST /api/grammars/simulate` (acepta `grammar` o `grammarId`, soporta `DFA` con grafo React Flow, `PDA` usando `pdaConfig` o `grammarToPDA`, y `CYK` con tabla y árbol). Agregado `@grammalab/formal-engine` a `apps/api/package.json` y soporte Jest para ESM en `@nestjs/jwt`. 6 pruebas HTTP/servicio nuevas pasando (9/9 en `api`, 104/104 en `formal-engine`). |
| 2026-12-03 | Eduardo Valenzuela (cierre 2.4) | `2.4` | `[x]` | Integración real de Subfase 2.4: eliminado `formalEngineStub.ts` y tipos duplicados en `apps/web/src/features/grammars/types.ts`, conectados imports reales de `@grammalab/formal-engine` (`apps/web/package.json` + `optimizeDeps.include` en `vite.config.ts`). Retirados todos los respaldos locales `// TODO(integracion)` de `authService.ts` y `grammarService.ts`, dejando conectados `/api/auth/*` (validación alineada a 8 caracteres y revalidación `/auth/me` en `SessionContext`) y `/api/grammars/*` con reintento ante error y modo invitado íntegro. **Verificación:** `npm run build`, `npm run typecheck` y `npm run test` (104/104 `formal-engine`, 9/9 `api`) pasando en los 3 workspaces. |
| 2026-12-03 | Eduardo Valenzuela (asumiendo 2.3) | `2.3` | `[x]` | Motor formal (`packages/formal-engine/src/{diagnostics,generator,common/membership.ts}`): implementados `diagnoseString`, `diagnoseSimulation`, `findMinimalCorrection`, `generateCounterexample`, `generateValidStrings`, `generateNearMissStrings`, `generateStringSet` y `generateExercise`, verificados para AFD (`L1` `aba` → `NON_ACCEPTING_STATE`, `NO_TRANSITION`, `INVALID_SYMBOL`), PDA (`L2` `(()` → `STACK_NOT_EMPTY` + `(())`, `())` → `STACK_UNDERFLOW` + `()`, `()()` → `NO_TRANSITION`), CYK (`a^n b^n` `aabbb` → `aabb`) y GLC con recursión izquierda. API NestJS (`apps/api/src/exercises/*`): `GET /api/exercises` (filtros `mode`, `difficulty`, `grammarType`, `grammarId`, oculta `expectedJson`), `GET /api/exercises/:id`, `POST /api/exercises/generate`, `POST /api/exercises/:id/evaluate` (evaluación 100 % determinista compatible con `seed-exercises.ts` + persistencia en `exercise_attempts` para JWT e invitados vía `sessionKey` en body o header `x-session-key`) y `GET /api/exercises/progress` (precisión, rachas, desglose e historial); además `POST /api/grammars/simulate` ahora incluye `diagnostic` y se documentó el contrato en `contexto-general.md` §3.4. **Verificación:** `build`, `typecheck` y `test` pasando (120/120 en `formal-engine`, 15/15 en `api`). |
| 2026-12-03 | Eduardo Valenzuela (asumiendo 3.1) | `3.1` | `[x]` | Visualizador del motor dual en `apps/web/src/features/simulator/*` conectado en `/simulador` (`App.tsx`) con enlaces directos desde Biblioteca (`GrammarLibrary.tsx`) y Constructor (`GrammarConstructor.tsx`/`GrammarWorkspace.tsx`) vía `location.state` (`SimulatorLocationState`) y query params (`?grammarId=&input=&engine=`). Instalado `@xyflow/react` v13 en `apps/web`: **AFD (`DfaFlowView.tsx`)** usa `automatonToGraph` con nodos circulares (inicial con flecha, aceptación doble aro, estado y transición activa resaltados, auto-bucles y aristas bidireccionales separadas) + cinta sincronizada; **PDA (`PdaVisualizer.tsx`)** con soporte nativo a `pdaConfig` canónico ($L_2$) o `grammarToPDA`, cinta con cabezal móvil, unidad de control, lista colapsable de transiciones y pila vertical animada (`push`/`pop`/`replace`/`noop`); **CYK (`CykVisualizer.tsx`)** con árbol de derivación interactivo (inspección y colapsado de subárboles) y tabla triangular sincronizada colapsable; **Controles (`PlaybackControls.tsx`)** y **Tabla de trazas (`TraceTable.tsx`)** con salto por clic. **Verificación:** `npm run typecheck`, `npm run build` y `npm run test` pasando en los 3 workspaces (120/120 `formal-engine`, 15/15 `api`, 4/4 `web` verificando `aab`/`aba` en $L_1$ y `(())`/`(()` en $L_2$). **Notas de handoff para 3.3:** `/simulador` ya acepta `{ grammarId, grammar, input, engine }` por `location.state` o query params para el botón "Probar cadena corregida". |
| 2026-12-03 | Eduardo Valenzuela (asumiendo 3.2) | `3.2` | `[x]` | Módulo backend de Asistente Pedagógico IA en `apps/api/src/assistant/*` (`ai-providers.service.ts`, `assistant.prompts.ts`, `assistant.service.ts`, `assistant.controller.ts`, `assistant.module.ts`, `dto/assistant.dto.ts`) registrado en `app.module.ts` con `ThrottlerModule` (`@nestjs/throttler` + `@google/genai`). Cadena de resiliencia 100 % gratuita implementada: **Gemini (`@google/genai`)** con timeout controlado (`AI_PROVIDER_TIMEOUT_MS` en `.env.example`) → conmutación automática ante `429`/5xx/timeout a **Groq Cloud API (`fetch` nativo OpenAI-compatible)** → degradación limpia a **`FALLBACK_DETERMINISTIC`** basado en `@grammalab/formal-engine` sin responder HTTP 500. Expuestos `POST /api/assistant/hint` (Niveles 1 y 2 socráticos sin revelar respuesta directa; Nivel 3 paso a paso), `POST /api/assistant/explain` y `POST /api/assistant/chat` (historial acotado a los últimos 6 mensajes), todos con DTOs `class-validator`, `OptionalJwtAuthGuard`, `ThrottlerGuard` (15 req/min) y registro sin PII en `ai_interactions`. Contrato de respuesta documentado en `contexto-general.md` §3.5. **Verificación:** `npm run typecheck`, `npm run build` y `npm run test` pasando en los 3 workspaces (120/120 `formal-engine`, 21/21 `api` incl. 6 pruebas Supertest de `assistant.spec.ts`, 4/4 `web`). **Notas de handoff para 3.4:** todos los endpoints del asistente devuelven `{ interactionId, interactionType, message, provider, model, fallbackUsed, latencyMs, formalContext? }` con soporte JWT o `sessionKey` (body o header `x-session-key`). |
| 2026-12-03 | Eduardo Valenzuela (asumiendo 3.3) | `3.3` | `[x]` | Panel de diagnóstico formal (`apps/web/src/features/diagnostics/{diagnosticHelpers.ts,DiagnosticPanel.tsx}`) integrado en `SimulatorWorkspace.tsx`: ejecuta `diagnoseSimulation`/`diagnoseString` de `@grammalab/formal-engine`, resalta índice y carácter exacto del fallo (o fin de entrada `⊣`), muestra estado de fallo/transición faltante o pila residual del PDA, testigo/contraejemplo contrastante y botón **"Probar cadena corregida"** en 1 clic (carga directa en `/simulador` con `{ grammarId, grammar, input, engine }`). Vista didáctica comparativa (`ComparisonWorkspace.tsx` conectada en `/comparativa` de `App.tsx`) ejecutando interactivamente $L_1$ (AFD de 3 estados) vs. $L_2 = \{(^n )^n \mid n \ge 0\}$ (PDA con pila LIFO) con controles individuales y sincronizados, indicador en vivo de memoria finita $O(1)$ vs. profundidad de pila $O(n)$, diagnóstico integrado y accesos directos a `/simulador`. Añadido soporte `compact` reutilizable en `DfaFlowView.tsx` y `PdaVisualizer.tsx`. **Verificación:** `npm run typecheck`, `npm run build` y `npm run test` pasando en los 3 workspaces (120/120 `formal-engine`, 21/21 `api`, 10/10 `web` incl. 6 pruebas nuevas en `diagnostics.test.ts` para `aba`, `axb`, `(()`, `())` y comparativa). **Notas de handoff para 3.4:** `DiagnosticPanel` acepta props `compact`, `showOpenInSimulator` y `grammar/grammarId` listo para reutilizarse directamente en retroalimentación de ejercicios. |
| 2026-12-03 | Eduardo Valenzuela | `3.4` | `[x]` | Módulo de ejercicios interactivos (`apps/web/src/features/exercises/{exerciseService.ts,ProgressSummaryBar.tsx,ExerciseRunner.tsx,ExercisesWorkspace.tsx}`) y panel del Tutor Pedagógico IA (`apps/web/src/features/assistant/{assistantService.ts,TutorAssistantPanel.tsx}`) conectados en `/ejercicios` de `App.tsx`. Envío consistente de `sessionKey` para modo invitado en `api/client.ts` (`x-session-key` automático + `getOrCreateSessionKey` reutilizado por `SessionContext.tsx`) y en body/query de los servicios. Soporta las 3 modalidades (`MEMBERSHIP` individual y selección múltiple, `CLASSIFICATION` sin revelar tipo antes de evaluar y con justificación estructural, `CORRECTION` determinista), filtros por modalidad/dificultad, generador dinámico (`POST /api/exercises/generate`), retroalimentación determinista integrando `DiagnosticPanel` + acceso directo a `/simulador`, y tablero de progreso/racha (`GET /api/exercises/progress`) con respaldo local en `localStorage` para invitados. Tutor IA conectado exclusivamente a `/api/assistant/{hint,explain,chat}` (cero llamadas directas a Gemini/Groq), con Pistas Nivel 1/2/3, "Explicar mi error" con diagnóstico real, chat contextual acotado a máx. 6 mensajes, badge discreto en modo respaldo (`GROQ` / `FALLBACK_DETERMINISTIC`) y manejo amigable de HTTP `429` y *cold start*. **Verificación:** `npm run typecheck`, `npm run build` y `npm run test` pasando en los 3 workspaces (120/120 `formal-engine`, 21/21 `api`, 18/18 `web` incl. 8 pruebas nuevas en `exerciseService.test.ts` y `assistantService.test.ts`). **Notas de handoff para Fase 4:** toda la Fase 3 queda completa e integrada en `desarrollo` y `main`; listo para QA integral del motor (`4.1`), endurecimiento/seguridad API (`4.2`, incl. aplicar `ThrottlerGuard` en `/api/auth/*` y suite `auth.spec.ts`) y despliegue gratuito (`4.3` Neon/Render + `4.4` Vercel/README). |
| 2026-12-03 | Eduardo Valenzuela (asumiendo 4.1) | `4.1` | `[x]` | Batería integral de QA en `packages/formal-engine/tests/{edge-cases.test.ts,consistency.test.ts}` (20 pruebas nuevas): equivalencia exhaustiva regular lineal derecha vs. izquierda y rechazo de mezclas, $\varepsilon$-producciones y ciclos $\varepsilon$, símbolos inalcanzables/improductivos y lenguaje vacío, recursión izquierda y ambigüedad en GLC/CYK (expresiones, paréntesis, palíndromos, $a^n b^n$), cadena vacía (`""`, `ε`, `λ`, `lambda`, `''`, `[]`), PDA con `STACK_UNDERFLOW`/`STACK_NOT_EMPTY`/`NO_TRANSITION`, contraejemplos, correcciones mínimas, tope `MAX_STEPS` ante bucles $\varepsilon$ y verificación de consistencia cliente–servidor sobre catálogo compartido de las 6 plantillas oficiales de `seed.ts` + aislamiento sin dependencias externas. **Correcciones puntuales en motor:** inclusión de no terminales solo-RHS en `cnf.ts`, clasificación sin falso aviso de mezcla en `validator.ts`, recorte de espacios externos cuando `' ' ∉ Σ` en `common/input.ts` y migración de `vitest.config.ts` a `vitest.config.mjs` (0 warnings). **Verificación:** `npm run build`, `npm run typecheck` y `npm run test` pasando en los 3 workspaces (140/140 `formal-engine`, 21/21 `api`, 18/18 `web`). |
| 2026-12-03 | Eduardo Valenzuela (asumiendo 4.2) | `4.2` | `[x]` | Endurecimiento de seguridad en `apps/api/src/**`: `@UseGuards(ThrottlerGuard)` (`@Throttle` 10 req/min) en `POST /api/auth/{register,login}`; DTO `LoginDto` acotado, proyección explícita sin `passwordHash` en `auth.service.ts` y validación `JWT_SECRET` obligatorio en producción en `auth.module.ts`; normalización y bloqueo estricto de comodines CORS en `cors.util.ts` + `app.disable('x-powered-by')` en `main.ts`; sanitización de `PrismaClientKnownRequestError` (`P2002`, `P2025`, `P2003`, `P2023`, fallback `500`) y `PrismaClientValidationError` en `prisma-exception.filter.ts`; y protección de privacidad (`403`) sobre ejercicios/gramáticas privadas ajenas en `exercises.{controller,service}.ts` y `assistant.service.ts`. **Pruebas:** nuevas suites `auth.spec.ts` y `common/security.spec.ts`, más ampliación de `grammars.spec.ts`, `exercises.spec.ts` y `assistant.spec.ts` (conmutación `503`/`429`/timeout Gemini → Groq → `FALLBACK_DETERMINISTIC` y cero exposición de secretos). **Verificación:** auditoría de secretos limpia (cero `.env` trackeados y cero llamadas/claves IA en `apps/web` ni `formal-engine`), `npm run build`, `npm run typecheck` y `npm run test` pasando en los 3 workspaces (140/140 `formal-engine`, 32/32 `api`, 18/18 `web`). **Handoff para 4.3/4.4:** listo para despliegue gratuito en Neon + Render (`4.3`) y Vercel + pulido UX/`README.md` (`4.4`). |
| 2026-12-04 | Eduardo Valenzuela | `5.0` | `[x]` | Reorganización de `plan.md` (nueva **Fase 5** para reconstrucción SaaS desde cero de `apps/web` bajo `/impeccable` en el mundo visual **Autómata de Papel con Manivela** y **Fase 6** para despliegue final) + 3 ajustes puntuales en `apps/api`: migración automática de `exercise_attempts` e `ai_interactions` de invitado (`sessionKey` vía body o header `x-session-key`) al registrarse o iniciar sesión (`migratedAttempts`), ocultamiento de `grammar.type` (`null`) en ejercicios `CLASSIFICATION` (`GET /api/exercises`, `GET /api/exercises/:id`, `POST /api/exercises/generate`) y `OptionalJwtAuthGuard` en `GET /api/exercises` para listar ejercicios sobre gramáticas privadas propias. **Verificación:** `formal-engine` 140/140, `api` 34/34 (2 pruebas nuevas de regresión), `typecheck` y `nest build` verdes. **Handoff para 5.1:** listo para eliminar `apps/web` previo, crear scaffold limpio y ejecutar ronda `comp-first` de portada (`/`). |
| 2026-12-04 | Eduardo Valenzuela | `5.1` | `[x]` | Reconstrucción desde cero de `apps/web` en el mundo visual **Autómata de Papel con Manivela** (`kinetic-sculpture-automata-crank-paper-menagerie`, `seed:ad34c67acfbb7f9d`): eliminado todo el frontend previo, scaffold limpio (React + Vite + Tailwind v4 + TS strict + fuentes autohospedadas `Staatliches`/`Archivo`/`JetBrains Mono` + texturas `kraft-board.png` y `pulp-paper.png` con trazabilidad), `PRODUCT.md`, `DESIGN.md` y `.impeccable/design.json`. Implementados cliente HTTP + `SessionContext` con migración de progreso de invitado, `AppShell` con pestañas troqueladas sin jerga técnica ni pill de servidor, `AuthDialog`, y portada interactiva `/` con mecanismo vivo $L_1$ (AFD) + $L_2$ (pila acordeón 3D) accionado por manivela arrastrable, contraste editorial asimétrico, índice de las 6 plantillas oficiales y diagnóstico vivo de `(()`. **Verificación:** `impeccable first-viewport` (`1440px`/`390px`), `impeccable detect` (`0` hallazgos), `finish-reviewer` (`disposition: ship`, 7/7 resueltos), `typecheck` (3 workspaces), `web` Vitest (`2/2`) y `build` verdes + aprobación visual local de Eduardo. **Handoff para 5.2:** heredar `DESIGN.md` en modo *Operate* (hojas pulpa limpias, muescas troqueladas, sin tarjetas anidadas) para `/comparativa` y `/constructor`. |
| 2026-12-04 | Eduardo Valenzuela | `5.2` | `[x]` | Implementadas las vistas en modo *Operate* sobre `DESIGN.md`: **`/comparativa`** (`ComparisonPage.tsx`) contrastando $L_1$ (AFD, memoria finita $O(1)$) frente a $L_2$ (PDA con pila acordeón 3D, $O(n)$) con modo sincronizado (manivela arrastrable + velocidades `0.7×/1×/1.8×`) e independiente, 5 escenarios rápidos, diagnóstico exacto con corrección en 1 clic y tabla comparativa interactiva sobre papel pulpa; y **`/constructor`** (`ConstructorPage.tsx`, `GrammarLibraryPanel.tsx`, `grammarService.ts`) con biblioteca filtrable (plantillas + propias), editor dual sincronizado (texto rápido con botones `->`/`|`/`ε` + formulario guiado $G=(V,\Sigma,P,S)$), clasificación instantánea de Chomsky, copia editable de plantillas, CRUD persistido en PostgreSQL (conectado a `useAuthModal` en `AppShell.tsx`), importar/exportar JSON y salto directo a `/simulador`. **Verificación:** `impeccable shot` (`1440px`/`390px` en ambas rutas), `impeccable detect` (`0` hallazgos), `typecheck` (3 workspaces), `web` Vitest (`5/5`) y `build` verdes + aprobación visual local de Eduardo. **Handoff para 5.3:** `/comparativa` y `/constructor` envían `{ grammarId, grammar, title, input, engine }` por query params y `location.state` hacia `/simulador`. |
| 2026-12-04 | Eduardo Valenzuela | `5.3` | `[x]` | Implementado el simulador paso a paso dual en `/simulador` (`SimulatorPage.tsx`, `simulatorEngine.ts`, `DfaGraphCanvas.tsx`, `dfaLayout.ts`, `PdaStageView.tsx`, `CykStageView.tsx`) y el panel reutilizable de diagnóstico formal (`apps/web/src/features/diagnostics/DiagnosticSheet.tsx`) siguiendo `DESIGN.md`: grafo AFD con `@xyflow/react` y layout BFS sin cruces, visualizador PDA con cinta móvil y pila acordeón 3D animada, vista CYK con árbol de derivación interactivo y tabla triangular colapsable, manivela arrastrable sincronizada con tabla de configuraciones instantáneas, y diagnóstico exacto con corrección mínima en 1 clic. Incluye mejoras deterministas en `packages/formal-engine` (`generator/strings.ts`, `pda/construction.ts`, `pda/simulate.ts`) para gramáticas GLC con recursión izquierda profunda y ajustes de enlace en `ConstructorPage.tsx`/`grammarService.ts`. **Verificación:** `formal-engine` `140/140`, `api` `34/34`, `web` `10/10`, `typecheck` (3 workspaces), `vite build`, `impeccable detect` (`0` hallazgos) y QA visual local aprobado. **Handoff para 5.4:** `DiagnosticSheet.tsx` y el enlace profundo `/simulador` (`location.state` y query params) listos para reutilizarse en `/ejercicios`. |
| 2026-12-04 | Eduardo Valenzuela | `5.4` | `[x]` | Implementado el módulo de ejercicios interactivos (`/ejercicios`: `ExercisesPage.tsx`, `exerciseService.ts`) y Tutor Pedagógico IA (`TutorDrawerPanel.tsx`, `assistantService.ts`) en modo *Operate* sobre `DESIGN.md`: 3 modalidades (`MEMBERSHIP` simple/múltiple, `CLASSIFICATION` con `grammar.type === null` sin revelar tipo antes de evaluar, `CORRECTION` reutilizando `DiagnosticSheet`), filtros por modalidad/dificultad, generador dinámico en línea, barra tabular de progreso/rachas e historial sincronizados (invitado/cuenta) con respaldo offline determinista; panel/gaveta del Tutor acotado al viewport (`100dvh` en móvil) con 3 pestañas (`Pistas` L1–L3, `Explicación` del ejercicio/error y `Chat` máx. 6 mensajes con compositor fijo), normalizador LaTeX → Unicode y renderizador Markdown limpio; y en `apps/api/src/assistant` cascada automática de modelos gratuitos Gemini vía `GEMINI_MODELS` (`gemini-3.5-flash-lite` → `gemini-3.1-flash-lite` → `gemini-3.5-flash` → `gemma-4-26b-a4b-it` → Groq → fallback determinista) con limpieza de jerga en prompts. **Verificación:** `formal-engine` `140/140`, `api` `35/35`, `web` `21/21`, `typecheck` (3 workspaces), `vite build`, `impeccable detect` (`0` hallazgos) y QA en vivo sobre `localhost:5173` en escritorio y móvil aprobados. **Handoff para 5.5:** las 5 rutas de `apps/web` completas listas para auditoría integral UX/a11y/consistencia local. |
| 2026-12-06 | Eduardo Valenzuela | `5.5` | `[x]` | Auditoría integral UX, accesibilidad y consistencia local sobre las 5 rutas (`/`, `/comparativa`, `/constructor`, `/simulador`, `/ejercicios`) en escritorio (`1440×900`) y móvil (`390×844`): unificados tokens de color/tipografía/`1px` en `DESIGN.md`, eliminados contenedores anidados y recortes móviles en `PaperPlateTab`/`PaperAutomatonStage`, reemplazado índice `#1..#9` de `/ejercicios` por selector compacto `Ejercicio X de N`, añadida guardia de cambios sin guardar (`isDirty`) en `/constructor`, soporte `"" → ε` en `/` con indicador de modelo activo, trampa/retorno de foco y atributos `id`/`name` en todos los campos, navegación por teclado en tablas de traza, refuerzo anti-jerga en `assistantService.ts` y *code-splitting* por ruta con `React.lazy`/`Suspense` (0 chunks > 500 kB). **Verificación:** `impeccable detect --json apps/web/src` (`[]`, 0 hallazgos), 10 capturas `impeccable shot` aprobadas, `formal-engine` `140/140`, `api` `35/35`, `web` `21/21`, `typecheck` y `build` verdes. **Handoff para Fase 6:** listo para configuración de despliegue gratuito (Neon + Render + Vercel/Cloudflare Pages). |
| 2026-12-06 | Eduardo Valenzuela | `6.1`–`6.2` | `[x]` | Despliegue completo en producción 0 USD verificado y operativo: **Base de datos** en Neon PostgreSQL 17 con migración `20261125033829_init` aplicada y seed oficial idempotente ejecutado (`6` plantillas y `9` ejercicios oficiales en la base); **Backend API** en Render Free (`https://grammalab-api.onrender.com/api`) verificado en vivo (`GET /api/health` `200 OK`, `db: "connected"`, `CORS` habilitado para `https://grammalab.pages.dev`, `GET /api/grammars` 6 plantillas, `GET /api/exercises` 9 ejercicios con `grammar.type === null` en `CLASSIFICATION`, `POST /api/grammars/simulate` en $L_1$/$L_2$, `POST /api/exercises/:id/evaluate` y `POST /api/assistant/hint` respondiendo con Gemini `gemini-3.5-flash-lite`); **Frontend SPA** en Cloudflare Pages Free (`https://grammalab.pages.dev`) conectado a `main`, despliegue `57d82b07` exitoso con `VITE_API_URL=https://grammalab-api.onrender.com/api` confirmado en el bundle publicado y recarga directa `200 OK` en `/`, `/comparativa`, `/constructor`, `/simulador` y `/ejercicios`. `README.md` conserva únicamente la guía de ejecución local por decisión del líder del proyecto (sin revelar pasos de despliegue en producción). *(Nota: la prueba interactiva automatizada de navegador quedó bloqueada por falta de permiso de remote debugging en Chrome; validado vía contratos HTTP/SPA y bundle en vivo.)* |
