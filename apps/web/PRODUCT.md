# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Estudiantes universitarios y docentes de Teoría de la Computación, Lenguajes Formales y Autómatas en español.

Escenas principales de uso:
- **Estudio autónomo:** el estudiante experimenta con gramáticas, observa paso a paso cómo un autómata acepta o rechaza cadenas, practica ejercicios con diagnóstico inmediato y consulta pistas socráticas cuando se bloquea.
- **Demostración en aula o defensa:** el docente o estudiante proyecta el laboratorio frente a un grupo para contrastar modelos formales (como memoria finita frente a pila) y recorrer derivaciones en vivo.

## Product Purpose

GrammaLab es un laboratorio web interactivo para construir gramáticas formales $G = (V, \Sigma, P, S)$, visualizar paso a paso su reconocimiento mediante autómatas y practicar con ejercicios autoevaluables asistidos por un tutor pedagógico con IA.

El éxito del producto consiste en que el usuario comprenda de forma visual y verificable *por qué* una cadena pertenece o no a un lenguaje, en qué estado o símbolo de pila ocurrió un rechazo y cuál es el límite real entre los lenguajes regulares y los libres de contexto.

## Positioning

Arquitectura híbrida estricta que separa la verdad matemática de la asistencia pedagógica:
- Toda validación de gramáticas, clasificación en la Jerarquía de Chomsky (Tipo 3 Regular vs. Tipo 2 Libre de Contexto), simulación paso a paso (AFD, PDA, FNC/CYK), diagnóstico de rechazo, corrección mínima y calificación de ejercicios se ejecuta de forma 100 % determinista.
- El tutor con IA nunca adivina pertenencia de cadenas ni evalúa respuestas; recibe la traza y el diagnóstico verificados para ofrecer pistas progresivas socráticas y explicaciones claras en español.

## Operating Context

- **Portada interactiva (`/`):** presenta la propuesta del laboratorio con una demostración viva del contraste $L_1$ vs. $L_2$ y acceso directo en un clic a los cuatro espacios de trabajo.
- **Acceso sin fricción:** modo invitado completo desde el primer segundo (progreso y sesión guardados localmente), con cuentas de estudiante opcionales para guardar gramáticas propias, historial de intentos y rachas.
- **Flujos centrales conectados al backend existente:**
  1. **Comparativa ($L_1$ vs. $L_2$):** contraste interactivo entre memoria finita (AFD) y pila LIFO (PDA).
  2. **Constructor y biblioteca de gramáticas:** plantillas oficiales, gramáticas propias (CRUD), entrada guiada + editor textual rápido (`ε`, `lambda`, `''`), validación y clasificación instantánea, importar/exportar JSON.
  3. **Simulador dual:** ejecución paso a paso con controles de reproducción, tabla de configuraciones instantáneas, grafo AFD interactivo, cinta y pila animada PDA, árbol/tabla CYK y panel de diagnóstico formal con botón para probar la cadena corregida.
  4. **Ejercicios y Tutor IA:** práctica en 3 modalidades (`Pertenencia`, `Clasificación`, `Corrección`) y 3 dificultades (`Básico`, `Intermedio`, `Desafío`), generación dinámica de ejercicios, progreso/rachas y panel lateral del tutor con pistas Nivel 1–3, explicación de error y chat contextual.

## Capabilities and Constraints

- **Stack fijo:** React + Vite + Tailwind CSS + TypeScript en `apps/web`, consumiendo `@grammalab/formal-engine` y los endpoints REST existentes (`/api/auth/*`, `/api/grammars/*`, `/api/exercises/*`, `/api/assistant/*`).
- **Idioma y separación estricta de dominio:** toda la interfaz está redactada en español natural para estudiantes y docentes. Queda estrictamente prohibida cualquier jerga técnica de desarrollo, infraestructura, proveedores externos u organización interna del proyecto en la UI (sin nombres de paquetes, claves JSON, motores de base de datos, servicios de nube o proveedores de IA, códigos de fallback, números de módulo/subfase ni indicadores técnicos de servidor en la navegación).
- **Posicionamiento abierto:** producto SaaS educativo general en español, sin menciones a asignaturas, códigos de curso ni universidades específicas en la interfaz visible.
- **Rigor notacional:** conservar notación estándar de Teoría de la Computación ($G = (V, \Sigma, P, S)$, $\varepsilon$, $\Sigma$, $V$, estados $q_0, q_1, \dots$, $\delta$, AFD, PDA, CYK, Tipo 3 Regular y Tipo 2 Libre de Contexto).
- **Alcance teórico acotado:** lenguajes Regulares (Tipo 3) y Libres de Contexto (Tipo 2); fuera de alcance Tipo 1, Tipo 0 y Máquinas de Turing.
- **Estado de identidad:** no existe logotipo ni sistema visual previo que deba preservarse; la identidad visual se definirá desde cero.
- **Entorno de validación actual:** pruebas y pulido en entorno local antes de cualquier despliegue a producción.

## Evidence on Hand

- **6 plantillas oficiales verificadas** (`apps/api/prisma/seed.ts`):
  - $L_1$: cadenas sobre $\{a, b\}$ que terminan en `ab` (Regular, AFD de 3 estados).
  - $L_2$: paréntesis balanceados $\{ (^n )^n \mid n \ge 0 \}$ (Libre de Contexto, PDA canónico).
  - $a^n b^n$ (Libre de Contexto).
  - Identificadores regulares sobre $\{l, d\}$ (Regular).
  - Palíndromos simples sobre $\{a, b\}$ (Libre de Contexto).
  - Expresiones aritméticas básicas con `+`, `*`, `(`, `)`, `n` (Libre de Contexto).
- **9 ejercicios semilla oficiales** (`apps/api/prisma/seed-exercises.ts`) cubriendo las 3 modalidades × 3 dificultades, más generación dinámica de cadenas válidas e inválidas cercanas (*near-miss*).
- **Caso canónico verificado:** `aab` aceptada y `aba` rechazada en $q_1$ sobre $L_1$ (AFD); `(())` aceptada y `(()` rechazada con `(` residual en pila sobre $L_2$ (PDA).
- **Ausencias que nunca deben fabricarse:** no existen testimonios de estudiantes, cifras de usuarios o universidades adoptantes, premios, precios ni suscripciones de pago (herramienta educativa gratuita).

## Product Principles

1. **Verdad matemática por encima del adorno:** cada veredicto, traza y diagnóstico expresa con exactitud el resultado formal; la interfaz ilumina el mecanismo en lugar de esconderlo tras decoración.
2. **Entrada inmediata sin costuras técnicas:** cualquier estudiante puede probar una cadena o simular un autómata desde el primer instante sin registrarse y sin ver jamás detalles de infraestructura.
3. **Demostrar antes que declarar:** la frontera entre un autómata finito y uno con pila se entiende observando estados, cinta y pila en acción sobre casos reales.
4. **Acompañamiento socrático con rigor:** ante un error, mostrar primero el punto exacto del fallo y guiar con pistas graduadas antes de entregar la respuesta completa.
5. **Claridad tanto en escritorio como en proyector:** jerarquía limpia, espacio respirable y una tarea primaria por vista para estudiar en silencio o explicar frente a un salón.

## Accessibility & Inclusion

- Operación completa por teclado (controles de reproducción, formularios de gramática, selección de ejercicios y diálogos modales).
- Contraste legible tanto en pantalla personal como bajo iluminación de aula y proyector.
- Diseño responsivo desde móvil (`320px`) hasta escritorio ancho, con textos claros en español y controles accesibles para lectores de pantalla.
