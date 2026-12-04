import type { GrammarType, RegularLinearity } from './index';
import type { HaltReason, PDA, SimulationEngine, SimulationResult } from './automata';

// ---------------------------------------------------------------------------
// Diagnóstico formal, contraejemplos y correcciones mínimas (Subfase 2.3)
// ---------------------------------------------------------------------------

/** Sugerencia determinista de corrección mínima válida para una cadena rechazada. */
export interface MinimalCorrectionSuggestion {
  /** Símbolos de la cadena corregida. */
  symbols: string[];
  /** Cadena corregida legible ("" para ε). */
  text: string;
  /** Distancia de edición (inserciones, eliminaciones, sustituciones) respecto a la entrada. */
  distance: number;
  /** Descripción breve en español del cambio aplicado. */
  explanation: string;
}

/** Contraejemplo o testigo concreto del lenguaje. */
export interface Counterexample {
  /** Símbolos de la cadena testigo. */
  symbols: string[];
  /** Cadena legible ("" para ε). */
  text: string;
  /** true si pertenece al lenguaje; false si es rechazada. */
  accepted: boolean;
  /** Explicación en español. */
  reason: string;
}

/** Diagnóstico formal completo producido a partir de una simulación determinista. */
export interface DiagnosticResult {
  engine: SimulationEngine;
  input: string[];
  inputText: string;
  accepted: boolean;
  halt: HaltReason;
  /** Índice del símbolo donde ocurrió el rechazo (null si fue aceptada). */
  failureIndex: number | null;
  /** Símbolo problemático en `failureIndex` (null si falló al final o si fue aceptada). */
  failureSymbol: string | null;
  /** Estado del autómata al fallar (null en CYK o si fue aceptada). */
  failureState: string | null;
  /** Solo PDA: símbolos residuales en la pila (sin el símbolo de fondo). */
  residualStack?: string[];
  /** Resumen claro en español de la causa exacta del veredicto. */
  summary: string;
  /** Detalles pedagógicos complementarios en español. */
  details: string[];
  /** Corrección mínima válida sugerida (null si ya es válida o no se halló). */
  minimalCorrection: MinimalCorrectionSuggestion | null;
  /** Contraejemplo o testigo contrastante en el lenguaje. */
  counterexample: Counterexample | null;
  /** Traza completa de simulación asociada. */
  simulation: SimulationResult;
}

// ---------------------------------------------------------------------------
// Generador de cadenas y ejercicios (Subfase 2.3)
// ---------------------------------------------------------------------------

export type ExerciseMode = 'MEMBERSHIP' | 'CLASSIFICATION' | 'CORRECTION';
export type ExerciseDifficulty = 'BASIC' | 'INTERMEDIATE' | 'CHALLENGE';

export interface GenerateStringsOptions {
  /** Longitud máxima de cadenas válidas a generar (default 6). */
  maxLength?: number;
  /** Cantidad máxima de cadenas válidas (default 8). */
  validCount?: number;
  /** Cantidad máxima de cadenas near-miss / inválidas (default 8). */
  nearMissCount?: number;
  /** Incluir ε si pertenece al lenguaje (default true). */
  includeEmpty?: boolean;
  /** Tope determinista de expansiones/pasos (default MAX_STEPS). */
  maxSteps?: number;
  /** Semilla numérica opcional para selección determinista. */
  seed?: number;
  /** PDA opcional (ej. `pdaConfig`) para consistencia con la plantilla. */
  pda?: PDA;
}

export interface GeneratedStringSet {
  valid: string[];
  nearMiss: string[];
}

export interface ClassificationJustificationOption {
  id: string;
  text: string;
}

export type ExercisePayload =
  | { input: string }
  | { candidates: string[] }
  | { options: GrammarType[]; justifications?: ClassificationJustificationOption[] };

export type ExerciseExpected =
  | { accepted: boolean }
  | { validStrings: string[] }
  | { chomskyType: GrammarType; justificationId?: string; regularLinearity?: RegularLinearity }
  | { exampleCorrection: string };

export interface GeneratedExerciseSpec {
  mode: ExerciseMode;
  difficulty: ExerciseDifficulty;
  prompt: string;
  payloadJson: ExercisePayload;
  expectedJson: ExerciseExpected;
}
