import {
  L2_PARENTHESES_PDA,
  automatonToGraph,
  cykParse,
  generateStringSet,
  grammarToDFA,
  grammarToPDA,
  simulateDFA,
  simulateGrammarPDA,
  simulatePDA,
  validateAndClassifyGrammar,
} from '@grammalab/formal-engine';
import type {
  AutomatonGraph,
  CYKResult,
  DFA,
  Grammar,
  GrammarValidationResult,
  HaltReason,
  PDA,
  SimulationEngine,
  SimulationResult,
  SimulationStep,
  StackOperation,
} from '@grammalab/formal-engine';
import type { GrammarRecord, StoredGrammarDefinition } from '../grammars/types';

export interface SuggestedInput {
  label: string;
  value: string;
  hint: 'valid' | 'invalid';
}

export interface SimulatorLocationState {
  grammarId?: string;
  grammar?: StoredGrammarDefinition;
  title?: string;
  description?: string;
  input?: string;
  engine?: SimulationEngine;
}

export type SimulatorRunOutput =
  | {
      ok: false;
      engine: SimulationEngine;
      validation: GrammarValidationResult;
      error: string;
    }
  | {
      ok: true;
      engine: 'DFA';
      validation: GrammarValidationResult;
      result: SimulationResult;
      dfa: DFA;
      graph: AutomatonGraph;
    }
  | {
      ok: true;
      engine: 'PDA';
      validation: GrammarValidationResult;
      result: SimulationResult;
      pda: PDA;
      usesCanonicalPda: boolean;
    }
  | {
      ok: true;
      engine: 'CYK';
      validation: GrammarValidationResult;
      result: CYKResult;
    };

export const HALT_REASON_LABELS: Record<HaltReason, string> = {
  ACCEPTED: 'Cadena aceptada',
  INVALID_SYMBOL: 'Símbolo fuera del alfabeto',
  NO_TRANSITION: 'Sin transición aplicable',
  NON_ACCEPTING_STATE: 'Estado final no aceptador',
  STACK_UNDERFLOW: 'Subdesbordamiento de pila',
  STACK_NOT_EMPTY: 'Pila no vacía al terminar',
  NOT_DERIVABLE: 'No derivable por la gramática',
  MAX_STEPS: 'Tope de pasos alcanzado',
};

export const STACK_OPERATION_META: Record<
  StackOperation,
  { label: string; shortLabel: string; badgeClass: string }
> = {
  push: {
    label: 'Apilar (push)',
    shortLabel: 'push',
    badgeClass: 'border-emerald-200 bg-emerald-50 text-emerald-800',
  },
  pop: {
    label: 'Desapilar (pop)',
    shortLabel: 'pop',
    badgeClass: 'border-rose-200 bg-rose-50 text-rose-800',
  },
  replace: {
    label: 'Reemplazar tope (replace)',
    shortLabel: 'replace',
    badgeClass: 'border-amber-200 bg-amber-50 text-amber-800',
  },
  noop: {
    label: 'Sin cambio (noop)',
    shortLabel: 'noop',
    badgeClass: 'border-slate-200 bg-slate-100 text-slate-700',
  },
};

export const BUILTIN_FALLBACK_GRAMMARS: GrammarRecord[] = [
  {
    id: 'local-l1',
    title: 'L1 — Cadenas sobre {a, b} que terminan en ab',
    description: 'Lenguaje regular reconocido por un AFD de 3 estados.',
    type: 'REGULAR',
    isTemplate: true,
    isPublic: true,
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
    id: 'local-l2',
    title: 'L2 — Paréntesis balanceados',
    description: 'Lenguaje libre de contexto { (^n )^n | n ≥ 0 }, reconocido por un PDA.',
    type: 'CONTEXT_FREE',
    isTemplate: true,
    isPublic: true,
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
];

export function extractPdaConfig(value: unknown): PDA | undefined {
  if (!value || typeof value !== 'object') return undefined;
  const candidate =
    'pdaConfig' in value
      ? (value as { pdaConfig?: unknown }).pdaConfig
      : value;
  if (!candidate || typeof candidate !== 'object') return undefined;
  const pda = candidate as Record<string, unknown>;
  if (
    Array.isArray(pda.states) &&
    Array.isArray(pda.inputAlphabet) &&
    Array.isArray(pda.stackAlphabet) &&
    typeof pda.start === 'string' &&
    typeof pda.initialStack === 'string' &&
    Array.isArray(pda.accepting) &&
    (pda.acceptBy === 'FINAL_STATE' || pda.acceptBy === 'EMPTY_STACK') &&
    Array.isArray(pda.transitions)
  ) {
    return candidate as PDA;
  }
  return undefined;
}

export function toPureGrammar(definition: StoredGrammarDefinition): Grammar {
  return {
    nonTerminals: [...definition.nonTerminals],
    terminals: [...definition.terminals],
    startSymbol: definition.startSymbol,
    productions: definition.productions.map((p) => ({
      left: p.left,
      right: [...p.right],
    })),
  };
}

export function runClientSimulation(
  definition: StoredGrammarDefinition,
  input: string,
  engine: SimulationEngine
): SimulatorRunOutput {
  const grammar = toPureGrammar(definition);
  const validation = validateAndClassifyGrammar(grammar);

  if (!validation.isValid || !validation.chomskyType) {
    return {
      ok: false,
      engine,
      validation,
      error: validation.errors[0] ?? 'La gramática contiene errores formales.',
    };
  }

  try {
    if (engine === 'DFA') {
      if (validation.chomskyType !== 'REGULAR') {
        return {
          ok: false,
          engine,
          validation,
          error:
            'Solo las gramáticas regulares (Tipo 3) pueden simularse con AFD; selecciona PDA o CYK.',
        };
      }
      const dfa = grammarToDFA(grammar);
      const graph = automatonToGraph(dfa);
      const result = simulateDFA(dfa, input);
      return { ok: true, engine: 'DFA', validation, result, dfa, graph };
    }

    if (engine === 'PDA') {
      const pdaConfig = extractPdaConfig(definition);
      if (pdaConfig) {
        const result = simulatePDA(pdaConfig, input);
        return {
          ok: true,
          engine: 'PDA',
          validation,
          result,
          pda: pdaConfig,
          usesCanonicalPda: true,
        };
      }
      const pda = grammarToPDA(grammar);
      const result = simulateGrammarPDA(grammar, input);
      return {
        ok: true,
        engine: 'PDA',
        validation,
        result,
        pda,
        usesCanonicalPda: false,
      };
    }

    const result = cykParse(grammar, input);
    return { ok: true, engine: 'CYK', validation, result };
  } catch (err) {
    return {
      ok: false,
      engine,
      validation,
      error:
        err instanceof Error
          ? err.message
          : 'No se pudo ejecutar la simulación.',
    };
  }
}

export function computeDfaLayout(
  graph: AutomatonGraph
): Record<string, { x: number; y: number }> {
  // simplificacion: layout por capas BFS desde el estado inicial; suficiente para AFD didácticos de hasta ~15 estados, luego usar layout jerárquico tipo Dagre/ELK.
  const startNode = graph.nodes.find((n) => n.isStart) ?? graph.nodes[0];
  const layers = new Map<string, number>();

  if (startNode) {
    const queue: string[] = [startNode.id];
    layers.set(startNode.id, 0);

    while (queue.length > 0) {
      const current = queue.shift()!;
      const depth = layers.get(current)!;
      for (const edge of graph.edges) {
        if (edge.source === current && !layers.has(edge.target)) {
          layers.set(edge.target, depth + 1);
          queue.push(edge.target);
        }
      }
    }
  }

  const maxDepth = Math.max(0, ...layers.values());
  const byLayer = new Map<number, string[]>();

  for (const node of graph.nodes) {
    const depth = layers.get(node.id) ?? maxDepth + 1;
    const list = byLayer.get(depth) ?? [];
    list.push(node.id);
    byLayer.set(depth, list);
  }

  const positions: Record<string, { x: number; y: number }> = {};
  const colSpacing = 220;
  const rowSpacing = 148;
  const baseX = 76;
  const centerY = 175;

  for (const [depth, ids] of byLayer.entries()) {
    ids.forEach((id, idx) => {
      const offsetY = (idx - (ids.length - 1) / 2) * rowSpacing;
      positions[id] = {
        x: baseX + depth * colSpacing,
        y: Math.round(centerY + offsetY),
      };
    });
  }

  return positions;
}

export function getActiveTransition(
  steps: SimulationStep[],
  stepIndex: number
): { from: string; to: string; symbol: string | null } | null {
  if (stepIndex <= 0 || stepIndex >= steps.length) return null;
  const prev = steps[stepIndex - 1];
  const curr = steps[stepIndex];
  return { from: prev.state, to: curr.state, symbol: curr.symbol };
}

export interface StackDiff {
  pushedIndices: Set<number>;
  poppedSymbols: string[];
  operation: StackOperation | null;
}

export function computeStackDiff(
  prevStack: string[] | undefined,
  currentStack: string[],
  operation: StackOperation | undefined
): StackDiff {
  if (!prevStack || !operation || operation === 'noop') {
    return {
      pushedIndices: new Set<number>(),
      poppedSymbols: [],
      operation: operation ?? null,
    };
  }

  let lcp = 0;
  const minLen = Math.min(prevStack.length, currentStack.length);
  while (lcp < minLen && prevStack[lcp] === currentStack[lcp]) {
    lcp += 1;
  }

  const pushedIndices = new Set<number>();
  for (let i = lcp; i < currentStack.length; i += 1) {
    pushedIndices.add(i);
  }

  const poppedSymbols = prevStack.slice(lcp);

  return {
    pushedIndices,
    poppedSymbols,
    operation,
  };
}

export function getSuggestedInputs(
  definition: StoredGrammarDefinition,
  title = ''
): SuggestedInput[] {
  const normalizedTitle = title.toLowerCase();
  const terminals = definition.terminals;

  if (
    normalizedTitle.includes('l1') ||
    (terminals.length === 2 &&
      terminals.includes('a') &&
      terminals.includes('b') &&
      normalizedTitle.includes('ab'))
  ) {
    return [
      { label: 'aab', value: 'aab', hint: 'valid' },
      { label: 'aba', value: 'aba', hint: 'invalid' },
      { label: 'ab', value: 'ab', hint: 'valid' },
      { label: 'ε', value: '', hint: 'invalid' },
    ];
  }

  if (
    normalizedTitle.includes('l2') ||
    (terminals.length === 2 &&
      terminals.includes('(') &&
      terminals.includes(')'))
  ) {
    return [
      { label: '(())', value: '(())', hint: 'valid' },
      { label: '(()', value: '(()', hint: 'invalid' },
      { label: '())', value: '())', hint: 'invalid' },
      { label: 'ε', value: '', hint: 'valid' },
    ];
  }

  try {
    const grammar = toPureGrammar(definition);
    const pda = extractPdaConfig(definition);
    const generated = generateStringSet(grammar, {
      maxLength: 5,
      validCount: 2,
      nearMissCount: 2,
      pda,
      seed: 7,
    });
    const suggestions: SuggestedInput[] = [
      ...generated.valid.map((value) => ({
        label: value === '' ? 'ε' : value,
        value,
        hint: 'valid' as const,
      })),
      ...generated.nearMiss.map((value) => ({
        label: value === '' ? 'ε' : value,
        value,
        hint: 'invalid' as const,
      })),
    ];
    if (suggestions.length > 0) return suggestions;
  } catch {
    // Si la gramática no produce ejemplos dentro del tope, ofrecemos ε.
  }

  return [{ label: 'ε', value: '', hint: 'valid' }];
}
