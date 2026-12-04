import type { Grammar, GrammarType, PDA } from '@grammalab/formal-engine';

export type {
  Grammar as GrammarDefinition,
  GrammarType,
  GrammarValidationResult,
  NonRegularProductionDetail,
  PDA,
  Production,
  RegularLinearity,
} from '@grammalab/formal-engine';

export type StoredGrammarDefinition = Grammar & { pdaConfig?: PDA };

export interface GrammarRecord {
  id: string;
  title: string;
  description?: string | null;
  type: GrammarType;
  definitionJson: StoredGrammarDefinition;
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
  definitionJson: Grammar;
  isPublic: boolean;
}

export interface GrammarJsonExport {
  title: string;
  description?: string;
  type: GrammarType;
  definitionJson: Grammar;
}
