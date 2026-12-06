import {
  L2_PARENTHESES_PDA,
  type Grammar,
  type GrammarType,
  type PDA,
  type Production,
} from '@grammalab/formal-engine';
import { apiRequest } from '../../api/client';

export interface StoredGrammarDefinition extends Grammar {
  pdaConfig?: PDA;
}

export interface GrammarRecord {
  id: string;
  title: string;
  description: string | null;
  type: GrammarType;
  definitionJson: StoredGrammarDefinition;
  isTemplate: boolean;
  isPublic: boolean;
  ownerId: string | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface GrammarDraftPayload {
  title: string;
  description?: string;
  definitionJson: StoredGrammarDefinition;
  isPublic?: boolean;
}

export const OFFICIAL_GRAMMAR_RECORDS: GrammarRecord[] = [
  {
    id: 'a0000000-0000-4000-8000-000000000001',
    title: 'L₁ — Cadenas sobre {a, b} que terminan en ab',
    description: 'Lenguaje regular reconocido por un autómata finito de 3 estados.',
    type: 'REGULAR',
    isTemplate: true,
    isPublic: true,
    ownerId: null,
    definitionJson: {
      nonTerminals: ['S', 'A', 'B'],
      terminals: ['a', 'b'],
      startSymbol: 'S',
      productions: [
        { left: 'S', right: ['a', 'S'] },
        { left: 'S', right: ['b', 'S'] },
        { left: 'S', right: ['a', 'A'] },
        { left: 'A', right: ['b', 'B'] },
        { left: 'B', right: [] },
      ],
    },
  },
  {
    id: 'a0000000-0000-4000-8000-000000000002',
    title: 'L₂ — Paréntesis balanceados',
    description: 'Lenguaje libre de contexto { (ⁿ )ⁿ | n ≥ 0 }, reconocido con pila.',
    type: 'CONTEXT_FREE',
    isTemplate: true,
    isPublic: true,
    ownerId: null,
    definitionJson: {
      nonTerminals: ['S'],
      terminals: ['(', ')'],
      startSymbol: 'S',
      productions: [
        { left: 'S', right: ['(', 'S', ')'] },
        { left: 'S', right: [] },
      ],
      pdaConfig: L2_PARENTHESES_PDA,
    },
  },
  {
    id: 'a0000000-0000-4000-8000-000000000003',
    title: 'aⁿbⁿ',
    description: 'Lenguaje libre de contexto { aⁿbⁿ | n ≥ 0 }.',
    type: 'CONTEXT_FREE',
    isTemplate: true,
    isPublic: true,
    ownerId: null,
    definitionJson: {
      nonTerminals: ['S'],
      terminals: ['a', 'b'],
      startSymbol: 'S',
      productions: [
        { left: 'S', right: ['a', 'S', 'b'] },
        { left: 'S', right: [] },
      ],
    },
  },
  {
    id: 'a0000000-0000-4000-8000-000000000004',
    title: 'Identificadores (regular)',
    description: 'Una letra (l) seguida de cero o más letras o dígitos (d).',
    type: 'REGULAR',
    isTemplate: true,
    isPublic: true,
    ownerId: null,
    definitionJson: {
      nonTerminals: ['I', 'R'],
      terminals: ['l', 'd'],
      startSymbol: 'I',
      productions: [
        { left: 'I', right: ['l', 'R'] },
        { left: 'R', right: ['l', 'R'] },
        { left: 'R', right: ['d', 'R'] },
        { left: 'R', right: [] },
      ],
    },
  },
  {
    id: 'a0000000-0000-4000-8000-000000000005',
    title: 'Palíndromos simples sobre {a, b}',
    description: 'Cadenas que se leen igual de izquierda a derecha y viceversa.',
    type: 'CONTEXT_FREE',
    isTemplate: true,
    isPublic: true,
    ownerId: null,
    definitionJson: {
      nonTerminals: ['S'],
      terminals: ['a', 'b'],
      startSymbol: 'S',
      productions: [
        { left: 'S', right: ['a', 'S', 'a'] },
        { left: 'S', right: ['b', 'S', 'b'] },
        { left: 'S', right: ['a'] },
        { left: 'S', right: ['b'] },
        { left: 'S', right: [] },
      ],
    },
  },
  {
    id: 'a0000000-0000-4000-8000-000000000006',
    title: 'Expresiones aritméticas básicas',
    description: 'Suma, multiplicación y paréntesis donde n representa un número.',
    type: 'CONTEXT_FREE',
    isTemplate: true,
    isPublic: true,
    ownerId: null,
    definitionJson: {
      nonTerminals: ['E', 'T', 'F'],
      terminals: ['+', '*', '(', ')', 'n'],
      startSymbol: 'E',
      productions: [
        { left: 'E', right: ['E', '+', 'T'] },
        { left: 'E', right: ['T'] },
        { left: 'T', right: ['T', '*', 'F'] },
        { left: 'T', right: ['F'] },
        { left: 'F', right: ['(', 'E', ')'] },
        { left: 'F', right: ['n'] },
      ],
    },
  },
];

export function fetchGrammars(): Promise<GrammarRecord[]> {
  return apiRequest<GrammarRecord[]>('/grammars', { method: 'GET' });
}

export function createGrammar(payload: GrammarDraftPayload): Promise<GrammarRecord> {
  return apiRequest<GrammarRecord>('/grammars', {
    method: 'POST',
    body: payload,
  });
}

export function updateGrammar(
  id: string,
  payload: Partial<GrammarDraftPayload>,
): Promise<GrammarRecord> {
  return apiRequest<GrammarRecord>(`/grammars/${id}`, {
    method: 'PATCH',
    body: payload,
  });
}

export function deleteGrammar(id: string): Promise<void> {
  return apiRequest<void>(`/grammars/${id}`, { method: 'DELETE' });
}

/** Agrupa producciones por no terminal izquierdo: "S -> aS | bS | ε". */
export function grammarToText(grammar: Grammar): string {
  const grouped = new Map<string, string[]>();
  const order: string[] = [];

  for (const prod of grammar.productions) {
    if (!grouped.has(prod.left)) {
      grouped.set(prod.left, []);
      order.push(prod.left);
    }
    const rhs = prod.right.length === 0 ? 'ε' : prod.right.join('');
    grouped.get(prod.left)!.push(rhs);
  }

  return order.map((left) => `${left} -> ${grouped.get(left)!.join(' | ')}`).join('\n');
}

export function formatGrammarSingleLine(grammar: Grammar): string {
  return grammarToText(grammar).replace(/\n/g, ',  ');
}

export function parseSymbolList(raw: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  // Separar solo por coma o espacio para preservar ";" como terminal válido (ej. separador de sentencias).
  for (const token of raw.split(/[\s,]+/)) {
    const clean = token.trim();
    if (clean && !seen.has(clean)) {
      seen.add(clean);
      out.push(clean);
    }
  }
  return out;
}

export interface ExportedGrammarFile {
  title: string;
  description: string;
  grammar: Grammar;
}

export function serializeGrammarJson(
  title: string,
  description: string,
  grammar: Grammar,
): string {
  const payload: ExportedGrammarFile = {
    title: title.trim() || 'Gramática sin título',
    description: description.trim(),
    grammar: {
      nonTerminals: [...grammar.nonTerminals],
      terminals: [...grammar.terminals],
      startSymbol: grammar.startSymbol,
      productions: grammar.productions.map((p) => ({ left: p.left, right: [...p.right] })),
    },
  };
  return JSON.stringify(payload, null, 2);
}

function isProductionArray(value: unknown): value is Production[] {
  return (
    Array.isArray(value) &&
    value.every(
      (item) =>
        item &&
        typeof item === 'object' &&
        typeof (item as Production).left === 'string' &&
        Array.isArray((item as Production).right) &&
        (item as Production).right.every((sym) => typeof sym === 'string'),
    )
  );
}

export const MAX_IMPORTED_GRAMMAR_BYTES = 256_000;
const MAX_IMPORTED_SYMBOLS = 64;
const MAX_IMPORTED_PRODUCTIONS = 200;
const MAX_IMPORTED_RHS_LENGTH = 32;

export function parseImportedGrammarJson(rawText: string): ExportedGrammarFile {
  if (rawText.length > MAX_IMPORTED_GRAMMAR_BYTES) {
    throw new Error('El archivo excede el tamaño máximo permitido (256 KB).');
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    throw new Error('El archivo no contiene un formato JSON válido.');
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('La estructura del archivo JSON no corresponde a una gramática.');
  }

  const root = parsed as Record<string, unknown>;
  const candidate = (root.grammar ?? root.definitionJson ?? root) as Record<string, unknown>;

  if (
    !candidate ||
    typeof candidate !== 'object' ||
    Array.isArray(candidate) ||
    !Array.isArray(candidate.nonTerminals) ||
    !Array.isArray(candidate.terminals) ||
    typeof candidate.startSymbol !== 'string' ||
    !isProductionArray(candidate.productions)
  ) {
    throw new Error(
      'Faltan campos obligatorios de la gramática (no terminales, terminales, símbolo inicial o producciones).',
    );
  }

  if (
    candidate.nonTerminals.length > MAX_IMPORTED_SYMBOLS ||
    candidate.terminals.length > MAX_IMPORTED_SYMBOLS ||
    candidate.productions.length > MAX_IMPORTED_PRODUCTIONS
  ) {
    throw new Error('La gramática importada supera el límite permitido de símbolos o producciones.');
  }

  const nonTerminals = candidate.nonTerminals
    .map((s) => String(s).trim())
    .filter(Boolean);
  const terminals = candidate.terminals
    .map((s) => String(s).trim())
    .filter(Boolean);
  const startSymbol = candidate.startSymbol.trim();
  if (!startSymbol) {
    throw new Error('El símbolo inicial de la gramática no puede estar vacío.');
  }

  const productions = candidate.productions.map((p) => {
    if (p.right.length > MAX_IMPORTED_RHS_LENGTH || !p.left.trim()) {
      throw new Error('Una producción importada supera la longitud permitida o tiene cabecera vacía.');
    }
    return {
      left: p.left.trim(),
      right: p.right.map((sym) => sym.trim()).filter(Boolean),
    };
  });

  return {
    title:
      typeof root.title === 'string' && root.title.trim().length > 0
        ? root.title.trim().slice(0, 120)
        : 'Gramática importada',
    description:
      typeof root.description === 'string' ? root.description.trim().slice(0, 500) : '',
    grammar: {
      nonTerminals,
      terminals,
      startSymbol,
      productions,
    },
  };
}
