import { describe, expect, it } from 'vitest';
import {
  BUILTIN_FALLBACK_GRAMMARS,
  computeDfaLayout,
  computeStackDiff,
  getActiveTransition,
  runClientSimulation,
} from './simulatorEngine';

const L1 = BUILTIN_FALLBACK_GRAMMARS[0].definitionJson;
const L2 = BUILTIN_FALLBACK_GRAMMARS[1].definitionJson;

describe('simulatorEngine (Subfase 3.1)', () => {
  it('simula L1 en AFD: acepta "aab" y rechaza "aba" con traza y grafo React Flow', () => {
    const acceptedRun = runClientSimulation(L1, 'aab', 'DFA');
    expect(acceptedRun.ok).toBe(true);
    if (!acceptedRun.ok || acceptedRun.engine !== 'DFA') return;

    expect(acceptedRun.result.accepted).toBe(true);
    expect(acceptedRun.result.halt).toBe('ACCEPTED');
    expect(acceptedRun.graph.nodes).toHaveLength(3);
    expect(acceptedRun.result.steps).toHaveLength(4);

    const lastTransition = getActiveTransition(acceptedRun.result.steps, 3);
    expect(lastTransition).toEqual({ from: 'q1', to: 'q2', symbol: 'b' });

    const layout = computeDfaLayout(acceptedRun.graph);
    expect(Object.keys(layout)).toEqual(['q0', 'q1', 'q2']);
    expect(layout.q0.x).toBeLessThan(layout.q1.x);
    expect(layout.q1.x).toBeLessThan(layout.q2.x);

    const rejectedRun = runClientSimulation(L1, 'aba', 'DFA');
    expect(rejectedRun.ok).toBe(true);
    if (!rejectedRun.ok || rejectedRun.engine !== 'DFA') return;

    expect(rejectedRun.result.accepted).toBe(false);
    expect(rejectedRun.result.halt).toBe('NON_ACCEPTING_STATE');
    expect(rejectedRun.result.failure?.state).toBe('q1');
  });

  it('simula L2 en PDA con pdaConfig canónico: acepta "(())" y rechaza "(()"', () => {
    const acceptedRun = runClientSimulation(L2, '(())', 'PDA');
    expect(acceptedRun.ok).toBe(true);
    if (!acceptedRun.ok || acceptedRun.engine !== 'PDA') return;

    expect(acceptedRun.usesCanonicalPda).toBe(true);
    expect(acceptedRun.result.accepted).toBe(true);
    expect(acceptedRun.result.halt).toBe('ACCEPTED');

    // Paso 1 apila "(" y paso 3 desapila "("
    const pushStep = acceptedRun.result.steps[1];
    expect(pushStep.stackOperation).toBe('push');
    const pushDiff = computeStackDiff(
      acceptedRun.result.steps[0].stack,
      pushStep.stack ?? [],
      pushStep.stackOperation
    );
    expect([...pushDiff.pushedIndices]).toEqual([1]);
    expect(pushDiff.poppedSymbols).toEqual([]);

    const popStep = acceptedRun.result.steps[3];
    expect(popStep.stackOperation).toBe('pop');
    const popDiff = computeStackDiff(
      acceptedRun.result.steps[2].stack,
      popStep.stack ?? [],
      popStep.stackOperation
    );
    expect([...popDiff.pushedIndices]).toEqual([]);
    expect(popDiff.poppedSymbols).toEqual(['(']);

    const rejectedRun = runClientSimulation(L2, '(()', 'PDA');
    expect(rejectedRun.ok).toBe(true);
    if (!rejectedRun.ok || rejectedRun.engine !== 'PDA') return;

    expect(rejectedRun.result.accepted).toBe(false);
    expect(rejectedRun.result.halt).toBe('STACK_NOT_EMPTY');
    expect(rejectedRun.result.failure?.stack).toEqual(['Z', '(']);
  });

  it('simula L2 en CYK reconstruyendo árbol y tabla triangular, y bloquea DFA en Tipo 2', () => {
    const dfaBlocked = runClientSimulation(L2, '(())', 'DFA');
    expect(dfaBlocked.ok).toBe(false);

    const cykOk = runClientSimulation(L2, '(())', 'CYK');
    expect(cykOk.ok).toBe(true);
    if (!cykOk.ok || cykOk.engine !== 'CYK') return;

    expect(cykOk.result.accepted).toBe(true);
    expect(cykOk.result.tree).not.toBeNull();
    expect(cykOk.result.table).toHaveLength(4);

    const cykFail = runClientSimulation(L2, '(()', 'CYK');
    expect(cykFail.ok).toBe(true);
    if (!cykFail.ok || cykFail.engine !== 'CYK') return;

    expect(cykFail.result.accepted).toBe(false);
    expect(cykFail.result.halt).toBe('NOT_DERIVABLE');
    expect(cykFail.result.tree).toBeNull();
  });

  it('calcula correctamente diferencias de pila para replace y noop', () => {
    const replaceDiff = computeStackDiff(['Z', 'S'], ['Z', ')', 'S', '('], 'replace');
    expect(replaceDiff.poppedSymbols).toEqual(['S']);
    expect([...replaceDiff.pushedIndices]).toEqual([1, 2, 3]);

    const noopDiff = computeStackDiff(['Z'], ['Z'], 'noop');
    expect(noopDiff.poppedSymbols).toEqual([]);
    expect([...noopDiff.pushedIndices]).toEqual([]);
  });
});
