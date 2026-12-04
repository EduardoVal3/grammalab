import { describe, it, expect } from 'vitest';
import {
  diagnoseString,
  diagnoseSimulation,
  findMinimalCorrection,
  generateCounterexample,
  grammarToDFA,
  simulateDFA,
  L2_PARENTHESES_PDA,
} from '../src';
import { g, L1, L2 } from './helpers';

const IDENT = 'I -> lR\nR -> lR | dR | ε';
const ANBN = 'S -> aSb | ε';
const EXPR = 'E -> E+T | T\nT -> T*F | F\nF -> (E) | n';

describe('diagnóstico AFD (Tipo 3 Regular)', () => {
  const l1 = g(L1);
  const dfaL1 = grammarToDFA(l1);

  it('L1 con "aba": detecta estado no aceptador, índice final y sugiere corrección mínima válida', () => {
    const diag = diagnoseString(l1, 'aba');
    expect(diag.engine).toBe('DFA');
    expect(diag.accepted).toBe(false);
    expect(diag.halt).toBe('NON_ACCEPTING_STATE');
    expect(diag.failureIndex).toBe(3);
    expect(diag.failureSymbol).toBeNull();
    expect(diag.failureState).toBe('q1');
    expect(diag.details.some((d) => d.includes('sufijo') && d.includes('"b"'))).toBe(true);

    expect(diag.minimalCorrection).not.toBeNull();
    expect(diag.minimalCorrection!.distance).toBe(1);
    expect(simulateDFA(dfaL1, diag.minimalCorrection!.symbols).accepted).toBe(true);

    expect(diag.counterexample).not.toBeNull();
    expect(diag.counterexample!.accepted).toBe(true);
    expect(simulateDFA(dfaL1, diag.counterexample!.symbols).accepted).toBe(true);
  });

  it('L1 con "aab": acepta, no sugiere corrección y entrega contraejemplo rechazado', () => {
    const diag = diagnoseString(l1, 'aab');
    expect(diag.accepted).toBe(true);
    expect(diag.halt).toBe('ACCEPTED');
    expect(diag.failureIndex).toBeNull();
    expect(diag.minimalCorrection).toBeNull();
    expect(diag.counterexample).not.toBeNull();
    expect(diag.counterexample!.accepted).toBe(false);
    expect(simulateDFA(dfaL1, diag.counterexample!.symbols).accepted).toBe(false);
  });

  it('AFD parcial sin transición (Identificadores con "dl"): reporta NO_TRANSITION e índice 0', () => {
    const ident = g(IDENT);
    const diag = diagnoseString(ident, 'dl');
    expect(diag.accepted).toBe(false);
    expect(diag.halt).toBe('NO_TRANSITION');
    expect(diag.failureIndex).toBe(0);
    expect(diag.failureSymbol).toBe('d');
    expect(diag.details.some((d) => d.includes('{l}'))).toBe(true);
    expect(diag.minimalCorrection).not.toBeNull();
    expect(diag.minimalCorrection!.distance).toBe(1);
    expect(simulateDFA(grammarToDFA(ident), diag.minimalCorrection!.symbols).accepted).toBe(true);
  });

  it('símbolo fuera del alfabeto: reporta INVALID_SYMBOL con índice exacto y corrige', () => {
    const diag = diagnoseString(l1, 'axb');
    expect(diag.halt).toBe('INVALID_SYMBOL');
    expect(diag.failureIndex).toBe(1);
    expect(diag.failureSymbol).toBe('x');
    expect(diag.minimalCorrection).not.toBeNull();
    expect(diag.minimalCorrection!.distance).toBe(1);
    expect(simulateDFA(dfaL1, diag.minimalCorrection!.symbols).accepted).toBe(true);
  });

  it('diagnoseSimulation reutiliza un SimulationResult ya calculado', () => {
    const sim = simulateDFA(dfaL1, 'aba');
    const diag = diagnoseSimulation(sim, { grammar: l1, dfa: dfaL1 });
    expect(diag.halt).toBe('NON_ACCEPTING_STATE');
    expect(diag.minimalCorrection?.distance).toBe(1);
  });
});

describe('diagnóstico PDA (L2 y GLC)', () => {
  const l2 = g(L2);

  it('L2 con "(()" (pdaConfig): reporta STACK_NOT_EMPTY, residuo ["("] y sugiere "(())"', () => {
    const diag = diagnoseString(l2, '(()', { pda: L2_PARENTHESES_PDA });
    expect(diag.engine).toBe('PDA');
    expect(diag.accepted).toBe(false);
    expect(diag.halt).toBe('STACK_NOT_EMPTY');
    expect(diag.failureIndex).toBe(3);
    expect(diag.residualStack).toEqual(['(']);
    expect(diag.minimalCorrection).not.toBeNull();
    expect(diag.minimalCorrection!.text).toBe('(())');
    expect(diag.minimalCorrection!.distance).toBe(1);
  });

  it('L2 con "())" (pdaConfig): reporta STACK_UNDERFLOW en índice 2 y sugiere "()"', () => {
    const diag = diagnoseString(l2, '())', { pda: L2_PARENTHESES_PDA });
    expect(diag.engine).toBe('PDA');
    expect(diag.accepted).toBe(false);
    expect(diag.halt).toBe('STACK_UNDERFLOW');
    expect(diag.failureIndex).toBe(2);
    expect(diag.failureSymbol).toBe(')');
    expect(diag.minimalCorrection).not.toBeNull();
    expect(diag.minimalCorrection!.text).toBe('()');
    expect(diag.minimalCorrection!.distance).toBe(1);
  });

  it('L2 con "()()" (pdaConfig): reporta NO_TRANSITION al reabrir en índice 2 y sugiere corrección válida', () => {
    const diag = diagnoseString(l2, '()()', { pda: L2_PARENTHESES_PDA });
    expect(diag.accepted).toBe(false);
    expect(diag.halt).toBe('NO_TRANSITION');
    expect(diag.failureIndex).toBe(2);
    expect(diag.failureSymbol).toBe('(');
    expect(diag.minimalCorrection).not.toBeNull();
    expect(diagnoseString(l2, diag.minimalCorrection!.text, { pda: L2_PARENTHESES_PDA }).accepted).toBe(true);
  });

  it('L2 sin pdaConfig (PDA descendente) también rechaza "(()" y "())" con correcciones mínimas válidas', () => {
    const unclosed = diagnoseString(l2, '(()');
    expect(unclosed.accepted).toBe(false);
    expect(unclosed.minimalCorrection).not.toBeNull();
    expect(unclosed.minimalCorrection!.distance).toBe(1);
    expect(diagnoseString(l2, unclosed.minimalCorrection!.text).accepted).toBe(true);

    const underflow = diagnoseString(l2, '())');
    expect(underflow.accepted).toBe(false);
    expect(underflow.halt).toBe('STACK_UNDERFLOW');
    expect(underflow.failureIndex).toBe(2);
    expect(underflow.minimalCorrection?.text).toBe('()');
  });
});

describe('diagnóstico CYK y correcciones multi-edición', () => {
  const anbn = g(ANBN);
  const l2 = g(L2);

  it('CYK sobre a^n b^n con "aabbb": reporta NOT_DERIVABLE y sugiere "aabb" (distancia 1)', () => {
    const diag = diagnoseString(anbn, 'aabbb', { engine: 'CYK' });
    expect(diag.engine).toBe('CYK');
    expect(diag.accepted).toBe(false);
    expect(diag.halt).toBe('NOT_DERIVABLE');
    expect(diag.details.some((d) => d.includes('subcadena derivable'))).toBe(true);
    expect(diag.minimalCorrection).not.toBeNull();
    expect(diag.minimalCorrection!.text).toBe('aabb');
    expect(diag.minimalCorrection!.distance).toBe(1);
  });

  it('findMinimalCorrection encuentra corrección válida cuando requiere más de 1 edición ("(((" en L2)', () => {
    const fix = findMinimalCorrection(l2, '(((', { pda: L2_PARENTHESES_PDA });
    expect(fix).not.toBeNull();
    expect(fix!.distance).toBeGreaterThanOrEqual(2);
    expect(diagnoseString(l2, fix!.text, { pda: L2_PARENTHESES_PDA }).accepted).toBe(true);
  });

  it('generateCounterexample produce testigos válidos e inválidos verificados incluso con recursión izquierda', () => {
    const expr = g(EXPR);
    const validWitness = generateCounterexample(expr, { targetAccepted: true });
    const invalidWitness = generateCounterexample(expr, { targetAccepted: false });
    expect(validWitness?.accepted).toBe(true);
    expect(invalidWitness?.accepted).toBe(false);
    expect(diagnoseString(expr, validWitness!.text, { engine: 'CYK' }).accepted).toBe(true);
    expect(diagnoseString(expr, invalidWitness!.text, { engine: 'CYK' }).accepted).toBe(false);
  });
});
