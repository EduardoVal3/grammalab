import { describe, expect, it } from 'vitest';
import {
  CANONICAL_L1_ID,
  CANONICAL_L1_RECORD,
  CANONICAL_L2_ID,
  CANONICAL_L2_RECORD,
  buildComparisonSnapshot,
  buildCorrectionSimulatorState,
  buildDiagnosticFromSimulation,
  diagnoseGrammarInput,
  getFailureHighlightInfo,
} from './diagnosticHelpers';
import { runClientSimulation } from '../simulator/simulatorEngine';

const L1 = CANONICAL_L1_RECORD.definitionJson;
const L2 = CANONICAL_L2_RECORD.definitionJson;

describe('diagnostics (Subfase 3.3)', () => {
  it('diagnostica "aba" en L1 (AFD): estado no aceptador q1 y corrección válida aceptada por L1', () => {
    const sim = runClientSimulation(L1, 'aba', 'DFA');
    const diag = buildDiagnosticFromSimulation(sim, L1);

    expect(diag).not.toBeNull();
    if (!diag) return;

    expect(diag.accepted).toBe(false);
    expect(diag.halt).toBe('NON_ACCEPTING_STATE');
    expect(diag.failureState).toBe('q1');
    expect(diag.failureIndex).toBe(3);

    const highlight = getFailureHighlightInfo(diag);
    expect(highlight.kind).toBe('eof');
    expect(highlight.failedIndex).toBe(3);

    expect(diag.minimalCorrection).not.toBeNull();
    expect(diag.minimalCorrection?.distance).toBe(1);

    // Verificar que la cadena sugerida efectivamente es aceptada por L1.
    const verify = diagnoseGrammarInput(L1, diag.minimalCorrection!.text, 'DFA');
    expect(verify.accepted).toBe(true);

    // Debe entregar un testigo contrastante válido ∈ L1.
    expect(diag.counterexample?.accepted).toBe(true);
  });

  it('diagnostica símbolo fuera de alfabeto "axb" en L1 resaltando índice 1 y símbolo "x"', () => {
    const diag = diagnoseGrammarInput(L1, 'axb', 'DFA');

    expect(diag.accepted).toBe(false);
    expect(diag.halt).toBe('INVALID_SYMBOL');
    expect(diag.failureIndex).toBe(1);
    expect(diag.failureSymbol).toBe('x');

    const highlight = getFailureHighlightInfo(diag);
    expect(highlight.kind).toBe('symbol');
    expect(highlight.failedIndex).toBe(1);
    expect(highlight.failedSymbol).toBe('x');
  });

  it('diagnostica "(()" en L2 (PDA): pila residual ["("] y corrección mínima "(())"', () => {
    const sim = runClientSimulation(L2, '(()', 'PDA');
    const diag = buildDiagnosticFromSimulation(sim, L2);

    expect(diag).not.toBeNull();
    if (!diag) return;

    expect(diag.accepted).toBe(false);
    expect(diag.halt).toBe('STACK_NOT_EMPTY');
    expect(diag.residualStack).toEqual(['(']);
    expect(diag.minimalCorrection?.text).toBe('(())');
    expect(diag.minimalCorrection?.distance).toBe(1);

    const verify = diagnoseGrammarInput(L2, diag.minimalCorrection!.text, 'PDA');
    expect(verify.accepted).toBe(true);
  });

  it('diagnostica "())" en L2 (PDA): subdesbordamiento en índice 2 y corrección mínima "()"', () => {
    const diag = diagnoseGrammarInput(L2, '())', 'PDA');

    expect(diag.accepted).toBe(false);
    expect(diag.halt).toBe('STACK_UNDERFLOW');
    expect(diag.failureIndex).toBe(2);
    expect(diag.failureSymbol).toBe(')');

    const highlight = getFailureHighlightInfo(diag);
    expect(highlight.kind).toBe('symbol');
    expect(highlight.failedIndex).toBe(2);
    expect(highlight.failedSymbol).toBe(')');

    expect(diag.minimalCorrection?.text).toBe('()');
    const verify = diagnoseGrammarInput(L2, diag.minimalCorrection!.text, 'PDA');
    expect(verify.accepted).toBe(true);
  });

  it('construye estado de navegación compatible con /simulador para probar cadena corregida', () => {
    const state = buildCorrectionSimulatorState({
      grammarId: CANONICAL_L2_ID,
      grammar: L2,
      title: CANONICAL_L2_RECORD.title,
      input: '(())',
      engine: 'PDA',
    });

    expect(state).toEqual({
      grammarId: CANONICAL_L2_ID,
      grammar: L2,
      title: CANONICAL_L2_RECORD.title,
      input: '(())',
      engine: 'PDA',
    });
  });

  it('compara L1 (AFD de 3 estados fijos) vs L2 (pila PDA que crece con el anidamiento)', () => {
    const shallow = buildComparisonSnapshot('ab', '()');
    const deep = buildComparisonSnapshot('aaaaab', '(((())))');

    expect(shallow.l1.fixedStatesCount).toBe(3);
    expect(deep.l1.fixedStatesCount).toBe(3);
    expect(shallow.l1.diagnostic?.accepted).toBe(true);
    expect(deep.l1.diagnostic?.accepted).toBe(true);

    expect(shallow.l2.maxStackDepth).toBe(1);
    expect(deep.l2.maxStackDepth).toBe(4);
    expect(deep.l2.maxStackDepth).toBeGreaterThan(shallow.l2.maxStackDepth);
    expect(CANONICAL_L1_ID).toMatch(/^a0000000-/);
  });
});
