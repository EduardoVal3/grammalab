import { describe, expect, it } from 'vitest';
import { OFFICIAL_GRAMMAR_RECORDS } from '../grammars/grammarService';
import {
  computeDfaLayout,
  computeEdgeCurveOffset,
  hasIntermediateNodeOnChord,
} from './dfaLayout';
import {
  formatFormalNotation,
  getSampleStringsForGrammar,
  runLocalSimulation,
} from './simulatorEngine';

describe('Simulator engine & formal diagnostics (Subfase 5.3)', () => {
  const l1 = OFFICIAL_GRAMMAR_RECORDS[0].definitionJson;
  const l2 = OFFICIAL_GRAMMAR_RECORDS[1].definitionJson;
  const anbn = OFFICIAL_GRAMMAR_RECORDS[2].definitionJson;

  it('simulates L1 (DFA) for aab (accepted) and aba (rejected with minimal correction)', () => {
    const ok = runLocalSimulation(l1, 'aab', 'DFA');
    expect(ok.engine).toBe('DFA');
    expect(ok.simulation.accepted).toBe(true);
    expect(ok.graph?.nodes).toHaveLength(3);

    const fail = runLocalSimulation(l1, 'aba', 'DFA');
    expect(fail.simulation.accepted).toBe(false);
    expect(fail.diagnostic.halt).toBe('NON_ACCEPTING_STATE');
    expect(fail.diagnostic.minimalCorrection).not.toBeNull();
  });

  it('simulates L2 (PDA) for (()) (accepted), (() (residual stack), and ()) (underflow)', () => {
    const ok = runLocalSimulation(l2, '(())', 'PDA');
    expect(ok.engine).toBe('PDA');
    expect(ok.simulation.accepted).toBe(true);

    const open = runLocalSimulation(l2, '(()', 'PDA');
    expect(open.simulation.accepted).toBe(false);
    expect(open.diagnostic.halt).toBe('STACK_NOT_EMPTY');
    expect(open.diagnostic.residualStack).toContain('(');
    expect(open.diagnostic.minimalCorrection?.text).toBeTruthy();

    const underflow = runLocalSimulation(l2, '())', 'PDA');
    expect(underflow.simulation.accepted).toBe(false);
    expect(underflow.diagnostic.halt).toBe('STACK_UNDERFLOW');
    expect(underflow.diagnostic.failureIndex).toBe(2);
  });

  it('falls back cleanly from DFA to PDA for Type 2 grammars and builds CYK trees', () => {
    const autoFallback = runLocalSimulation(l2, '(())', 'DFA');
    expect(autoFallback.engine).toBe('PDA');

    const cykOk = runLocalSimulation(anbn, 'aabb', 'CYK');
    expect(cykOk.engine).toBe('CYK');
    expect(cykOk.simulation.accepted).toBe(true);
    expect(cykOk.cyk?.tree).not.toBeNull();
    expect(cykOk.cyk?.table.length).toBe(4);
    expect(cykOk.cnf?.grammar.productions.length).toBeGreaterThan(0);

    expect(formatFormalNotation('Pasa de q1 a q2 con pila [Z]')).toBe(
      'Pasa de q₁ a q₂ con pila ⊥',
    );
  });

  it('lays out branching multi-alphabet AFDs by BFS depth and curves forward/backward skips around obstacles', () => {
    const branchingGrammar = {
      nonTerminals: ['S', 'A', 'B', 'C', 'D'],
      terminals: ['0', '1', '2'],
      startSymbol: 'S',
      productions: [
        { left: 'S', right: ['0', 'A'] },
        { left: 'S', right: ['1', 'B'] },
        { left: 'A', right: ['1', 'C'] },
        { left: 'A', right: ['2', 'D'] },
        { left: 'B', right: ['0', 'D'] },
        { left: 'C', right: ['2'] },
        { left: 'D', right: ['0', 'S'] },
        { left: 'D', right: ['1'] },
      ],
    };

    const sim = runLocalSimulation(branchingGrammar, '012', 'DFA');
    expect(sim.engine).toBe('DFA');
    expect(sim.simulation.accepted).toBe(true);
    expect(sim.graph!.nodes.length).toBeGreaterThanOrEqual(5);

    const layout = computeDfaLayout(sim.graph!);
    const startNode = sim.graph!.nodes.find((n) => n.isStart)!;
    // All nodes receive unique, non-overlapping coordinates
    const coords = new Set(Object.values(layout).map((p) => `${p.x},${p.y}`));
    expect(coords.size).toBe(sim.graph!.nodes.length);
    // Start state is placed in leftmost column
    const minX = Math.min(...Object.values(layout).map((p) => p.x));
    expect(layout[startNode.id].x).toBe(minX);

    // Forward skip edge q0 -> q2 over collinear q1 must detect obstacle and curve around it
    const linePositions = {
      q0: { x: 80, y: 155 },
      q1: { x: 295, y: 155 },
      q2: { x: 510, y: 155 },
    };
    expect(hasIntermediateNodeOnChord('q0', 'q2', linePositions)).toBe(true);
    expect(hasIntermediateNodeOnChord('q0', 'q1', linePositions)).toBe(false);
    expect(
      computeEdgeCurveOffset({
        sourceId: 'q0',
        targetId: 'q2',
        hasReverse: false,
        positions: linePositions,
      }),
    ).toBe(135);
    expect(
      computeEdgeCurveOffset({
        sourceId: 'q2',
        targetId: 'q0',
        hasReverse: false,
        positions: linePositions,
      }),
    ).toBe(-135);
  });

  it('handles deep left-recursive CFG stress grammar (ivtn accepted in PDA & CYK, real samples generated)', () => {
    const stressGrammar = {
      nonTerminals: ['S', 'I', 'B', 'E', 'T', 'F', 'U'],
      terminals: [';', 'i', 't', 'e', 'o', 'y', '!', '(', ')', '=', '+', '*', '[', ']', 'n', 'v'],
      startSymbol: 'S',
      productions: [
        { left: 'S', right: ['I'] },
        { left: 'S', right: ['S', ';', 'S'] },
        { left: 'S', right: [] },
        { left: 'I', right: ['i', 'B', 't', 'S'] },
        { left: 'I', right: ['i', 'B', 't', 'S', 'e', 'S'] },
        { left: 'I', right: ['E'] },
        { left: 'B', right: ['B', 'o', 'B'] },
        { left: 'B', right: ['B', 'y', 'B'] },
        { left: 'B', right: ['!', 'B'] },
        { left: 'B', right: ['(', 'B', ')'] },
        { left: 'B', right: ['E', '=', 'E'] },
        { left: 'B', right: ['U'] },
        { left: 'E', right: ['E', '+', 'T'] },
        { left: 'E', right: ['T'] },
        { left: 'T', right: ['T', '*', 'F'] },
        { left: 'T', right: ['F'] },
        { left: 'F', right: ['(', 'E', ')'] },
        { left: 'F', right: ['[', 'E', ']'] },
        { left: 'F', right: ['!', 'F'] },
        { left: 'F', right: ['U'] },
        { left: 'U', right: ['n'] },
        { left: 'U', right: ['v'] },
      ],
    };

    const pdaIvtn = runLocalSimulation(stressGrammar, 'ivtn', 'PDA');
    expect(pdaIvtn.engine).toBe('PDA');
    expect(pdaIvtn.simulation.accepted).toBe(true);
    expect(pdaIvtn.diagnostic.accepted).toBe(true);

    const cykIvtn = runLocalSimulation(stressGrammar, 'ivtn', 'CYK');
    expect(cykIvtn.simulation.accepted).toBe(true);

    const pdaExpr = runLocalSimulation(stressGrammar, '(n+v)*n', 'PDA');
    expect(pdaExpr.simulation.accepted).toBe(true);

    const pdaIfElse = runLocalSimulation(stressGrammar, 'ivten', 'PDA');
    expect(pdaIfElse.simulation.accepted).toBe(true);

    const samples = getSampleStringsForGrammar(null, stressGrammar);
    expect(samples.length).toBeGreaterThanOrEqual(3);
    expect(samples).not.toContain(';i');
    expect(samples).not.toContain(';;i');
    expect(samples).not.toContain('i;');
    // At least two sample chips must be genuinely valid strings in L(G)
    const validSampleCount = samples.filter(
      (s) => runLocalSimulation(stressGrammar, s, 'CYK').simulation.accepted,
    ).length;
    expect(validSampleCount).toBeGreaterThanOrEqual(2);
  });
});
