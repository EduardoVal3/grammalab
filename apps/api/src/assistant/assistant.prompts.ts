import {
  formatProduction,
  type DiagnosticResult,
  type Grammar,
  type GrammarValidationResult,
  type SimulationStep,
} from '@grammalab/formal-engine';
import type { ExerciseDifficulty, ExerciseMode } from '@prisma/client';

export interface ChatTurn {
  role: 'user' | 'assistant';
  content: string;
}

export interface ExerciseContextSummary {
  id: string;
  mode: ExerciseMode;
  difficulty: ExerciseDifficulty;
  prompt: string;
  payloadJson: Record<string, unknown>;
}

export interface FormalGrounding {
  grammarTitle?: string;
  grammar?: Grammar;
  validation?: GrammarValidationResult;
  input?: string;
  diagnostic?: DiagnosticResult;
  rawDiagnostic?: Record<string, unknown>;
  trace?: Array<SimulationStep | Record<string, unknown>>;
  exercise?: ExerciseContextSummary;
  userAttempt?: unknown;
}

export const MAX_CHAT_HISTORY_MESSAGES = 6;

const BASE_PEDAGOGICAL_RULES = [
  'Eres el Tutor Pedagógico de GrammaLab, un laboratorio interactivo de Teoría de la Computación, Lenguajes Formales y Autómatas.',
  'Responde siempre en español claro, preciso y conciso.',
  'Regla invariante: el verificador formal determinista de GrammaLab es la única fuente de verdad matemática.',
  'NUNCA contradigas el veredicto, tipo de Chomsky, traza o diagnóstico del motor formal.',
  'Escribe todos los símbolos matemáticos directamente en Unicode limpio (Σ, ε, δ, →, ∈, ∉, ≥, ≤, q₀, q₁, q₂, L₁, L₂, ⊥) y NUNCA uses delimitadores LaTeX ($...$, $$...$$, \\(...\\)) ni comandos con barra invertida (\\Sigma, \\delta, \\varepsilon, \\rightarrow, \\{, \\}).',
  'Estructura tus respuestas con subtítulos cortos en negrita (**1. ...**), listas con guion (- ...) y comillas invertidas solo para cadenas o producciones (`aab`, `S → aS`). No incluyas nombres de campos internos como accepted=true, halt= ni #0.',
  'No menciones proveedores externos, nombres internos de paquetes, bases de datos, códigos de respaldo ni instituciones en tus respuestas.',
  'No solicites ni repitas datos personales del estudiante.',
].join('\n');

function stringifySafe(value: unknown, maxChars = 400): string {
  try {
    const raw = typeof value === 'string' ? value : JSON.stringify(value);
    return raw.length > maxChars ? `${raw.slice(0, maxChars)}…` : raw;
  } catch {
    return '[no serializable]';
  }
}

export function buildFormalContextBlock(
  grounding: FormalGrounding,
  options: { hideDirectAnswer?: boolean } = {},
): string {
  const lines: string[] = [];

  if (grounding.exercise) {
    lines.push(
      `Ejercicio activo: modo=${grounding.exercise.mode}, dificultad=${grounding.exercise.difficulty}`,
      `Consigna: ${grounding.exercise.prompt}`,
    );
    const payload = grounding.exercise.payloadJson;
    if (Array.isArray(payload.candidates)) {
      const cands = payload.candidates
        .filter((c): c is string => typeof c === 'string')
        .map((c) => (c === '' ? 'ε' : c));
      if (cands.length > 0) {
        lines.push(`Cadenas candidatas a evaluar: ${cands.join(', ')}`);
      }
    }
    if (Array.isArray(payload.justifications)) {
      const opts = payload.justifications
        .filter(
          (j): j is { id: string; text: string } =>
            Boolean(j) && typeof j === 'object' && typeof (j as { text?: unknown }).text === 'string',
        )
        .map((j) => `- ${j.text}`);
      if (opts.length > 0) {
        lines.push(`Opciones de justificación:\n${opts.join('\n')}`);
      }
    }
  }

  if (grounding.grammar) {
    const g = grounding.grammar;
    lines.push(
      `Gramática${grounding.grammarTitle ? ` (${grounding.grammarTitle})` : ''}:`,
      `- V = {${g.nonTerminals.join(', ')}}`,
      `- Σ = {${g.terminals.join(', ')}}`,
      `- S = ${g.startSymbol}`,
      `- P = ${g.productions.map((p) => formatProduction(p)).join(' ; ')}`,
    );
  }

  if (grounding.validation) {
    const v = grounding.validation;
    if (!options.hideDirectAnswer || grounding.exercise?.mode !== 'CLASSIFICATION') {
      lines.push(
        `Validación formal: isValid=${v.isValid}, tipo=${v.chomskyType ?? 'INVÁLIDA'}${
          v.regularLinearity ? ` (${v.regularLinearity})` : ''
        }`,
      );
    } else {
      lines.push(
        `Validación formal (NO revelar directamente al estudiante): isValid=${v.isValid}, tipo=${v.chomskyType ?? 'INVÁLIDA'}${
          v.regularLinearity ? ` (${v.regularLinearity})` : ''
        }`,
      );
    }
    if (v.nonRegularProductions.length > 0) {
      lines.push(
        `Producciones que rompen regularidad: ${v.nonRegularProductions
          .map((nr) => `${nr.rule} (${nr.reason})`)
          .join('; ')}`,
      );
    }
  }

  if (grounding.input !== undefined) {
    lines.push(`Cadena analizada w = ${grounding.input === '' ? 'ε (vacía)' : `"${grounding.input}"`}`);
  }

  if (grounding.userAttempt !== undefined) {
    lines.push(`Intento reciente del estudiante: ${stringifySafe(grounding.userAttempt, 240)}`);
  }

  if (grounding.diagnostic) {
    const d = grounding.diagnostic;
    lines.push(
      `Veredicto determinista (${d.engine}): accepted=${d.accepted}, halt=${d.halt}`,
      `Resumen del motor: ${d.summary}`,
    );
    if (d.failureIndex !== null) {
      lines.push(
        `Punto de fallo: índice=${d.failureIndex}, símbolo=${d.failureSymbol ?? 'fin de entrada'}, estado=${d.failureState ?? 'N/A'}`,
      );
    }
    if (d.residualStack && d.residualStack.length > 0) {
      lines.push(`Pila residual (sin fondo): [${d.residualStack.join(' ')}]`);
    }
    if (!options.hideDirectAnswer && d.minimalCorrection) {
      lines.push(
        `Corrección mínima válida verificada: "${d.minimalCorrection.text || 'ε'}" (${d.minimalCorrection.explanation})`,
      );
    }
    if (!options.hideDirectAnswer && d.counterexample) {
      lines.push(
        `Testigo/contraejemplo verificado: "${d.counterexample.text || 'ε'}" (${d.counterexample.reason})`,
      );
    }
  } else if (grounding.rawDiagnostic) {
    lines.push(`Diagnóstico recibido: ${stringifySafe(grounding.rawDiagnostic, 700)}`);
  }

  const trace = grounding.trace ?? grounding.diagnostic?.simulation.steps;
  if (trace && trace.length > 0) {
    const compactTrace = trace
      .slice(0, 12)
      .map((step) => {
        const s = step as Record<string, unknown>;
        const parts = [`#${s.step ?? '?'}`];
        if (s.state !== undefined) parts.push(`estado=${String(s.state)}`);
        if (s.symbol !== undefined && s.symbol !== null) parts.push(`símbolo="${String(s.symbol)}"`);
        if (Array.isArray(s.stack)) parts.push(`pila=[${s.stack.join(' ')}]`);
        if (s.transition) parts.push(String(s.transition));
        return parts.join(' | ');
      })
      .join('\n');
    lines.push(`Traza determinista (primeros pasos):\n${compactTrace}`);
  }

  return lines.join('\n');
}

export function buildHintPrompts(
  level: 1 | 2 | 3,
  grounding: FormalGrounding,
): { systemPrompt: string; userPrompt: string } {
  const levelRules: Record<1 | 2 | 3, string> = {
    1: [
      'MODO: PISTA SOCRÁTICA NIVEL 1 (Conceptual).',
      'PROHIBIDO entregar la respuesta directa, decir explícitamente si la cadena es aceptada/rechazada, dar la cadena corregida exacta o revelar la clasificación final.',
      'Ofrece únicamente una pista conceptual breve (2-4 líneas) y una pregunta guía sobre la propiedad del lenguaje, la Jerarquía de Chomsky o el tipo de memoria requerida (estados finitos vs. pila).',
    ].join('\n'),
    2: [
      'MODO: PISTA SOCRÁTICA NIVEL 2 (Dirigida).',
      'PROHIBIDO dar la respuesta final literal o escribir la cadena corregida exacta.',
      'Señala con precisión qué producción de la gramática, qué estado/transición del AFD o qué operación de pila del PDA (y posición aproximada) conviene inspeccionar.',
      'Mantén la respuesta clara en 3-5 líneas.',
    ].join('\n'),
    3: [
      'MODO: PISTA NIVEL 3 (Explicación guiada paso a paso).',
      'Explica de forma clara y estructurada el razonamiento paso a paso apoyándote en la traza y el veredicto del motor formal.',
      'Muestra cómo se llega a la respuesta correcta o corrección mínima válida, sin contradecir al motor.',
    ].join('\n'),
  };

  const contextBlock = buildFormalContextBlock(grounding, {
    hideDirectAnswer: level !== 3,
  });

  return {
    systemPrompt: `${BASE_PEDAGOGICAL_RULES}\n\n${levelRules[level]}`,
    userPrompt: `Genera una pista pedagógica de Nivel ${level} usando únicamente este contexto verificado:\n\n${contextBlock || 'No se proporcionó gramática específica; guía al estudiante sobre cómo analizar el ejercicio paso a paso.'}`,
  };
}

export function buildExplainPrompts(
  grounding: FormalGrounding,
): { systemPrompt: string; userPrompt: string } {
  const hasFailure = Boolean(
    (grounding.diagnostic && !grounding.diagnostic.accepted) ||
      grounding.rawDiagnostic?.accepted === false,
  );
  const isUnansweredExercise = Boolean(
    grounding.exercise &&
      !hasFailure &&
      !grounding.rawDiagnostic &&
      grounding.exercise.mode !== 'CORRECTION',
  );

  const contextBlock = buildFormalContextBlock(grounding, {
    hideDirectAnswer: isUnansweredExercise,
  });

  if (hasFailure) {
    const systemPrompt = [
      BASE_PEDAGOGICAL_RULES,
      'MODO: EXPLICACIÓN PEDAGÓGICA DE DIAGNÓSTICO.',
      'Traduce el diagnóstico y la traza determinista a una explicación didáctica clara en español.',
      'Estructura tu respuesta en 3 puntos concretos: (1) Qué ocurrió paso a paso en el autómata o gramática, (2) Por qué ocurrió según la teoría de lenguajes formales, y (3) Cómo corregirlo con un ejemplo claro.',
    ].join('\n');

    return {
      systemPrompt,
      userPrompt: `Explica pedagógicamente este diagnóstico formal verificado:\n\n${contextBlock}`,
    };
  }

  const systemPrompt = [
    BASE_PEDAGOGICAL_RULES,
    'MODO: EXPLICACIÓN COMPLETA DEL EJERCICIO ACTIVO.',
    'Ayuda al estudiante a comprender a fondo el ejercicio en español claro y cercano.',
    isUnansweredExercise
      ? 'IMPORTANTE: El estudiante aún no ha enviado su respuesta; explica qué lenguaje describe la gramática y qué estrategia usar SIN revelar directamente la respuesta final ni el veredicto exacto del ejercicio.'
      : 'No inventes reglas ni cadenas fuera del contexto verificado.',
    'Estructura tu explicación en 3 puntos claros: (1) Qué lenguaje describe la gramática G = (V, Σ, P, S) en palabras cotidianas, (2) Cómo analizar paso a paso las producciones o las cadenas del ejercicio, y (3) Un ejemplo ilustrativo o consejo clave para resolverlo con seguridad.',
  ].join('\n');

  return {
    systemPrompt,
    userPrompt: `Explica con claridad este ejercicio y su gramática formal:\n\n${contextBlock}`,
  };
}

export function buildChatPrompts(
  userMessage: string,
  history: ChatTurn[],
  grounding: FormalGrounding,
): { systemPrompt: string; history: ChatTurn[]; userPrompt: string } {
  const contextBlock = buildFormalContextBlock(grounding, { hideDirectAnswer: false });
  const compactHistory = history.slice(-MAX_CHAT_HISTORY_MESSAGES);

  const systemPrompt = [
    BASE_PEDAGOGICAL_RULES,
    'MODO: CHAT CONTEXTUAL SOBRE EL EJERCICIO O GRAMÁTICA ACTIVA.',
    'Mantente estrictamente dentro del tema de lenguajes formales, gramáticas Tipo 3/Tipo 2, AFD, PDA, CYK y el contexto activo.',
    'Si el estudiante pregunta sobre el ejercicio actual, guíalo con rigor y claridad (máximo 2 párrafos cortos o viñetas).',
    contextBlock ? `\nContexto formal verificado:\n${contextBlock}` : '',
  ]
    .filter(Boolean)
    .join('\n');

  return {
    systemPrompt,
    history: compactHistory,
    userPrompt: userMessage.trim(),
  };
}

export function buildDeterministicHintFallback(
  level: 1 | 2 | 3,
  grounding: FormalGrounding,
): string {
  const d = grounding.diagnostic;
  const v = grounding.validation;
  const mode = grounding.exercise?.mode;

  if (level === 1) {
    if (mode === 'CLASSIFICATION' || (!d && v)) {
      return (
        'Pista conceptual (Nivel 1): Observa la forma del lado derecho de cada producción. ' +
        'Una gramática regular (Tipo 3) solo permite que aparezca un no terminal en un único extremo de la regla (todas lineales derechas o todas lineales izquierdas); ' +
        'si necesita emparejar símbolos anidados a ambos lados, requiere memoria de pila (Tipo 2). ¿Todas las producciones mantienen el no terminal en un solo extremo?'
      );
    }
    if (d?.engine === 'PDA' || v?.chomskyType === 'CONTEXT_FREE') {
      return (
        'Pista conceptual (Nivel 1): Este lenguaje libre de contexto necesita recordar símbolos pendientes mediante una pila (LIFO). ' +
        'Piensa en la correspondencia entre los símbolos que abren o se apilan y los que cierran o se desapilan: ' +
        '¿cada apertura tiene su cierre correspondiente en el orden correcto sin dejar elementos sobrantes?'
      );
    }
    return (
      'Pista conceptual (Nivel 1): En un lenguaje regular reconocido por un AFD, el autómata solo recuerda un número finito de estados ' +
      '(por ejemplo, qué prefijo o sufijo reciente acaba de leer). ' +
      'Recorre la cadena símbolo por símbolo desde el estado inicial y pregúntate qué condición debe cumplirse al leer el último carácter.'
    );
  }

  if (level === 2) {
    if (mode === 'CLASSIFICATION' && v) {
      if (v.nonRegularProductions.length > 0) {
        const first = v.nonRegularProductions[0];
        return (
          `Pista dirigida (Nivel 2): Revisa con atención la producción \`${first.rule}\`. ` +
          `Fíjate dónde está ubicado el no terminal respecto a los terminales (${first.reason}) y compáralo con las restricciones de una gramática regular.`
        );
      }
      return (
        'Pista dirigida (Nivel 2): Revisa todas las producciones una por una y verifica si el no terminal siempre aparece ' +
        'en el mismo extremo (o ausente) y si existe alguna regla que rodee un no terminal con terminales a ambos lados.'
      );
    }

    if (d && !d.accepted) {
      if (d.halt === 'STACK_NOT_EMPTY') {
        return (
          `Pista dirigida (Nivel 2): Sigue la pila del PDA hasta el final de la entrada (posición ${d.failureIndex}). ` +
          `Al terminar de leer la cadena todavía quedan ${d.residualStack?.length ?? 'algunos'} símbolo(s) sin emparejar en la pila. ` +
          '¿Qué símbolo faltaría al final para vaciar el pendiente?'
        );
      }
      if (d.halt === 'STACK_UNDERFLOW') {
        return (
          `Pista dirigida (Nivel 2): Detente en el índice ${d.failureIndex} al leer "${d.failureSymbol ?? ''}". ` +
          'En ese punto el PDA intenta desapilar, pero en el tope solo queda el símbolo de fondo de pila. ¿Hay un cierre de más o falta una apertura previa?'
        );
      }
      if (d.halt === 'NON_ACCEPTING_STATE') {
        return (
          `Pista dirigida (Nivel 2): Sigue las transiciones hasta el último símbolo; el autómata termina en el estado ${d.failureState ?? 'actual'}, ` +
          'el cual no es un estado de aceptación. Revisa qué transición te llevaría desde ese estado hacia un estado final.'
        );
      }
      if (d.halt === 'NO_TRANSITION') {
        return (
          `Pista dirigida (Nivel 2): Observa el índice ${d.failureIndex} (símbolo "${d.failureSymbol ?? ''}") desde el estado ${d.failureState ?? 'actual'}. ` +
          'En ese punto no existe una transición válida definida en el autómata.'
        );
      }
      if (d.halt === 'INVALID_SYMBOL') {
        return (
          `Pista dirigida (Nivel 2): Revisa el carácter en la posición ${d.failureIndex} ("${d.failureSymbol ?? ''}") y compáralo con el alfabeto permitido Σ.`
        );
      }
      return (
        `Pista dirigida (Nivel 2): Intenta derivar la cadena desde el símbolo inicial ${grounding.grammar?.startSymbol ?? 'S'} paso a paso; ` +
        'verifica si las subcadenas cumplen exactamente la estructura de las producciones.'
      );
    }

    if (d?.accepted) {
      return (
        `Pista dirigida (Nivel 2): Sigue el recorrido paso a paso desde el paso 0 hasta el paso ${Math.max(0, d.simulation.steps.length - 1)} ` +
        `(${d.engine}) y verifica la condición de aceptación al consumir el último símbolo de la entrada.`
      );
    }

    return (
      'Pista dirigida (Nivel 2): Verifica cada transición desde el estado inicial y comprueba qué ocurre con el último símbolo leído o con el tope de la pila.'
    );
  }

  // Nivel 3: explicación guiada completa
  const parts: string[] = ['Explicación guiada (Nivel 3):'];
  if (mode === 'CLASSIFICATION' && v?.chomskyType) {
    parts.push(
      v.chomskyType === 'REGULAR'
        ? `La gramática es **Tipo 3 (Regular)** (${v.regularLinearity === 'LEFT_LINEAR' ? 'lineal izquierda' : 'lineal derecha'}), porque todas sus producciones cumplen el formato regular y puede reconocerse con un AFD.`
        : `La gramática es **Tipo 2 (Libre de Contexto)** porque rompe la forma regular en: ${v.nonRegularProductions
            .map((nr) => `\`${nr.rule}\` (${nr.reason})`)
            .join('; ')}.`,
    );
  }

  if (d) {
    parts.push(d.summary);
    if (d.details.length > 0) {
      parts.push(...d.details);
    }
    if (d.minimalCorrection) {
      parts.push(
        `Corrección mínima válida sugerida: "${d.minimalCorrection.text || 'ε'}" (${d.minimalCorrection.explanation}).`,
      );
    }
    if (d.counterexample) {
      parts.push(`Ejemplo de contraste: "${d.counterexample.text || 'ε'}" — ${d.counterexample.reason}`);
    }
  } else if (parts.length === 1) {
    parts.push(
      'Aplica las producciones desde el símbolo inicial verificando que cada terminal coincida con la cadena de entrada y que el autómata termine en una configuración de aceptación.',
    );
  }

  return parts.join('\n\n');
}

export function buildDeterministicExplainFallback(grounding: FormalGrounding): string {
  const d = grounding.diagnostic;
  const g = grounding.grammar;
  const prodSummary = g
    ? g.productions.map((p) => formatProduction(p)).join('  |  ')
    : null;

  if (d) {
    const lines = [
      `Análisis formal (${d.engine}): ${d.summary}`,
      ...d.details.map((item) => `• ${item}`),
    ];
    if (prodSummary) {
      lines.push(`• Reglas de la gramática: ${prodSummary}`);
    }
    if (d.minimalCorrection) {
      lines.push(
        `• Sugerencia de corrección válida: "${d.minimalCorrection.text || 'ε'}" (${d.minimalCorrection.explanation}).`,
      );
    }
    if (d.counterexample) {
      lines.push(`• Referencia del lenguaje: "${d.counterexample.text || 'ε'}" (${d.counterexample.reason}).`);
    }
    return lines.join('\n');
  }

  if (grounding.rawDiagnostic) {
    const summary =
      typeof grounding.rawDiagnostic.summary === 'string'
        ? grounding.rawDiagnostic.summary
        : 'Se detectó una discrepancia respecto a las reglas formales del lenguaje.';
    const extraDetails = Array.isArray(grounding.rawDiagnostic.details)
      ? grounding.rawDiagnostic.details
          .filter((item): item is string => typeof item === 'string')
          .map((item) => `• ${item}`)
      : [];
    return [
      `Análisis formal: ${summary}`,
      ...extraDetails,
      prodSummary ? `• Reglas activas: ${prodSummary}` : '',
      '• Puedes abrir la gramática en el Simulador para seguir la traza paso a paso.',
    ]
      .filter(Boolean)
      .join('\n');
  }

  if (g) {
    const lines: string[] = [
      `Cómo abordar este ejercicio${grounding.grammarTitle ? ` (${grounding.grammarTitle})` : ''}:`,
      `• Alfabeto de entrada Σ = {${g.terminals.join(', ')}}, símbolo inicial ${g.startSymbol} y producciones: ${prodSummary}.`,
    ];

    if (grounding.exercise?.mode === 'CLASSIFICATION') {
      lines.push(
        '• Observa el lado derecho de cada producción: una gramática regular (Tipo 3) solo admite a lo sumo un no terminal ubicado siempre en el mismo extremo (todas lineales derechas o todas lineales izquierdas).',
        '• Si alguna producción encierra un no terminal entre dos terminales, coloca dos o más no terminales en el lado derecho, o mezcla ambos lados, el lenguaje requiere memoria de pila (Tipo 2 · Libre de contexto).',
      );
    } else if (grounding.validation?.chomskyType === 'REGULAR') {
      lines.push(
        '• Es un lenguaje regular: puedes recorrer cada símbolo con estados finitos desde el símbolo inicial verificando qué transición cumple la condición final del lenguaje.',
      );
    } else {
      lines.push(
        '• Es un lenguaje libre de contexto: sigue las derivaciones desde el símbolo inicial o imagina una pila donde cada símbolo de apertura o prefijo espera su cierre correspondiente en orden inverso.',
      );
    }

    const candidates = grounding.exercise?.payloadJson?.candidates;
    if (Array.isArray(candidates) && candidates.length > 0) {
      lines.push(
        `• Evalúa una a una las candidatas (${candidates.map((c) => (c === '' ? 'ε' : String(c))).join(', ')}) y comprueba si todas sus partes derivan desde ${g.startSymbol}.`,
      );
    }

    return lines.join('\n');
  }

  return (
    'Análisis formal: No se recibieron datos de gramática suficientes. ' +
    'Selecciona un ejercicio o prueba una cadena en el Simulador para seguir la traza paso a paso.'
  );
}

export function buildDeterministicChatFallback(
  userMessage: string,
  grounding: FormalGrounding,
): string {
  const q = userMessage.toLowerCase();
  const lines: string[] = [
    'Guía basada en el análisis formal del ejercicio activo:',
  ];

  if (grounding.validation?.chomskyType) {
    const typeText =
      grounding.validation.chomskyType === 'REGULAR'
        ? 'Tipo 3 (Regular, reconocible por un AFD con memoria finita)'
        : 'Tipo 2 (Libre de Contexto, requiere PDA con pila o análisis CYK)';
    lines.push(`Sobre la gramática activa: está clasificada como ${typeText}.`);
    if (grounding.validation.nonRegularProductions.length > 0) {
      lines.push(
        `Reglas no regulares detectadas: ${grounding.validation.nonRegularProductions
          .map((p) => p.rule)
          .join(', ')}.`,
      );
    }
  }

  if (grounding.diagnostic) {
    lines.push(`Diagnóstico de la cadena activa: ${grounding.diagnostic.summary}`);
    if (grounding.diagnostic.minimalCorrection) {
      lines.push(
        `Corrección mínima válida: "${grounding.diagnostic.minimalCorrection.text || 'ε'}".`,
      );
    }
  } else if (q.includes('pda') || q.includes('pila') || q.includes('afd') || q.includes('regular')) {
    lines.push(
      'Recuerda la diferencia clave: un AFD tiene memoria finita (solo estados) y no puede contar anidamientos arbitrarios como (^n)^n; un PDA añade una pila LIFO que permite apilar aperturas y desapilar cierres.',
    );
  } else {
    lines.push(
      'Puedes probar cadenas concretas en el Simulador paso a paso o solicitar una Pista de Nivel 1, 2 o 3 sobre el ejercicio activo.',
    );
  }

  return lines.join('\n\n');
}
