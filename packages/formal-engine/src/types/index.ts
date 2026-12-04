/** Tipo de gramática según la Jerarquía de Chomsky (solo Tipo 3 y Tipo 2 están en alcance). */
export type GrammarType = 'REGULAR' | 'CONTEXT_FREE';

/** Forma de una gramática regular; null cuando no es regular. */
export type RegularLinearity = 'RIGHT_LINEAR' | 'LEFT_LINEAR' | null;

/** Regla de producción A -> α. */
export interface Production {
  /** No terminal del lado izquierdo. */
  left: string;
  /** Símbolos del lado derecho, en orden. Arreglo vacío = ε (cadena vacía). */
  right: string[];
}

/** Gramática formal G = (V, Σ, P, S). */
export interface Grammar {
  /** V: no terminales. */
  nonTerminals: string[];
  /** Σ: terminales. */
  terminals: string[];
  /** S: símbolo inicial (debe pertenecer a V). */
  startSymbol: string;
  /** P: producciones. */
  productions: Production[];
}

/** Producción que impide que la gramática sea regular. */
export interface NonRegularProductionDetail {
  /** Posición de la producción dentro de `productions`. */
  index: number;
  /** Regla en texto, ej. "S -> ( S )". */
  rule: string;
  /** Motivo en español. */
  reason: string;
}

/** Resultado del validador y clasificador. */
export interface GrammarValidationResult {
  isValid: boolean;
  chomskyType: GrammarType | null;
  regularLinearity: RegularLinearity;
  errors: string[];
  warnings: string[];
  unreachableSymbols: string[];
  unproductiveSymbols: string[];
  nonRegularProductions: NonRegularProductionDetail[];
}
export * from './automata';
export * from './diagnostics';
