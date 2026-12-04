import { describe, expect, it } from 'vitest';
import {
  OFFICIAL_TEMPLATES,
  diagnoseCanonicalL1Sample,
  diagnoseCanonicalL2Sample,
  simulateCanonicalL1,
  simulateCanonicalL2,
} from './canonicalModels';

describe('Home canonical formal showcase', () => {
  it('simulates L1 (AFD) and L2 (PDA) deterministically', () => {
    const l1Ok = simulateCanonicalL1('aab');
    expect(l1Ok.accepted).toBe(true);
    expect(l1Ok.steps.length).toBeGreaterThan(2);

    const l1Fail = simulateCanonicalL1('aba');
    expect(l1Fail.accepted).toBe(false);

    const l2Ok = simulateCanonicalL2('(())');
    expect(l2Ok.accepted).toBe(true);

    const l2Fail = simulateCanonicalL2('(()');
    expect(l2Fail.accepted).toBe(false);
    expect(l2Fail.halt).toBe('STACK_NOT_EMPTY');
  });

  it('produces exact formal diagnostics with minimal corrections for canonical errors', () => {
    const d1 = diagnoseCanonicalL1Sample('aba');
    expect(d1.accepted).toBe(false);
    expect(d1.minimalCorrection).not.toBeNull();

    const d2 = diagnoseCanonicalL2Sample('(()');
    expect(d2.accepted).toBe(false);
    expect(d2.residualStack).toContain('(');
    expect(d2.minimalCorrection).not.toBeNull();
    expect(['(())', '()']).toContain(d2.minimalCorrection?.text);
    expect(OFFICIAL_TEMPLATES).toHaveLength(6);
  });
});
