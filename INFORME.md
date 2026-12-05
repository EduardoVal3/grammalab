# Informe Técnico — GrammaLab

> **Rama analizada:** `desarrollo` (commit `bdeca50`)  
> **Proyecto:** GrammaLab — Laboratorio Interactivo de Gramáticas Formales y Autómatas  
> **Contexto académico:** Universidad Nacional Autónoma de Honduras (UNAH — Campus Comayagua), ISC 312 — Teoría de la Computación  
> **Equipo:** Eduardo Valenzuela (`20231001440`), Angela Baires (`20241900129`), Angel Castillo (`20251900173`), Jenifer Padilla (`20241900042`)

---

## 1. Descripción General del Proyecto

**GrammaLab** es una aplicación web full-stack educativa diseñada para el aprendizaje interactivo y verificable de la **Teoría de la Computación, Lenguajes Formales y Autómatas**, enfocada en los niveles **Tipo 3 (Lenguajes Regulares)** y **Tipo 2 (Lenguajes Libres de Contexto)** de la Jerarquía de Chomsky.

El sistema combina un laboratorio visual de construcción y simulación paso a paso de gramáticas y autómatas, un banco de ejercicios autoevaluables con diagnóstico formal exacto y un **Tutor Pedagógico con Inteligencia Artificial (IA)**.

### Principio Rector: Arquitectura Híbrida Estricta (Motor Determinista + Tutor IA)

Para evitar alucinaciones matemáticas propias de los modelos de lenguaje (LLMs), el sistema separa estrictamente la **verdad formal** de la **asistencia pedagógica**:

1. **Verdad matemática 100 % determinista (`@grammalab/formal-engine`):** toda validación de gramáticas $G = (V, \Sigma, P, S)$, clasificación de Chomsky, conversión a autómatas (AFN-$\varepsilon \to$ AFD, GLC $\to$ PDA, GLC $\to$ FNC/CYK), simulación paso a paso, diagnóstico de rechazos, sugerencia de corrección mínima, generación de cadenas/ejercicios y calificación de respuestas se ejecuta exclusivamente en un paquete TypeScript puro compartido entre cliente y servidor.
2. **Asistencia pedagógica con IA (`apps/api/src/assistant`):** el LLM nunca decide si $w \in L(G)$ ni califica un ejercicio. Recibe el contexto formal y el diagnóstico ya verificados por el motor determinista para redactar pistas socráticas progresivas (Niveles 1–3), traducir errores formales al español y responder dudas contextuales.

### Caso de Uso Canónico de Referencia

El proyecto integra de extremo a extremo el contraste entre dos lenguajes canónicos sembrados como plantillas oficiales:

- **$L_1 = \{ w \in \{a, b\}^* \mid w \text{ termina en } ab \}$ (Tipo 3 — Regular):** reconocido por un **AFD** de 3 estados ($q_0, q_1, q_2$) con memoria finita $O(1)$. Ejemplo: `aab` es aceptada en $q_2$; `aba` es rechazada en $q_1$ (estado no aceptador) con sugerencia de corrección mínima (`ab`).
- **$L_2 = \{ (^n )^n \mid n \ge 0 \}$, $S \to (S) \mid \varepsilon$ (Tipo 2 — Libre de Contexto):** reconocido por un **Autómata con Pila (PDA)** con memoria en pila LIFO $O(n)$ (y también analizable por **CYK**). Ejemplo: `(())` vacía la pila y es aceptada; `(()` es rechazada al terminar la cinta con un `(` residual en la pila y sugerencia `(())`.

---

## 2. Funcionalidades Principales

### 2.1 Acceso sin Fricción: Modo Invitado y Cuentas de Estudiante
- **Modo invitado inmediato:** el estudiante puede usar la comparativa, constructor, simulador, ejercicios y tutor sin registrarse. El navegador mantiene un identificador persistente (`x-session-key`) que permite registrar intentos y progreso en el servidor (con respaldo local en `localStorage`).
- **Cuentas con JWT (`POST /api/auth/register`, `POST /api/auth/login`, `GET /api/auth/me`):** contraseñas cifradas con `bcrypt`, validación de credenciales y persistencia en PostgreSQL 17.
- **Migración automática de progreso:** al registrarse o iniciar sesión enviando `sessionKey` (en el body o en la cabecera `x-session-key`), el backend transfiere automáticamente los `exercise_attempts` e `ai_interactions` acumulados como invitado al nuevo usuario autenticado (`migratedAttempts`).

### 2.2 Portada Interactiva (`/`) y Comparativa Didáctica (`/comparativa`)
- **Portada interactiva:** integra el escenario mecánico **Autómata de Papel con Manivela** con demostración viva simultánea de $L_1$ (discos de estado AFD) y $L_2$ (pila acordeón 3D), índice de las 6 plantillas oficiales y demostración en vivo de diagnóstico socrático sobre `(()`.
- **Vista comparativa ($L_1$ vs. $L_2$):** ejecuta ambos modelos lado a lado en modo sincronizado (con manivela arrastrable y velocidades `0.7×`, `1×`, `1.8×`) o independiente, con 5 escenarios rápidos predefinidos, tabla comparativa de configuraciones y contraste explícito entre memoria finita $O(1)$ y pila $O(n)$.

### 2.3 Biblioteca y Constructor Dual de Gramáticas (`/constructor`)
- **Biblioteca oficial y personal:** incluye **6 plantillas oficiales inmutables** (`isTemplate = true`): $L_1$, $L_2$, $a^n b^n$, identificadores regulares, palíndromos simples sobre $\{a, b\}$ y expresiones aritméticas básicas; además permite crear, editar, duplicar y eliminar gramáticas propias (públicas o privadas) con filtros por tipo de Chomsky, origen y búsqueda textual.
- **Entrada dual sincronizada para $G = (V, \Sigma, P, S)$:**
  - *Editor textual rápido:* soporta `->`, `→`, `|`, y múltiples representaciones de cadena vacía (`ε`, `λ`, `lambda`, `''`).
  - *Formulario guiado:* gestión estructurada de no terminales $V$, terminales $\Sigma$, símbolo inicial $S$ y filas de producciones $P$.
- **Validación y clasificación en tiempo real:** verifica $V \cap \Sigma = \emptyset$, $S \in V$, símbolos no declarados, no terminales inalcanzables e improductivos, y clasifica automáticamente en **Tipo 3 (Regular lineal derecha o izquierda)** o **Tipo 2 (Libre de Contexto)** señalando exactamente las reglas que rompen la regularidad.
- **Interoperabilidad:** importar y exportar gramáticas en formato JSON y saltar directamente al simulador con la gramática cargada.

### 2.4 Simulador Dual Paso a Paso y Diagnóstico Formal (`/simulador`)
- **Motor AFD (`@xyflow/react`):** convierte gramáticas regulares (lineales derechas o izquierdas) vía AFN-$\varepsilon \to$ construcción de subconjuntos a AFD, calcula un layout BFS limpio y resalta dinámicamente el estado actual, el símbolo leído en la cinta y la transición activa.
- **Motor PDA:** soporta configuraciones directas (`pdaConfig`, como el PDA canónico de $L_2$) y construcción automática `grammarToPDA` para GLC generales; visualiza la cinta con cabezal móvil, unidad de control y pila vertical plegable animada (`push`, `pop`, `replace`, `noop`), protegida por `MAX_STEPS = 500` y `MAX_CONFIGURATIONS = 20000`.
- **Motor FNC / CYK:** transforma GLC válidas a Forma Normal de Chomsky (`toCNF`), ejecuta el algoritmo CYK (`MAX_CYK_INPUT = 100`) y renderiza el **árbol de derivación interactivo** (sin auxiliares internos de FNC) junto con la **tabla triangular colapsable**.
- **Controles de reproducción y tabla de trazas:** manivela interactiva arrastrable (operable con ratón/táctil y teclado), paso anterior/siguiente, reproducir/pausar, selector de velocidad, reinicio y tabla de configuraciones instantáneas con salto directo por clic.
- **Diagnóstico formal (`DiagnosticSheet`):** ante cualquier cadena rechazada señala el índice y símbolo exactos del fallo (`INVALID_SYMBOL`, `NO_TRANSITION`, `NON_ACCEPTING_STATE`, `STACK_UNDERFLOW`, `STACK_NOT_EMPTY`, `NOT_DERIVABLE`, `MAX_STEPS`), muestra la pila residual, entrega un testigo/contraejemplo y ofrece el botón **"Probar cadena corregida"** en un clic con la corrección mínima válida.

### 2.5 Ejercicios Autoevaluables y Tutor Pedagógico con IA (`/ejercicios`)
- **Tres modalidades de práctica × tres dificultades (`BASIC`, `INTERMEDIATE`, `CHALLENGE`):**
  1. `MEMBERSHIP` (*Pertenencia*): decidir si una cadena pertenece a $L(G)$ o seleccionar las cadenas válidas de un conjunto.
  2. `CLASSIFICATION` (*Clasificación*): identificar si una gramática es Regular (Tipo 3) o Libre de Contexto (Tipo 2) y elegir su justificación estructural. El backend oculta `grammar.type` (`null`) antes de evaluar para no filtrar la respuesta.
  3. `CORRECTION` (*Corrección*): corregir una cadena inválida con el menor cambio posible, validada determinísticamente por pertenencia al lenguaje.
- **Banco semilla + generación dinámica:** 9 ejercicios oficiales precargados más generación paramétrica bajo demanda (`POST /api/exercises/generate`) con cadenas válidas e inválidas cercanas (*near-miss*).
- **Progreso y rachas (`GET /api/exercises/progress`):** registra precisión, aciertos, racha actual/máxima e historial de intentos para cuentas JWT e invitados.
- **Tutor Pedagógico IA (`TutorDrawerPanel`):**
  - *Pistas progresivas socráticas (`POST /api/assistant/hint`):* Nivel 1 (conceptual), Nivel 2 (regla/transición/pila dirigida) sin delatar la respuesta, y Nivel 3 (explicación guiada paso a paso).
  - *Explicación de errores (`POST /api/assistant/explain`):* traduce el `diagnosticJson` determinista a una explicación clara en español.
  - *Chat contextual (`POST /api/assistant/chat`):* conversación acotada a la gramática o ejercicio activo (máximo los últimos 6 mensajes de contexto).

---

## 3. Arquitectura General del Sistema

El repositorio utiliza un **monorepo gestionado con `npm workspaces`** (Node.js `>= 20.0.0`), estructurado en tres paquetes acoplados por contratos tipados estrictos:

```mermaid
flowchart LR
    subgraph Cliente["apps/web (React 19 + Vite 8 + Tailwind v4)"]
        UI["Vistas: /, /comparativa, /constructor, /simulador, /ejercicios"]
        FE_ENG["Validación y simulación local instantánea"]
    end

    subgraph Shared["packages/formal-engine (@grammalab/formal-engine)"]
        CORE["TypeScript puro: Parser, Validador, AFD, PDA, FNC/CYK, Diagnóstico, Generador"]
    end

    subgraph Backend["apps/api (NestJS 11 + Prisma 6)"]
        REST["Controladores REST (/api/*) + DTOs + Guards + Throttler"]
        BE_ENG["Evaluación autoritativa + contexto formal"]
        AI["AiProvidersService (Cascada IA)"]
    end

    subgraph Datos["Persistencia"]
        PG[("PostgreSQL 17\n(Docker opcional o local)")]
    end

    subgraph Externos["Proveedores IA Gratuitos (solo desde Backend)"]
        GEM["Google AI Studio\n(Cascada Gemini/Gemma)"]
        GROQ["Groq Cloud\n(Llama 3.3 70B)"]
    end

    UI --> FE_ENG
    FE_ENG --> CORE
    UI -- "HTTPS/JSON + JWT / x-session-key" --> REST
    REST --> BE_ENG
    BE_ENG --> CORE
    REST --> PG
    REST --> AI
    AI -- "1. Principal (cascada)" --> GEM
    AI -- "2. Respaldo (429/5xx/timeout)" --> GROQ
    AI -- "3. Fallback determinista" --> CORE
```

### Estructura de Carpetas del Monorepo

```text
grammalab/
├── package.json                    # Workspaces (packages/*, apps/*) y scripts unificados
├── docker-compose.yml              # Exclusivo para PostgreSQL 17 (postgres:17-alpine)
├── packages/
│   └── formal-engine/              # @grammalab/formal-engine (TS puro, 0 deps de runtime)
│       └── src/
│           ├── types/              # Contratos compartidos (Grammar, DFA, PDA, CYK, Diagnostic)
│           ├── common/             # Normalización de entrada y pertenencia general
│           ├── parser/             # Tokenizador, parser textual, formateador, validador/clasificador
│           ├── dfa/                # Regular -> AFN-ε -> AFD (subconjuntos), grafo y simulador
│           ├── pda/                # Construcción GLC -> PDA, ejemplo L2 y simulador BFS acotado
│           ├── cyk/                # Conversión a FNC, algoritmo CYK y árbol de derivación
│           ├── diagnostics/        # Diagnóstico de fallos, contraejemplos y corrección mínima
│           └── generator/          # Generador paramétrico de cadenas válidas, near-miss y ejercicios
└── apps/
    ├── api/                        # Backend NestJS 11 + Prisma ORM (corre en host local)
    │   ├── prisma/
    │   │   ├── schema.prisma       # 5 modelos y 5 enums en PostgreSQL 17
    │   │   ├── migrations/         # Migración inicial versionada (20261125033829_init)
    │   │   ├── seed.ts             # 6 plantillas oficiales de gramáticas (idempotente)
    │   │   └── seed-exercises.ts   # 9 ejercicios semilla oficiales (idempotente)
    │   └── src/
    │       ├── common/             # Parseo estricto de CORS y PrismaExceptionFilter
    │       ├── prisma/             # PrismaModule global y PrismaService
    │       ├── health/             # GET /api/health (verificación real de BD)
    │       ├── auth/               # JWT, bcrypt, guards y migración de sesión invitado
    │       ├── grammars/           # CRUD gramáticas + /validate + /simulate
    │       ├── exercises/          # Banco, generador, evaluador determinista y progreso
    │       └── assistant/          # Prompts socráticos, cascada Gemini -> Groq -> Determinista
    └── web/                        # Frontend React 19 + Vite 8 + Tailwind v4 (corre en host local)
        ├── DESIGN.md / PRODUCT.md  # Sistema visual "Autómata de Papel con Manivela"
        ├── public/                 # Fuentes autohospedadas (WOFF2) y texturas (kraft/pulpa)
        └── src/
            ├── api/                # Cliente HTTP tipado (JWT + x-session-key + timeout)
            ├── context/            # SessionContext (invitado + usuario autenticado)
            ├── components/         # AppShell y controles táctiles en papel/cartón
            ├── pages/              # HomePage y WorkspacePlaceholderPage
            └── features/           # auth, comparison, grammars, simulator, diagnostics, exercises, assistant
```

### Modelo de Datos (PostgreSQL 17 + Prisma)

Definido en `apps/api/prisma/schema.prisma`:

| Tabla | Clave y Campos Principales | Propósito |
| :--- | :--- | :--- |
| **`users`** | `id` (UUID), `name`, `email` (unique), `password_hash`, `created_at`, `updated_at` | Cuentas de estudiante (nunca se expone `passwordHash`). |
| **`grammars`** | `id` (UUID), `title`, `description`, `type` (`REGULAR` \| `CONTEXT_FREE`), `definition_json` (JSONB), `is_template`, `is_public`, `owner_id` (FK nullable) | Plantillas oficiales inmutables y gramáticas de usuarios. |
| **`exercises`** | `id` (UUID), `grammar_id` (FK), `mode` (`MEMBERSHIP` \| `CLASSIFICATION` \| `CORRECTION`), `difficulty` (`BASIC` \| `INTERMEDIATE` \| `CHALLENGE`), `prompt`, `payload_json`, `expected_json`, `is_template` | Banco de ejercicios oficiales y generados dinámicamente. |
| **`exercise_attempts`** | `id` (UUID), `exercise_id` (FK), `user_id` (FK nullable), `session_key`, `submitted_answer_json`, `is_correct`, `diagnostic_json`, `hints_used`, `created_at` | Historial de evaluaciones deterministas para usuarios e invitados. |
| **`ai_interactions`** | `id` (UUID), `exercise_id`, `attempt_id`, `user_id`, `session_key`, `interaction_type` (`HINT_L1`..`CHAT`), `user_message`, `assistant_response`, `provider` (`GEMINI` \| `GROQ` \| `FALLBACK_DETERMINISTIC`), `latency_ms` | Auditoría pedagógica y métricas de resiliencia del tutor IA. |

### Contratos de la API REST (`/api`)

| Grupo | Endpoints | Autenticación / Seguridad |
| :--- | :--- | :--- |
| **Salud** | `GET /api/health` | Pública. Verifica conexión real a PostgreSQL (`200 OK` o `503`). |
| **Auth** | `POST /api/auth/register`, `POST /api/auth/login`, `GET /api/auth/me` | Rate limiting `10 req/min` en register/login; `JwtAuthGuard` en `/me`; migra progreso vía `x-session-key`. |
| **Gramáticas** | `GET/POST /api/grammars`, `GET/PATCH/DELETE /api/grammars/:id`, `POST /api/grammars/validate`, `POST /api/grammars/simulate` | Lectura y simulación con `OptionalJwtAuthGuard`; mutaciones con `JwtAuthGuard` + verificación de dueño + bloqueo `403` sobre `isTemplate = true`. |
| **Ejercicios** | `GET /api/exercises`, `GET /api/exercises/:id`, `GET /api/exercises/progress`, `POST /api/exercises/generate`, `POST /api/exercises/:id/evaluate` | `OptionalJwtAuthGuard` + `x-session-key`; oculta `expectedJson` y oculta `grammar.type` en ejercicios `CLASSIFICATION`; protección `403` sobre gramáticas privadas ajenas. |
| **Tutor IA** | `POST /api/assistant/hint`, `POST /api/assistant/explain`, `POST /api/assistant/chat` | `ThrottlerGuard` (`15 req/min`) + `OptionalJwtAuthGuard` + `x-session-key`; cero exposición de claves IA al frontend. |

### Cadena de Resiliencia del Tutor IA (Costo 0 USD)

Implementada en `apps/api/src/assistant/ai-providers.service.ts` con timeout configurable (`AI_PROVIDER_TIMEOUT_MS`, por defecto `15000 ms`):

1. **Google AI Studio (`@google/genai`) — Cascada de modelos gratuitos (`GEMINI_MODELS`):** recorre automáticamente `gemini-3.5-flash-lite` → `gemini-3.1-flash-lite` → `gemini-3.5-flash` → `gemma-4-26b-a4b-it` ante cuota agotada (`429`), error `5xx`, timeout o respuesta vacía.
2. **Groq Cloud API (`GROQ_MODEL`, por defecto `llama-3.3-70b-versatile`):** conmutación automática vía `fetch` nativo si toda la cascada de Gemini falla o no hay `GEMINI_API_KEY`.
3. **Respaldo determinista (`FALLBACK_DETERMINISTIC`):** si ambos proveedores fallan o no hay claves configuradas, genera una respuesta pedagógica estructurada directamente desde el motor formal, garantizando que el asistente nunca responda con HTTP `500`.

### Arquitectura Visual del Frontend (*Autómata de Papel con Manivela*)

En la Fase 5, `apps/web` fue reconstruido con un sistema de diseño original documentado en `apps/web/DESIGN.md` y `apps/web/PRODUCT.md`:
- **Estética y legibilidad:** superficie táctil inspirada en cartón kraft (`#c3af91`) y hojas de papel pulpa mate de alto contraste (`#f8f5ed` / `#f0ece3`) con tinta carbón (`#201d19`), acento carmesí único (`#a52420`) para el estado activo/rechazo y verde bosque (`#1b5438`) exclusivamente para aceptación y correcciones válidas.
- **Tipografía y recursos locales:** fuentes autohospedadas en formato WOFF2 (`Staatliches`, `Archivo`, `JetBrains Mono` con `tabular-nums`) y texturas locales (`kraft-board.png`, `pulp-paper.png`), sin dependencias externas de CDN.
- **Separación de dominio:** interfaz 100 % en español académico y sin jerga técnica ni de infraestructura visible para el estudiante.

---

## 4. Tecnologías y Dependencias Utilizadas

### Entorno y Orquestación
| Componente | Tecnología / Versión | Uso |
| :--- | :--- | :--- |
| **Runtime** | Node.js `>= 20.0.0` + `npm workspaces` | Gestión unificada del monorepo (`packages/*`, `apps/*`). |
| **Base de datos** | PostgreSQL 17 (`postgres:17-alpine` en Docker opcional o instalación local) | Persistencia relacional y columnas `JSONB`. |
| **Desarrollo paralelo** | `concurrently` `^9.1.2` | Ejecución simultánea de API y Web (`npm run dev`). |

### Paquete Compartido (`@grammalab/formal-engine`)
| Dependencia | Versión | Uso |
| :--- | :--- | :--- |
| **TypeScript** | `^5.9.3` (strict) | Motor algorítmico 100 % puro sin dependencias de runtime. |
| **Vitest** | `^5.1.2` | Suite de **140 pruebas** unitarias, casos borde y consistencia cliente–servidor. |

### Backend (`@grammalab/api`)
| Dependencia | Versión | Uso |
| :--- | :--- | :--- |
| **NestJS** (`@nestjs/core`, `common`, `platform-express`, `config`) | `^11.0.0` / `^12.1.0` | Arquitectura modular REST con inyección de dependencias. |
| **Prisma ORM** (`prisma`, `@prisma/client`) | `^6.19.3` | Esquema declarativo, migraciones versionadas y cliente tipado. |
| **Seguridad y validación** (`@nestjs/jwt`, `bcrypt`, `@nestjs/throttler`, `class-validator`, `class-transformer`) | `^12.0.5`, `^6.0.0`, `^6.8.0`, `^0.14.4`, `^0.5.1` | Autenticación JWT, hash de contraseñas, rate limiting y validación estricta de DTOs. |
| **IA** (`@google/genai` + `fetch` nativo para Groq) | `^3.7.0` | Integración oficial de Google AI Studio y respaldo en Groq Cloud. |
| **Pruebas** (`jest`, `ts-jest`, `supertest`) | `^29.7.0`, `^29.2.5`, `^7.0.0` | Suite de **35 pruebas** de integración, seguridad y resiliencia IA. |

### Frontend (`@grammalab/web`)
| Dependencia | Versión | Uso |
| :--- | :--- | :--- |
| **React / React DOM** | `^19.3.1` | Interfaz reactiva modular. |
| **Vite** + `@vitejs/plugin-react` | `^8.3.8` / `^6.3.0` | Empaquetador y servidor de desarrollo rápido (puerto `5173`). |
| **Tailwind CSS** (`tailwindcss`, `@tailwindcss/vite`) | `^4.3.5` | Estilado utilitario y tokens CSS del sistema visual. |
| **React Router DOM** | `^7.18.7` | Enrutamiento SPA (`/`, `/comparativa`, `/constructor`, `/simulador`, `/ejercicios`). |
| **React Flow** (`@xyflow/react`) | `^13.0.3` | Visualización interactiva de grafos AFD. |
| **TypeScript** + **Vitest** | `^5.9.3` / `^4.1.2` | Tipado estricto y **21 pruebas** unitarias de servicios y modelos. |

---

## 5. Calidad, Seguridad y Estado Actual

- **Cobertura de pruebas automatizadas (196 pruebas totales en `desarrollo`):**
  - `@grammalab/formal-engine`: **140 pruebas** (parser, validador, AFD, PDA, CYK, diagnósticos, generador, casos borde y consistencia cliente–servidor).
  - `@grammalab/api`: **35 pruebas** (salud, autenticación, migración de sesión invitado, gramáticas, ejercicios, seguridad/CORS/throttling y cascada IA).
  - `@grammalab/web`: **21 pruebas** (modelos canónicos, servicio de gramáticas, motor de simulación local, ejercicios y asistente).
- **Controles de seguridad activos:** `ValidationPipe` global estricto, bloqueo de comodines `*` en CORS, desactivación de `x-powered-by`, filtro sanitizado de errores Prisma, rate limiting en `/api/auth/*` y `/api/assistant/*`, inmutabilidad de plantillas oficiales y cero exposición de secretos o llamadas IA desde el cliente.
- **Estado del plan (`plan.md`):** Fases `1`, `2`, `3`, `4` y Subfases `5.0`–`5.4` completadas e integradas en `desarrollo`. Quedan pendientes únicamente la auditoría UX/accesibilidad final (`5.5`) y el despliegue gratuito en producción (`Fase 6`: Neon PostgreSQL 17 + Render Free + Vercel/Cloudflare Pages).
