import {
  diagnoseSimulation,
  diagnoseString,
  type DiagnosticResult,
  type SimulationEngine,
  type SimulationStep,
} from '@grammalab/formal-engine';
import type { GrammarRecord, StoredGrammarDefinition } from '../grammars/types';
import {
  BUILTIN_FALLBACK_GRAMMARS,
  extractPdaConfig,
  runClientSimulation,
  toPureGrammar,
  type SimulatorLocationState,
  type SimulatorRunOutput,
} from '../simulator/simulatorEngine';

export const CANONICAL_L1_ID = 'a0000000-0000-4000-8000-000000000001';
export const CANONICAL_L2_ID = 'a0000000-0000-4000-8000-000000000002';

export const CANONICAL_L1_RECORD: GrammarRecord = {
  ...BUILTIN_FALLBACK_GRAMMARS[0],
  id: CANONICAL_L1_ID,
};

export const CANONICAL_L2_RECORD: GrammarRecord = {
  ...BUILTIN_FALLBACK_GRAMMARS[1],
  id: CANONICAL_L2_ID,
};

export interface FailureHighlightInfo {
  kind: 'none' | 'symbol' | 'eof' | 'whole';
  failedIndex: number | null;
  failedSymbol: string | null;
  positionLabel: string;
}

export function formatDisplayInput(text: string): string {
  return text === '' ? 'ε' : text;
}

export function getFailureHighlightInfo(
  diagnostic: DiagnosticResult
): FailureHighlightInfo {
  if (diagnostic.accepted) {
    return {
      kind: 'none',
      failedIndex: null,
      failedSymbol: null,
      positionLabel: 'Sin fallo (cadena aceptada)',
    };
  }

  const idx = diagnostic.failureIndex;
  const len = diagnostic.input.length;

  if (diagnostic.halt === 'NOT_DERIVABLE' || diagnostic.halt === 'MAX_STEPS') {
    return {
      kind: 'whole',
      failedIndex: null,
      failedSymbol: null,
      positionLabel:
        diagnostic.halt === 'NOT_DERIVABLE'
          ? 'Cadena completa no derivable desde el símbolo inicial'
          : 'Tope máximo de pasos alcanzado',
    };
  }

  if (idx !== null && idx >= 0 && idx < len) {
    const sym = diagnostic.failureSymbol ?? diagnostic.input[idx] ?? '';
    return {
      kind: 'symbol',
      failedIndex: idx,
      failedSymbol: sym,
      positionLabel: `Índice ${idx} · Símbolo "${sym}"`,
    };
  }

  return {
    kind: 'eof',
    failedIndex: len,
    failedSymbol: null,
    positionLabel:
      len === 0
        ? 'Cadena vacía (ε) al finalizar la entrada'
        : `Fin de entrada (después del índice ${len - 1})`,
  };
}

export function buildDiagnosticFromSimulation(
  simulation: SimulatorRunOutput,
  definition: StoredGrammarDefinition
): DiagnosticResult | null {
  if (!simulation.ok) return null;

  const grammar = toPureGrammar(definition);
  const pdaConfig = extractPdaConfig(definition);

  if (simulation.engine === 'DFA') {
    return diagnoseSimulation(simulation.result, {
      grammar,
      dfa: simulation.dfa,
    });
  }

  if (simulation.engine === 'PDA') {
    return diagnoseSimulation(simulation.result, {
      grammar,
      pda: simulation.usesCanonicalPda ? simulation.pda : undefined,
    });
  }

  return diagnoseSimulation(simulation.result, {
    grammar,
    pda: pdaConfig,
  });
}

export function diagnoseGrammarInput(
  definition: StoredGrammarDefinition,
  input: string,
  engine?: SimulationEngine
): DiagnosticResult {
  const grammar = toPureGrammar(definition);
  const pda = extractPdaConfig(definition);
  return diagnoseString(grammar, input, { engine, pda });
}

export function buildCorrectionSimulatorState(params: {
  grammarId?: string;
  grammar?: StoredGrammarDefinition;
  title?: string;
  description?: string | null;
  input: string;
  engine?: SimulationEngine;
}): SimulatorLocationState {
  return {
    ...(params.grammarId ? { grammarId: params.grammarId } : {}),
    ...(params.grammar ? { grammar: params.grammar } : {}),
    ...(params.title ? { title: params.title } : {}),
    ...(params.description ? { description: params.description } : {}),
    input: params.input,
    ...(params.engine ? { engine: params.engine } : {}),
  };
}

export function computeMaxPdaStackDepth(
  steps: SimulationStep[],
  initialStackSymbol = 'Z'
): number {
  let maxDepth = 0;
  for (const step of steps) {
    if (!step.stack) continue;
    const payloadLength =
      step.stack.length > 0 && step.stack[0] === initialStackSymbol
        ? step.stack.length - 1
        : step.stack.length;
    if (payloadLength > maxDepth) {
      maxDepth = payloadLength;
    }
  }
  return maxDepth;
}

export interface ComparisonSnapshot {
  l1: {
    simulation: SimulatorRunOutput;
    diagnostic: DiagnosticResult | null;
    fixedStatesCount: number;
  };
  l2: {
    simulation: SimulatorRunOutput;
    diagnostic: DiagnosticResult | null;
    controlStatesCount: number;
    maxStackDepth: number;
  };
}

export function buildComparisonSnapshot(
  l1Input: string,
  l2Input: string
): ComparisonSnapshot {
  const l1Sim = runClientSimulation(
    CANONICAL_L1_RECORD.definitionJson,
    l1Input,
    'DFA'
  );
  const l2Sim = runClientSimulation(
    CANONICAL_L2_RECORD.definitionJson,
    l2Input,
    'PDA'
  );

  const l1Diag = buildDiagnosticFromSimulation(
    l1Sim,
    CANONICAL_L1_RECORD.definitionJson
  );
  const l2Diag = buildDiagnosticFromSimulation(
    l2Sim,
    CANONICAL_L2_RECORD.definitionJson
  );

  return {
    l1: {
      simulation: l1Sim,
      diagnostic: l1Diag,
      fixedStatesCount: l1Sim.ok && l1Sim.engine === 'DFA' ? l1Sim.dfa.states.length : 3,
    },
    l2: {
      simulation: l2Sim,
      diagnostic: l2Diag,
      controlStatesCount:
        l2Sim.ok && l2Sim.engine === 'PDA' ? l2Sim.pda.states.length : 3,
      maxStackDepth:
        l2Sim.ok && l2Sim.engine === 'PDA'
          ? computeMaxPdaStackDepth(l2Sim.result.steps, l2Sim.pda.initialStack)
          : 0,
    },
  };
}
