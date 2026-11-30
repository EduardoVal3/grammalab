// TODO(integracion): reemplazar los tipos de gramática y validación por imports
// desde '@grammalab/formal-engine' cuando la Subfase 1.2 esté fusionada en desarrollo.

export type GrammarType = 'REGULAR' | 'CONTEXT_FREE';

export type RegularLinearity = 'RIGHT_LINEAR' | 'LEFT_LINEAR' | null;

export interface Production {
  left: string;
  /** Lista de símbolos del lado derecho; arreglo vacío representa la cadena vacía (ε). */
  right: string[];
}

export interface GrammarDefinition {
  nonTerminals: string[];
  terminals: string[];
  startSymbol: string;
  productions: Production[];
}

export interface GrammarRecord {
  id: string;
  title: string;
  description?: string | null;
  type: GrammarType;
  definitionJson: GrammarDefinition;
  isTemplate: boolean;
  isPublic: boolean;
  ownerId?: string | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface SaveGrammarInput {
  title: string;
  description?: string;
  type: GrammarType;
  definitionJson: GrammarDefinition;
  isPublic: boolean;
}

export interface NonRegularProductionDetail {
  index: number;
  rule: string;
  reason: string;
}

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

export interface GrammarJsonExport {
  title: string;
  description?: string;
  type: GrammarType;
  definitionJson: GrammarDefinition;
}
