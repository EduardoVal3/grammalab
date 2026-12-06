import {
  diagnoseString,
  validateAndClassifyGrammar,
  type DiagnosticResult,
  type ExerciseMode,
  type Grammar,
  type PDA,
  type SimulationEngine,
} from '@grammalab/formal-engine';
import { ApiError, apiRequest } from '../../api/client';
import type { StoredGrammarDefinition } from '../grammars/grammarService';
import { formatFormalNotation } from '../simulator/simulatorEngine';

export const MAX_CHAT_MESSAGES_PER_EXERCISE = 6;

export type TutorInteractionType =
  | 'HINT_L1'
  | 'HINT_L2'
  | 'HINT_L3'
  | 'EXPLAIN_ERROR'
  | 'CHAT';

export interface ChatTurn {
  role: 'user' | 'assistant';
  content: string;
}

export interface TutorResponse {
  interactionId: string | null;
  interactionType: TutorInteractionType;
  message: string;
  isDirectFormalGuide: boolean;
}

interface RawAssistantApiResponse {
  interactionId: string | null;
  interactionType: TutorInteractionType;
  message: string;
  provider?: string;
  model?: string | null;
  fallbackUsed?: boolean;
  latencyMs?: number;
}

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(value?: string | null): value is string {
  return typeof value === 'string' && UUID_PATTERN.test(value.trim());
}

export function sanitizeGrammarForDto(def: StoredGrammarDefinition) {
  return {
    nonTerminals: [...def.nonTerminals],
    terminals: [...def.terminals],
    startSymbol: def.startSymbol,
    productions: def.productions.map((p) => ({ left: p.left, right: [...p.right] })),
    ...(def.pdaConfig ? { pdaConfig: def.pdaConfig as unknown as Record<string, unknown> } : {}),
  };
}

const SUBSCRIPT_CHARS: Record<string, string> = {
  '0': '₀',
  '1': '₁',
  '2': '₂',
  '3': '₃',
  '4': '₄',
  '5': '₅',
  '6': '₆',
  '7': '₇',
  '8': '₈',
  '9': '₉',
};

const SUPERSCRIPT_CHARS: Record<string, string> = {
  '0': '⁰',
  '1': '¹',
  '2': '²',
  '3': '³',
  '4': '⁴',
  '5': '⁵',
  '6': '⁶',
  '7': '⁷',
  '8': '⁸',
  '9': '⁹',
  n: 'ⁿ',
  k: 'ᵏ',
  m: 'ᵐ',
  i: 'ⁱ',
  '+': '⁺',
  '-': '⁻',
};

function toSubscript(raw: string): string {
  return raw
    .split('')
    .map((ch) => SUBSCRIPT_CHARS[ch] ?? ch)
    .join('');
}

function toSuperscript(raw: string): string {
  return raw
    .split('')
    .map((ch) => SUPERSCRIPT_CHARS[ch] ?? ch)
    .join('');
}

/**
 * Convierte comandos y delimitadores LaTeX emitidos por modelos generativos
 * en notación matemática Unicode legible sin caracteres crudos.
 */
export function normalizeMathNotation(raw: string): string {
  let out = raw;

  // Quitar wrappers de texto LaTeX preservando el contenido
  out = out.replace(/\\(?:text|mathrm|mathbf|mathit|mathsf|mathtt)\{([^{}]*)\}/g, '$1');
  out = out.replace(/\\(?:left|right|bigl|bigr|Bigl|Bigr)\b/g, '');

  // Comandos de alfabeto, flechas, relaciones y símbolos formales
  const commandMap: Array<[RegExp, string]> = [
    [/\\Sigma\b/g, 'Σ'],
    [/\\Gamma\b/g, 'Γ'],
    [/\\Delta\b/g, 'Δ'],
    [/\\Lambda\b/g, 'Λ'],
    [/\\Omega\b/g, 'Ω'],
    [/\\delta\b/g, 'δ'],
    [/\\varepsilon\b|\\epsilon\b/g, 'ε'],
    [/\\lambda\b/g, 'λ'],
    [/\\longrightarrow\b|\\rightarrow\b|\\to\b/g, '→'],
    [/\\Longrightarrow\b|\\Rightarrow\b/g, '⇒'],
    [/\\leftrightarrow\b/g, '↔'],
    [/\\notin\b/g, '∉'],
    [/\\in\b/g, '∈'],
    [/\\subseteq\b/g, '⊆'],
    [/\\subset\b/g, '⊂'],
    [/\\cup\b/g, '∪'],
    [/\\cap\b/g, '∩'],
    [/\\emptyset\b|\\varnothing\b/g, '∅'],
    [/\\geq\b|\\ge\b/g, '≥'],
    [/\\leq\b|\\le\b/g, '≤'],
    [/\\neq\b|\\ne\b/g, '≠'],
    [/\\times\b/g, '×'],
    [/\\cdot\b/g, '·'],
    [/\\bot\b/g, '⊥'],
    [/\\vdash\b/g, '⊢'],
    [/\\infty\b/g, '∞'],
    [/\\mid\b/g, '|'],
    [/\\\{/g, '{'],
    [/\\\}/g, '}'],
    [/\\[,;:!]/g, ' '],
  ];

  for (const [pattern, replacement] of commandMap) {
    out = out.replace(pattern, replacement);
  }

  // Subíndices: L_1, q_{0}, q_12
  out = out.replace(/([A-Za-z])_\{(\d+)\}/g, (_, base: string, digits: string) => `${base}${toSubscript(digits)}`);
  out = out.replace(/([A-Za-z])_(\d+)/g, (_, base: string, digits: string) => `${base}${toSubscript(digits)}`);

  // Estrella de Kleene / más: {a, b}^* -> {a, b}*, a^+ -> a⁺
  out = out.replace(/([A-Za-z)\]}])\^\{\*\}/g, '$1*');
  out = out.replace(/([A-Za-z)\]}])\^\*/g, '$1*');

  // Superíndices comunes: a^n, a^{2}, (^n)^n
  out = out.replace(
    /([A-Za-z([\]}])\^\{([0-9nkmi+-]+)\}/g,
    (_, base: string, exp: string) => `${base}${toSuperscript(exp)}`,
  );
  out = out.replace(
    /([A-Za-z([\]}])\^([0-9nkmi])/g,
    (_, base: string, exp: string) => `${base}${toSuperscript(exp)}`,
  );

  // Eliminar delimitadores LaTeX ($$...$$, \[...\], \(...\), $...$)
  out = out.replace(/\$\$([\s\S]*?)\$\$/g, '$1');
  out = out.replace(/\\\[([\s\S]*?)\\\]/g, '$1');
  out = out.replace(/\\\(([\s\S]*?)\\\)/g, '$1');
  out = out.replace(/\$([^\s$][^$\n]*?[^\s$]|[^\s$])\$/g, '$1');

  return out;
}

/**
 * Normaliza notación formal y evita que aparezca cualquier término interno,
 * proveedor o identificador de infraestructura en la interfaz visible.
 */
export function sanitizeTutorMessage(raw: string): string {
  const mathCleaned = normalizeMathNotation(raw);
  const formatted = formatFormalNotation(mathCleaned);
  return formatted
    .replace(/@grammalab\/formal-engine/gi, 'el analizador formal')
    .replace(/\bFALLBACK_DETERMINISTIC\b/gi, 'análisis formal')
    .replace(/\b(Gemini|Groq|Google AI Studio|Llama|PostgreSQL|Prisma|Render|Vercel)\b/gi, 'el sistema')
    .replace(/\b(pdaConfig|sessionKey)\b/gi, 'la configuración interna')
    .replace(/\bcold[\s-]*start\b/gi, 'inicio del servicio')
    .replace(/\b(Subfase|Módulo|Modulo)\s*\d+(?:\.\d+)?\b/gi, 'esta sección')
    .replace(/\bUNAH\b|\bISC[\s-]*312\b/gi, 'el laboratorio')
    .replace(/\s*\(`?(?:accepted|isCorrect)=(?:true|false)`?\)/gi, '')
    .replace(/\s*\(#\d+\)/g, '')
    .replace(/[ \t]+\n/g, '\n')
    .trim();
}

function isValidPdaConfig(value: unknown): value is PDA {
  if (!value || typeof value !== 'object') return false;
  const pda = value as Record<string, unknown>;
  return (
    Array.isArray(pda.states) &&
    Array.isArray(pda.inputAlphabet) &&
    Array.isArray(pda.stackAlphabet) &&
    typeof pda.start === 'string' &&
    typeof pda.initialStack === 'string' &&
    Array.isArray(pda.accepting) &&
    (pda.acceptBy === 'FINAL_STATE' || pda.acceptBy === 'EMPTY_STACK') &&
    Array.isArray(pda.transitions)
  );
}

function toFormalGrammar(def: StoredGrammarDefinition): { grammar: Grammar; pda?: PDA } {
  return {
    grammar: {
      nonTerminals: [...def.nonTerminals],
      terminals: [...def.terminals],
      startSymbol: def.startSymbol,
      productions: def.productions.map((p) => ({ left: p.left, right: [...p.right] })),
    },
    pda: isValidPdaConfig(def.pdaConfig) ? def.pdaConfig : undefined,
  };
}

export interface RequestHintParams {
  exerciseId?: string;
  attemptId?: string | null;
  grammarId?: string;
  grammar: StoredGrammarDefinition;
  mode?: ExerciseMode;
  input?: string;
  userAttempt?: unknown;
  level: 1 | 2 | 3;
  isAuthenticated: boolean;
  sessionKey: string;
}

export interface RequestExplainParams {
  exerciseId?: string;
  attemptId?: string | null;
  grammarId?: string;
  grammar: StoredGrammarDefinition;
  mode?: ExerciseMode;
  input?: string;
  engine?: SimulationEngine;
  diagnostic?: Record<string, unknown>;
  trace?: Record<string, unknown>[];
  isAuthenticated: boolean;
  sessionKey: string;
}

export interface RequestChatParams {
  message: string;
  history: ChatTurn[];
  exerciseId?: string;
  attemptId?: string | null;
  grammarId?: string;
  grammar: StoredGrammarDefinition;
  mode?: ExerciseMode;
  input?: string;
  diagnostic?: Record<string, unknown>;
  isAuthenticated: boolean;
  sessionKey: string;
}

function buildLocalDeterministicHint(
  level: 1 | 2 | 3,
  def: StoredGrammarDefinition,
  mode?: ExerciseMode,
  input?: string,
): string {
  const { grammar, pda } = toFormalGrammar(def);
  const validation = validateAndClassifyGrammar(grammar);
  const diag =
    input !== undefined && validation.isValid ? diagnoseString(grammar, input, { pda }) : null;

  if (level === 1) {
    if (mode === 'CLASSIFICATION') {
      return (
        'Observa el lado derecho de cada producción: una gramática regular solo permite un no terminal en un único extremo de la regla (siempre a la derecha o siempre a la izquierda). ' +
        '¿Alguna producción encierra un no terminal entre dos terminales o mezcla ambas direcciones?'
      );
    }
    if (validation.chomskyType === 'CONTEXT_FREE' || diag?.engine === 'PDA') {
      return (
        'Este lenguaje necesita memoria de pila para recordar símbolos pendientes por cerrar. ' +
        'Verifica si cada símbolo de apertura tiene su cierre correspondiente en el orden exacto sin dejar elementos pendientes.'
      );
    }
    return (
      'En un lenguaje regular basta recordar en qué estado finito se encuentra el autómata tras leer cada símbolo. ' +
      'Recorre la cadena de izquierda a derecha y observa qué condición debe cumplirse justo al terminar.'
    );
  }

  if (level === 2) {
    if (mode === 'CLASSIFICATION') {
      if (validation.nonRegularProductions.length > 0) {
        const first = validation.nonRegularProductions[0];
        return (
          `Inspecciona con detalle la regla \`${first.rule}\`. ` +
          `Observa la posición del no terminal respecto a los terminales (${first.reason}) y compárala con la forma lineal estricta.`
        );
      }
      return (
        'Revisa una por una todas las producciones y comprueba si en cada regla el no terminal aparece siempre en el mismo extremo (o no aparece).'
      );
    }

    if (diag && !diag.accepted) {
      if (diag.halt === 'STACK_NOT_EMPTY') {
        return (
          `Sigue la pila hasta el final de la entrada: aún quedan ${diag.residualStack?.length ?? 'algunos'} símbolo(s) sin cerrar (${diag.residualStack?.join(' ') || 'pendientes'}). ` +
          '¿Qué símbolos harían falta al final para vaciar la pila?'
        );
      }
      if (diag.halt === 'STACK_UNDERFLOW') {
        return (
          `Detente en la posición ${diag.failureIndex} al leer "${diag.failureSymbol ?? ''}". ` +
          'En ese instante la pila ya está vacía y aparece un cierre sin apertura previa.'
        );
      }
      if (diag.halt === 'NON_ACCEPTING_STATE') {
        return (
          `El recorrido termina en el estado ${diag.failureState ?? 'actual'}, que no es de aceptación. ` +
          'Comprueba qué último sufijo o transición falta para llegar a un estado final.'
        );
      }
      if (diag.halt === 'NO_TRANSITION') {
        return (
          `Observa la posición ${diag.failureIndex} al leer "${diag.failureSymbol ?? ''}" desde ${diag.failureState ?? 'el estado actual'}: allí no existe transición válida.`
        );
      }
    }

    return (
      `Parte desde el símbolo inicial ${grammar.startSymbol} y sigue cada transición símbolo por símbolo hasta el final de la cadena.`
    );
  }

  // Nivel 3: explicación guiada paso a paso
  const lines: string[] = ['Guía paso a paso:'];
  if (mode === 'CLASSIFICATION' && validation.chomskyType) {
    lines.push(
      validation.chomskyType === 'REGULAR'
        ? `La gramática es Tipo 3 (Regular, ${
            validation.regularLinearity === 'LEFT_LINEAR' ? 'lineal izquierda' : 'lineal derecha'
          }), porque ninguna regla coloca no terminales en el interior ni mezcla direcciones.`
        : `La gramática es Tipo 2 (Libre de Contexto) porque rompe la regularidad en: ${validation.nonRegularProductions
            .map((p) => `\`${p.rule}\` (${p.reason})`)
            .join('; ')}.`,
    );
  }
  if (diag) {
    lines.push(diag.summary);
    if (diag.minimalCorrection) {
      lines.push(
        `Corrección mínima válida: \`${diag.minimalCorrection.text || 'ε'}\` (${diag.minimalCorrection.explanation}).`,
      );
    }
  }
  return sanitizeTutorMessage(lines.join('\n\n'));
}

function buildLocalDeterministicExplain(
  def: StoredGrammarDefinition,
  mode?: ExerciseMode,
  input?: string,
  rawDiagnostic?: Record<string, unknown>,
): string {
  const { grammar, pda } = toFormalGrammar(def);
  const validation = validateAndClassifyGrammar(grammar);
  const prodSummary = grammar.productions
    .map((p) => `${p.left} → ${p.right.length === 0 ? 'ε' : p.right.join('')}`)
    .join('  |  ');
  const diag: DiagnosticResult | null =
    input !== undefined && validation.isValid ? diagnoseString(grammar, input, { pda }) : null;

  if (diag) {
    const lines = [
      `Análisis formal: ${diag.summary}`,
      ...diag.details.map((d) => `• ${d}`),
      `• Reglas de la gramática: ${prodSummary}`,
    ];
    if (diag.minimalCorrection) {
      lines.push(
        `• Corrección mínima sugerida: \`${diag.minimalCorrection.text || 'ε'}\` (${diag.minimalCorrection.explanation}).`,
      );
    }
    return sanitizeTutorMessage(lines.join('\n'));
  }

  if (rawDiagnostic && typeof rawDiagnostic.summary === 'string') {
    const details = Array.isArray(rawDiagnostic.details)
      ? rawDiagnostic.details
          .filter((item): item is string => typeof item === 'string')
          .map((item) => `• ${item}`)
      : [];
    return sanitizeTutorMessage(
      [
        `Análisis formal: ${rawDiagnostic.summary}`,
        ...details,
        `• Reglas activas: ${prodSummary}`,
      ].join('\n'),
    );
  }

  const guideLines = [
    `Guía de este ejercicio:`,
    `• Alfabeto Σ = {${grammar.terminals.join(', ')}}, símbolo inicial ${grammar.startSymbol} y producciones: ${prodSummary}.`,
  ];

  if (mode === 'CLASSIFICATION') {
    guideLines.push(
      '• Para clasificar la gramática, revisa el lado derecho de cada producción: solo es regular si aparece a lo sumo un no terminal ubicado siempre en el mismo extremo (izquierdo o derecho).',
      '• Si hay un no terminal rodeado de terminales o varios no terminales en una misma regla, requiere memoria de pila.',
    );
  } else if (validation.chomskyType === 'REGULAR') {
    guideLines.push(
      '• Lenguaje regular: sigue las transiciones desde el símbolo inicial leyendo símbolo por símbolo hasta verificar si la cadena cumple la condición de aceptación.',
    );
  } else {
    guideLines.push(
      '• Lenguaje libre de contexto: deriva desde el símbolo inicial o empareja cada símbolo de apertura con su cierre correspondiente usando una pila.',
    );
  }

  return sanitizeTutorMessage(guideLines.join('\n'));
}

function buildLocalDeterministicChat(
  userMessage: string,
  def: StoredGrammarDefinition,
  mode?: ExerciseMode,
  input?: string,
): string {
  const { grammar, pda } = toFormalGrammar(def);
  const validation = validateAndClassifyGrammar(grammar);
  const q = userMessage.toLowerCase();

  if (mode !== 'CLASSIFICATION' && input !== undefined && validation.isValid) {
    const diag = diagnoseString(grammar, input, { pda });
    if (q.includes('pila') || q.includes('afd') || q.includes('estado') || q.includes('por qué')) {
      return sanitizeTutorMessage(
        `${diag.summary}\n\n${
          validation.chomskyType === 'REGULAR'
            ? 'Como es un lenguaje regular, un autómata finito solo recuerda un conjunto finito de estados sin pila auxiliar.'
            : 'Al ser un lenguaje libre de contexto, se requiere una pila para controlar símbolos pendientes de emparejar.'
        }`,
      );
    }
  }

  if (mode === 'CLASSIFICATION') {
    return sanitizeTutorMessage(
      'Para clasificar cualquier gramática, revisa el lado derecho de cada regla: si todas tienen a lo sumo un no terminal siempre en el mismo extremo (derecho o izquierdo), es Tipo 3 (Regular); si algún no terminal queda entre terminales o aparecen varios en una regla, es Tipo 2 (Libre de Contexto).',
    );
  }

  return sanitizeTutorMessage(
    'Puedes probar una pista progresiva de Nivel 1, 2 o 3 arriba, o abrir la cadena en el simulador para recorrer cada paso sobre la cinta y la pila.',
  );
}

export async function requestTutorHint(params: RequestHintParams): Promise<TutorResponse> {
  const body: Record<string, unknown> = {
    level: params.level,
  };
  if (isUuid(params.exerciseId)) {
    body.exerciseId = params.exerciseId;
  } else {
    if (isUuid(params.grammarId)) body.grammarId = params.grammarId;
    body.grammar = sanitizeGrammarForDto(params.grammar);
  }
  if (isUuid(params.attemptId)) body.attemptId = params.attemptId;
  if (params.input !== undefined) body.input = params.input;
  if (params.userAttempt !== undefined) body.userAttempt = params.userAttempt;
  if (!params.isAuthenticated && params.sessionKey) body.sessionKey = params.sessionKey;

  try {
    const res = await apiRequest<RawAssistantApiResponse>('/assistant/hint', {
      method: 'POST',
      body,
      timeoutMs: 25_000,
    });
    return {
      interactionId: res.interactionId,
      interactionType: res.interactionType,
      message: sanitizeTutorMessage(res.message),
      isDirectFormalGuide: res.provider === 'FALLBACK_DETERMINISTIC',
    };
  } catch (err) {
    if (err instanceof ApiError && err.isNetworkError) {
      return {
        interactionId: null,
        interactionType:
          params.level === 1 ? 'HINT_L1' : params.level === 2 ? 'HINT_L2' : 'HINT_L3',
        message: buildLocalDeterministicHint(params.level, params.grammar, params.mode, params.input),
        isDirectFormalGuide: true,
      };
    }
    throw err;
  }
}

export async function requestTutorExplain(params: RequestExplainParams): Promise<TutorResponse> {
  const body: Record<string, unknown> = {};
  if (isUuid(params.exerciseId)) {
    body.exerciseId = params.exerciseId;
  } else {
    if (isUuid(params.grammarId)) body.grammarId = params.grammarId;
    body.grammar = sanitizeGrammarForDto(params.grammar);
  }
  if (isUuid(params.attemptId)) body.attemptId = params.attemptId;
  if (params.input !== undefined) body.input = params.input;
  if (params.engine) body.engine = params.engine;
  if (params.diagnostic) body.diagnostic = params.diagnostic;
  if (params.trace) body.trace = params.trace;
  if (!params.isAuthenticated && params.sessionKey) body.sessionKey = params.sessionKey;

  try {
    const res = await apiRequest<RawAssistantApiResponse>('/assistant/explain', {
      method: 'POST',
      body,
      timeoutMs: 25_000,
    });
    return {
      interactionId: res.interactionId,
      interactionType: res.interactionType,
      message: sanitizeTutorMessage(res.message),
      isDirectFormalGuide: res.provider === 'FALLBACK_DETERMINISTIC',
    };
  } catch (err) {
    if (err instanceof ApiError && err.isNetworkError) {
      return {
        interactionId: null,
        interactionType: 'EXPLAIN_ERROR',
        message: buildLocalDeterministicExplain(
          params.grammar,
          params.mode,
          params.input,
          params.diagnostic,
        ),
        isDirectFormalGuide: true,
      };
    }
    throw err;
  }
}

export async function requestTutorChat(params: RequestChatParams): Promise<TutorResponse> {
  const trimmedHistory = params.history.slice(-MAX_CHAT_MESSAGES_PER_EXERCISE).map((turn) => ({
    role: turn.role,
    content: turn.content.slice(0, 1500),
  }));

  const body: Record<string, unknown> = {
    message: params.message.trim().slice(0, 1000),
    history: trimmedHistory,
  };
  if (isUuid(params.exerciseId)) {
    body.exerciseId = params.exerciseId;
  } else {
    if (isUuid(params.grammarId)) body.grammarId = params.grammarId;
    body.grammar = sanitizeGrammarForDto(params.grammar);
  }
  if (isUuid(params.attemptId)) body.attemptId = params.attemptId;
  if (params.input !== undefined) body.input = params.input;
  if (params.diagnostic) body.diagnostic = params.diagnostic;
  if (!params.isAuthenticated && params.sessionKey) body.sessionKey = params.sessionKey;

  try {
    const res = await apiRequest<RawAssistantApiResponse>('/assistant/chat', {
      method: 'POST',
      body,
      timeoutMs: 25_000,
    });
    return {
      interactionId: res.interactionId,
      interactionType: res.interactionType,
      message: sanitizeTutorMessage(res.message),
      isDirectFormalGuide: res.provider === 'FALLBACK_DETERMINISTIC',
    };
  } catch (err) {
    if (err instanceof ApiError && err.isNetworkError) {
      return {
        interactionId: null,
        interactionType: 'CHAT',
        message: buildLocalDeterministicChat(
          params.message,
          params.grammar,
          params.mode,
          params.input,
        ),
        isDirectFormalGuide: true,
      };
    }
    throw err;
  }
}
