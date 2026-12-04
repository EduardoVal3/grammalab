import type { Grammar, GrammarType } from '@grammalab/formal-engine';

export type {
  Grammar as GrammarDefinition,
  GrammarType,
  GrammarValidationResult,
  NonRegularProductionDetail,
  Production,
  RegularLinearity,
} from '@grammalab/formal-engine';

export interface GrammarRecord {
  id: string;
  title: string;
  description?: string | null;
  type: GrammarType;
  definitionJson: Grammar;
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
