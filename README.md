# GrammaLab

**Laboratorio interactivo full-stack de lenguajes formales y autómatas** (UNAH Campus Comayagua — ISC 312).

Permite construir y validar gramáticas $G = (V, \Sigma, P, S)$, clasificarlas en la Jerarquía de Chomsky (**Tipo 3 Regular** vs. **Tipo 2 Libre de Contexto**), simular paso a paso **AFD**, **PDA** y **FNC/CYK**, diagnosticar cadenas rechazadas con corrección mínima y practicar ejercicios autoevaluables con un **Tutor Pedagógico IA** respaldado por un motor 100 % determinista.

> Para el análisis detallado de arquitectura, funcionalidades, modelo de datos, contratos REST y dependencias exactas, consulta el **[Informe Técnico (`INFORME.md`)](INFORME.md)**.

---

## Estructura del Proyecto (Monorepo)

| Ruta | Paquete | Rol |
| :--- | :--- | :--- |
| `packages/formal-engine` | `@grammalab/formal-engine` | Motor determinista puro en TypeScript (parser, validador, AFD, PDA, FNC/CYK, diagnósticos y generador). |
| `apps/api` | `@grammalab/api` | Backend REST en **NestJS 11 + Prisma ORM + PostgreSQL 17** (`http://localhost:3000/api`). |
| `apps/web` | `@grammalab/web` | Frontend SPA en **React 19 + Vite 8 + Tailwind CSS v4 + React Flow** (`http://localhost:5173`). |
| `docker-compose.yml` | `grammalab-db` | Contenedor opcional **exclusivo** para PostgreSQL 17 (`postgres:17-alpine`). |

> **Importante:** `apps/api` y `apps/web` se ejecutan **siempre directamente en tu computadora (host local)**, nunca dentro de Docker. Docker es completamente opcional y solo se utiliza si no deseas instalar PostgreSQL 17 localmente.

---

## Prerrequisitos

1. **Node.js `>= 20.0.0`** y **npm** (incluye soporte nativo para `npm workspaces`).
   Verifica tu versión ejecutando:
   ```bash
   node -v
   npm -v
   ```
2. **PostgreSQL 17** mediante una de estas dos opciones:
   - **Opción A (Recomendada):** **Docker Desktop** (o Docker Engine + Compose) para levantar `postgres:17-alpine` con un solo comando.
   - **Opción B (Sin Docker):** **PostgreSQL 17** instalado nativamente en tu sistema operativo.
3. *(Opcional)* Claves gratuitas de **Google AI Studio** (`GEMINI_API_KEY`) y/o **Groq Cloud** (`GROQ_API_KEY`) para habilitar respuestas LLM en el Tutor Pedagógico. **No son obligatorias:** si se dejan vacías, el tutor funciona automáticamente con respuestas deterministas generadas por `@grammalab/formal-engine`.

---

## Guía Paso a Paso (Instalación desde `.zip` de la rama `desarrollo`)

### Paso 1 — Descomprimir el repositorio y abrir la terminal

1. Descarga el `.zip` desde la rama **`desarrollo`** y descomprímelo (por ejemplo, en `grammalab-desarrollo/` o `grammalab/`).
2. Abre una terminal en la **carpeta raíz del proyecto** (la carpeta que contiene `package.json`, `docker-compose.yml`, `apps/` y `packages/`):
   ```bash
   cd ruta/a/grammalab-desarrollo
   ```

> **Nota para Windows PowerShell:** si al ejecutar `npm` aparece el error *"la ejecución de scripts está deshabilitada en este sistema (`npm.ps1`)"*, usa **`npm.cmd`** en lugar de `npm` en todos los comandos (por ejemplo, `npm.cmd install`, `npm.cmd run dev`), o ejecuta los comandos desde **Símbolo del sistema (CMD)** o **Git Bash**.

---

### Paso 2 — Instalar dependencias del monorepo

Desde la raíz del proyecto, instala todas las dependencias de los tres workspaces (`formal-engine`, `api` y `web`) en un solo paso:

```bash
npm install
```

---

### Paso 3 — Compilar el motor compartido `@grammalab/formal-engine`

Al descargar el código en `.zip`, la carpeta compilada `packages/formal-engine/dist/` no viene incluida. Tanto el backend (`apps/api`, incluido el script de *seed*) como el frontend (`apps/web`) importan `@grammalab/formal-engine` desde `dist/index.js`, por lo que **debes compilarlo primero**:

```bash
npm run build --workspace=@grammalab/formal-engine
```

---

### Paso 4 — Configurar variables de entorno

#### 4.1 Backend (`apps/api/.env`) — **Obligatorio**

Crea `apps/api/.env` copiando el archivo de ejemplo:

- **Windows PowerShell:**
  ```powershell
  Copy-Item apps/api/.env.example apps/api/.env
  ```
- **Windows CMD:**
  ```cmd
  copy apps\api\.env.example apps\api\.env
  ```
- **Linux / macOS / Git Bash:**
  ```bash
  cp apps/api/.env.example apps/api/.env
  ```

Abre `apps/api/.env` y verifica sus valores:

| Variable | Obligatoria | Valor por defecto (`.env.example`) | Descripción |
| :--- | :---: | :--- | :--- |
| `DATABASE_URL` | Sí | `postgresql://grammalab:grammalab@localhost:5432/grammalab?schema=public` | Cadena de conexión a PostgreSQL 17 (lista para Docker; ajústala si usas PostgreSQL local). |
| `PORT` | No | `3000` | Puerto donde escucha NestJS. |
| `NODE_ENV` | No | `development` | Entorno de ejecución (`development` o `production`). |
| `CORS_ORIGIN` | No | `http://localhost:5173` | Orígenes permitidos separados por coma (no usar `*`). |
| `JWT_SECRET` | Sí | `"cambia-este-secreto-en-desarrollo-y-produccion"` | Clave secreta para firmar tokens JWT (no dejar vacía). |
| `JWT_EXPIRES_IN` | No | `7d` | Duración del token de sesión JWT. |
| `GEMINI_API_KEY` | No | `""` | Clave gratuita de Google AI Studio (proveedor principal IA). |
| `GEMINI_MODEL` | No | `gemini-3.5-flash-lite` | Modelo principal si no se define `GEMINI_MODELS`. |
| `GEMINI_MODELS` | No | `gemini-3.5-flash-lite,gemini-3.1-flash-lite,gemini-3.5-flash,gemma-4-26b-a4b-it` | Cascada automática de modelos gratuitos Gemini/Gemma. |
| `GROQ_API_KEY` | No | `""` | Clave gratuita de Groq Cloud (respaldo ante `429`/error/timeout). |
| `GROQ_MODEL` | No | `llama-3.3-70b-versatile` | Modelo de respaldo en Groq Cloud. |
| `AI_PROVIDER_TIMEOUT_MS` | No | `15000` | Tiempo límite en ms por proveedor IA antes de conmutar. |

#### 4.2 Frontend (`apps/web/.env`) — *Opcional en local*

Si la API corre en `http://localhost:3000/api`, el frontend ya usa esa URL por defecto. Aun así, puedes copiar su plantilla:

- **Windows PowerShell:**
  ```powershell
  Copy-Item apps/web/.env.example apps/web/.env
  ```
- **Linux / macOS / Git Bash:**
  ```bash
  cp apps/web/.env.example apps/web/.env
  ```

Contenido de `apps/web/.env`:
```env
VITE_API_URL=http://localhost:3000/api
```

---

### Paso 5 — Levantar la base de datos PostgreSQL 17

Elige **una** de las dos modalidades:

#### Opción A — Con Docker (recomendada)

Con Docker Desktop abierto, ejecuta desde la raíz:

```bash
npm run db:up
```

Esto levanta el contenedor `grammalab-db` (`postgres:17-alpine`) en `localhost:5432` con usuario `grammalab`, contraseña `grammalab` y base de datos `grammalab`, coincidiendo directamente con `apps/api/.env.example`.

*(Para detener el contenedor al terminar: `npm run db:down`.)*

#### Opción B — Con PostgreSQL 17 instalado localmente (sin Docker)

1. Asegúrate de que el servicio de PostgreSQL 17 esté iniciado en tu sistema.
2. Crea la base de datos vacía `grammalab` (por ejemplo, desde `psql` o pgAdmin):
   ```sql
   CREATE DATABASE grammalab;
   ```
3. Edita `DATABASE_URL` en `apps/api/.env` con tus credenciales locales:
   ```env
   DATABASE_URL="postgresql://<tu_usuario>:<tu_contraseña>@localhost:5432/grammalab?schema=public"
   ```

---

### Paso 6 — Aplicar migraciones y cargar los datos semilla

Desde la raíz del proyecto, ejecuta:

```bash
npm run db:migrate
npm run db:seed
```

- `npm run db:migrate`: genera el cliente de Prisma (`@prisma/client`) y aplica la migración `20261125033829_init` (crea las tablas `users`, `grammars`, `exercises`, `exercise_attempts` y `ai_interactions`).
  - *Nota:* Si prefieres aplicar migraciones sin modo interactivo, puedes ejecutar:
    ```bash
    npm --workspace=@grammalab/api run db:generate
    npm --workspace=@grammalab/api run db:migrate:deploy
    ```
- `npm run db:seed`: carga de forma **idempotente** (puedes ejecutarlo varias veces sin duplicar datos) las **6 plantillas oficiales de gramáticas** ($L_1$, $L_2$, $a^n b^n$, identificadores regulares, palíndromos y expresiones aritméticas) y los **9 ejercicios oficiales** en 3 modalidades × 3 dificultades.

---

### Paso 7 — Ejecutar la aplicación en modo desarrollo

Para levantar el **backend** (`http://localhost:3000/api`) y el **frontend** (`http://localhost:5173`) simultáneamente desde la raíz:

```bash
npm run dev
```

Si prefieres ejecutarlos en dos terminales separadas:

```bash
# Terminal 1 — Backend NestJS
npm run dev:api

# Terminal 2 — Frontend Vite + React
npm run dev:web
```

---

## Verificación y Recorrido de Prueba

1. **Verificar salud del backend y base de datos:**
   Abre [http://localhost:3000/api/health](http://localhost:3000/api/health) en tu navegador (o usa `curl`). Debe responder `200 OK`:
   ```json
   {
     "status": "ok",
     "db": "connected",
     "timestamp": "..."
   }
   ```
2. **Abrir la aplicación web:** ingresa a [http://localhost:5173](http://localhost:5173).
3. **Flujos recomendados para probar:**
   - **Portada (`/`):** arrastra la manivela o pulsa los ejemplos `aab`, `aba`, `((()))` y `(()` para observar $L_1$ (AFD) y $L_2$ (pila acordeón PDA) en vivo.
   - **Comparativa (`/comparativa`):** prueba los escenarios rápidos lado a lado y observa la diferencia entre memoria finita ($O(1)$) y pila ($O(n)$).
   - **Constructor (`/constructor`):** selecciona una plantilla oficial, edita producciones en el editor textual rápido o formulario guiado, valida errores en tiempo real, exporta/importa JSON y crea una cuenta (contraseña mínimo **8 caracteres**) para guardar una gramática propia en PostgreSQL.
   - **Simulador (`/simulador`):** ejecuta `aab`/`aba` en $L_1$ (AFD en React Flow), `(())`/`(()` en $L_2$ (PDA con pila animada) y una GLC en modo **CYK** (árbol de derivación + tabla triangular). En un rechazo, haz clic en **"Probar cadena corregida"**.
   - **Ejercicios y Tutor (`/ejercicios`):** practica en las 3 modalidades (`Pertenencia`, `Clasificación`, `Corrección`), genera un ejercicio dinámico, provoca un fallo intencional y consulta el panel del **Tutor Pedagógico** (Pistas Nivel 1–3, Explicación y Chat). Si luego creas una cuenta o inicias sesión, tu progreso de invitado se migra automáticamente.

---

## Referencia de Comandos del Monorepo

Todos los comandos se ejecutan desde la **raíz del repositorio**:

| Comando | Descripción |
| :--- | :--- |
| `npm install` | Instala dependencias y enlaza los 3 workspaces. |
| `npm run db:up` | Levanta PostgreSQL 17 en Docker (`docker compose up -d`). |
| `npm run db:down` | Detiene y elimina el contenedor Docker de PostgreSQL (conserva volumen de datos). |
| `npm run db:migrate` | Aplica migraciones Prisma en desarrollo (`prisma migrate dev`). |
| `npm run db:seed` | Ejecuta el seed idempotente (6 gramáticas y 9 ejercicios oficiales). |
| `npm run dev` | Inicia API (`:3000/api`) y Web (`:5173`) en paralelo. |
| `npm run dev:api` | Inicia solo el backend NestJS con recarga en caliente. |
| `npm run dev:web` | Inicia solo el frontend Vite en `http://localhost:5173`. |
| `npm run typecheck` | Verifica tipos TypeScript (`tsc --noEmit`) en los 3 workspaces. |
| `npm run test` | Ejecuta las 196 pruebas automatizadas (`Vitest` en `formal-engine` y `web`, `Jest` en `api`). |
| `npm run build` | Compila en producción `@grammalab/formal-engine`, `@grammalab/api` y `@grammalab/web`. |

### Compilación y ejecución en modo producción local

```bash
npm run build
npm --workspace=@grammalab/api run start:prod   # Sirve API en http://localhost:3000/api
npm --workspace=@grammalab/web run preview      # Previsualiza el bundle compilado de apps/web
```

---

## Despliegue Gratuito en Producción (0 USD: Neon + Render + Cloudflare Pages)

Toda la plataforma opera sobre planes 100 % gratuitos sin tarjeta de crédito utilizando los archivos de configuración ya incluidos en el repositorio ([`render.yaml`](render.yaml), [`.nvmrc`](.nvmrc), [`apps/web/public/_redirects`](apps/web/public/_redirects) y [`apps/web/public/_headers`](apps/web/public/_headers)).

### Paso 1 — Base de datos PostgreSQL 17 en Neon (Plan Free)

1. Crea un proyecto gratuito en **Neon** seleccionando **PostgreSQL 17** y copia la cadena de conexión con SSL (`postgresql://...?sslmode=require`).
2. Desde la raíz del repositorio en tu máquina (apuntando temporalmente `DATABASE_URL` en `apps/api/.env` o en tu shell hacia la URL de Neon), aplica el esquema y carga las plantillas y ejercicios oficiales:
   ```bash
   npm run build --workspace=@grammalab/formal-engine
   npm run db:migrate:deploy
   npm run db:seed
   ```
   *(El seed es idempotente: inserta/actualiza las 6 gramáticas plantilla y los 9 ejercicios oficiales.)*

### Paso 2 — Backend NestJS en Render (Web Service Free)

1. En **Render**, crea un **Web Service** (o importa el **Blueprint** [`render.yaml`](render.yaml)) conectado al repositorio en GitHub desde la rama `main` (una vez integrada desde `desarrollo`).
2. Si lo configuras manualmente en Render:
   - **Root Directory:** *(dejar vacío — raíz del monorepo)*
   - **Build Command:** `npm ci --include=dev && npm run build:api:prod`
   - **Start Command:** `npm run start:api:prod`
   - **Health Check Path:** `/api/health`
3. Configura las variables de entorno en Render:
   - `NODE_ENV=production`
   - `DATABASE_URL` = cadena de Neon (`?sslmode=require`)
   - `JWT_SECRET` = secreto aleatorio fuerte (obligatorio en producción)
   - `JWT_EXPIRES_IN=7d`
   - `CORS_ORIGIN` = URL pública de Cloudflare Pages (ej. `https://grammalab.pages.dev`, sin `/` final ni comodines `*`)
   - `GEMINI_API_KEY` y/o `GROQ_API_KEY` *(opcionales; sin claves el tutor opera en modo determinista)*
   - `GEMINI_MODEL=gemini-3.5-flash-lite`
   - `GEMINI_MODELS=gemini-3.5-flash-lite,gemini-3.1-flash-lite,gemini-3.5-flash,gemma-4-26b-a4b-it`
   - `GROQ_MODEL=llama-3.3-70b-versatile`
   - `AI_PROVIDER_TIMEOUT_MS=15000`
4. Verifica el despliegue abriendo `https://<tu-api>.onrender.com/api/health` (debe responder `200 OK` con `{ "status": "ok", "db": "connected" }`).

### Paso 3 — Frontend React/Vite en Cloudflare Pages (Plan Free)

1. En **Cloudflare Workers & Pages**, crea un proyecto **Pages** conectado al repositorio de GitHub (`main`) con esta configuración:
   - **Root Directory:** *(dejar vacío — raíz del monorepo)*
   - **Build command:** `npm ci --include=dev && npm run build:web:prod`
   - **Build output directory:** `apps/web/dist` *(incluye automáticamente [`_redirects`](apps/web/public/_redirects) para rutas SPA y [`_headers`](apps/web/public/_headers) de seguridad/caché)*
2. En **Environment variables** (Production y Preview):
   - `NODE_VERSION=20` *(respaldado también por [`.nvmrc`](.nvmrc))*
   - `VITE_API_URL=https://<tu-api>.onrender.com/api`
3. Despliega el sitio, copia la URL asignada (`https://<tu-proyecto>.pages.dev`) y actualiza `CORS_ORIGIN` en Render con ese origen exacto.

### Paso 4 — Verificación End-to-End en Producción

| Componente | Servicio | URL Pública | Estado |
| :--- | :--- | :--- | :---: |
| **Base de Datos (PostgreSQL 17)** | Neon Free | *(Configurada vía `DATABASE_URL` en Render)* | Pendiente de provisión |
| **Backend API (`/api`)** | Render Free | *(Pendiente de URL pública)* | Pendiente de provisión |
| **Frontend SPA** | Cloudflare Pages Free | *(Pendiente de URL pública)* | Pendiente de provisión |

Lista rápida de validación tras publicar:
1. Confirmar `GET /api/health` responde `200 OK` (`db: "connected"`).
2. Recargar directamente en el navegador `/comparativa`, `/constructor`, `/simulador` y `/ejercicios` (sin error `404` de SPA).
3. Probar el caso canónico: $L_1$ (`aab` aceptada en $q_2$, `aba` rechazada en $q_1$), $L_2$ (`(())` aceptada, `(()` con `(` pendiente en pila + *Probar cadena corregida*), crear/guardar gramática tras registrarse, y solicitar Pista + Explicación del Tutor IA (incluyendo tolerancia de hasta 55 s ante *cold start* de Render Free).

---

## Solución de Problemas Frecuentes

| Problema | Causa probable y solución |
| :--- | :--- |
| `Cannot find module '@grammalab/formal-engine'` | Falta compilar el paquete compartido tras descomprimir el `.zip`. Ejecuta `npm run build --workspace=@grammalab/formal-engine`. |
| `npm.ps1 no se puede cargar` (Windows PowerShell) | Política de ejecución de scripts en PowerShell. Usa `npm.cmd` (ej. `npm.cmd run dev`) o abre una terminal CMD / Git Bash. |
| `GET /api/health` responde `503` o Prisma arroja `P1001` | PostgreSQL 17 no está corriendo en `localhost:5432` o `DATABASE_URL` en `apps/api/.env` tiene credenciales distintas. Verifica Docker (`npm run db:up`) o tu servicio local de PostgreSQL. |
| Error `400` al registrar una cuenta | El backend valida `name` (2–80 caracteres), correo válido y `password` de **al menos 8 caracteres**. |
| Error de firma JWT al autenticar | Verifica que `JWT_SECRET` en `apps/api/.env` tenga un valor no vacío y reinicia `npm run dev:api`. |
| El Tutor IA no tiene `GEMINI_API_KEY` ni `GROQ_API_KEY` | Comportamiento esperado: el backend degrada automáticamente al modo determinista (`FALLBACK_DETERMINISTIC`) basado en `@grammalab/formal-engine` sin bloquear la interfaz. |
| Error de CORS desde otro puerto | Añade el origen del frontend en `CORS_ORIGIN` dentro de `apps/api/.env` (sin `/` al final y sin comodines `*`) y reinicia la API. |

---

## Documentación Adicional del Repositorio

- **[`INFORME.md`](INFORME.md):** Informe técnico completo (arquitectura, funcionalidades, dependencias, API y estado del proyecto).
- **[`contexto-general.md`](contexto-general.md):** Especificación funcional, modelo de datos y contratos REST.
- **[`plan.md`](plan.md):** Plan de desarrollo por fases, subfases y registro de avances.
- **[`apps/web/DESIGN.md`](apps/web/DESIGN.md) y [`apps/web/PRODUCT.md`](apps/web/PRODUCT.md):** Sistema visual (*Autómata de Papel con Manivela*) y principios de producto del frontend.
