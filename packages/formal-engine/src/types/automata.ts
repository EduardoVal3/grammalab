/** Tope determinista de pasos por simulación (rules.md §2.2). */
export const MAX_STEPS = 500;
/** Tope de configuraciones exploradas al buscar un camino en un PDA no determinista. */
export const MAX_CONFIGURATIONS = 20000;
/** Longitud máxima de entrada para CYK (el algoritmo es O(n³·|P|)). */
export const MAX_CYK_INPUT = 100;

// ---------------------------------------------------------------------------
// Autómatas finitos
// ---------------------------------------------------------------------------

/** Transición de AFN; `symbol: null` es una transición ε. */
export interface NFATransition {
  from: string;
  symbol: string | null;
  to: string;
}

/** AFN-ε. */
export interface NFA {
  states: string[];
  alphabet: string[];
  start: string;
  accepting: string[];
  transitions: NFATransition[];
}

/** Transición de AFD (siempre consume un símbolo). */
export interface DFATransition {
  from: string;
  symbol: string;
  to: string;
}

/**
 * AFD (posiblemente parcial: si falta una transición, la cadena se rechaza en ese punto).
 * `subsets` indica qué estados del AFN representa cada estado (solo si viene de subconjuntos).
 */
export interface DFA {
  states: string[];
  alphabet: string[];
  start: string;
  accepting: string[];
  transitions: DFATransition[];
  subsets?: Record<string, string[]>;
}

// ---------------------------------------------------------------------------
// Autómata con pila
// ---------------------------------------------------------------------------

/**
 * Transición de PDA: δ(from, input, pop) = (to, push).
 * - `input: null`  → transición ε (no consume entrada).
 * - `pop: null`    → no exige ni desapila nada del tope.
 * - `push`         → símbolos a apilar; el ÚLTIMO del arreglo queda en el tope. `[]` = no apila.
 */
export interface PDATransition {
  from: string;
  input: string | null;
  pop: string | null;
  push: string[];
  to: string;
}

export type PDAAcceptance = 'FINAL_STATE' | 'EMPTY_STACK';

/** PDA. Es el formato de `pdaConfig` dentro de `definitionJson`. */
export interface PDA {
  states: string[];
  inputAlphabet: string[];
  stackAlphabet: string[];
  start: string;
  /** Símbolo inicial de la pila (ej. "Z"). */
  initialStack: string;
  accepting: string[];
  /** FINAL_STATE: acepta en estado final con toda la entrada consumida. EMPTY_STACK: acepta con la pila vacía. */
  acceptBy: PDAAcceptance;
  transitions: PDATransition[];
}

export type StackOperation = 'push' | 'pop' | 'replace' | 'noop';

// ---------------------------------------------------------------------------
// Trazas de simulación (contrato para visualizador, API, diagnóstico e IA)
// ---------------------------------------------------------------------------

export type SimulationEngine = 'DFA' | 'PDA' | 'CYK';

export type HaltReason =
  | 'ACCEPTED'
  | 'INVALID_SYMBOL' // la entrada contiene un símbolo fuera del alfabeto
  | 'NO_TRANSITION' // no existe transición para el símbolo leído
  | 'NON_ACCEPTING_STATE' // se consumió la entrada pero el estado no es final
  | 'STACK_UNDERFLOW' // se intentó cerrar sin apertura (solo queda el fondo de pila)
  | 'STACK_NOT_EMPTY' // se consumió la entrada pero quedaron símbolos en la pila
  | 'NOT_DERIVABLE' // CYK: S no está en la celda superior
  | 'MAX_STEPS'; // se alcanzó el tope de seguridad

/** Una configuración instantánea dentro de la traza. */
export interface SimulationStep {
  /** Número de paso (0 = configuración inicial). */
  step: number;
  /** Estado actual tras aplicar el paso. */
  state: string;
  /** Cantidad de símbolos de entrada consumidos tras el paso. */
  position: number;
  /** Símbolo leído en este paso (null en el paso inicial o en movimientos ε). */
  symbol: string | null;
  /** Transición aplicada en texto (ej. "δ(q0, a) = q1"). */
  transition: string | null;
  /** Solo PDA: contenido de la pila tras el paso (el último elemento es el tope). */
  stack?: string[];
  /** Solo PDA: operación sobre la pila. */
  stackOperation?: StackOperation;
  /** Explicación breve en español. */
  description: string;
}

/** Punto exacto de fallo de una cadena rechazada. */
export interface SimulationFailure {
  reason: Exclude<HaltReason, 'ACCEPTED'>;
  /** Índice del símbolo de entrada donde se detectó el fallo (= input.length si fue al final). */
  position: number;
  /** Símbolo en esa posición (null si fue al final de la entrada). */
  symbol: string | null;
  state: string | null;
  /** Solo PDA: pila residual. */
  stack?: string[];
  message: string;
}

export interface SimulationResult {
  engine: SimulationEngine;
  /** Entrada ya tokenizada. */
  input: string[];
  accepted: boolean;
  halt: HaltReason;
  steps: SimulationStep[];
  failure: SimulationFailure | null;
}

// ---------------------------------------------------------------------------
// Grafo para React Flow (AFD / AFN)
// ---------------------------------------------------------------------------

export interface AutomatonGraphNode {
  id: string;
  label: string;
  isStart: boolean;
  isAccepting: boolean;
}

export interface AutomatonGraphEdge {
  id: string;
  source: string;
  target: string;
  /** Símbolos agrupados, ej. "a, b". */
  label: string;
  symbols: string[];
}

export interface AutomatonGraph {
  nodes: AutomatonGraphNode[];
  edges: AutomatonGraphEdge[];
}

// ---------------------------------------------------------------------------
// FNC / CYK
// ---------------------------------------------------------------------------

/** Nodo del árbol de derivación. Las hojas (terminales o ε) no tienen hijos. */
export interface DerivationNode {
  symbol: string;
  children: DerivationNode[];
}

export interface CYKResult extends SimulationResult {
  engine: 'CYK';
  /**
   * Tabla triangular: `table[len - 1][i]` = no terminales (de la FNC) que derivan
   * la subcadena de longitud `len` que empieza en `i`.
   */
  table: string[][][];
  /** Árbol de derivación (solo si fue aceptada), con los auxiliares de la FNC eliminados. */
  tree: DerivationNode | null;
}
