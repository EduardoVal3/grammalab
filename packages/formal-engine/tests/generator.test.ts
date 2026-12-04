import { describe, it, expect } from 'vitest';
import {
  cykParse,
  generateExercise,
  generateNearMissStrings,
  generateStringSet,
  generateValidStrings,
  grammarToDFA,
  L2_PARENTHESES_PDA,
  simulateDFA,
  simulatePDA,
  validateAndClassifyGrammar,
} from '../src';
import type { ExerciseDifficulty, ExerciseMode } from '../src';
import { g, L1, L2 } from './helpers';

const ANBN = 'S -> aSb | ε';
const IDENT = 'I -> lR\nR -> lR | dR | ε';
const PALINDROME = 'S -> aSa | bSb | a | b | ε';
const EXPR = 'E -> E+T | T\nT -> T*F | F\nF -> (E) | n';

describe('generador paramétrico de cadenas válidas y near-miss', () => {
  it('L1 (Regular): todas las válidas terminan en "ab" y todas las near-miss son rechazadas', () => {
    const l1 = g(L1);
    const dfa = grammarToDFA(l1);
    const { valid, nearMiss } = generateStringSet(l1, { maxLength: 5, validCount: 8, nearMissCount: 8 });

    expect(valid.length).toBeGreaterThanOrEqual(5);
    expect(nearMiss.length).toBeGreaterThanOrEqual(5);

    for (const w of valid) {
      expect(simulateDFA(dfa, w).accepted, `valid "${w}"`).toBe(true);
      expect(w.endsWith('ab')).toBe(true);
    }
    for (const w of nearMiss) {
      expect(simulateDFA(dfa, w).accepted, `nearMiss "${w}"`).toBe(false);
    }
  });

  it('L2 (GLC con pdaConfig): genera (^n)^n válidas y trampas near-miss como "()()", "(()", "())"', () => {
    const l2 = g(L2);
    const { valid, nearMiss } = generateStringSet(l2, {
      maxLength: 6,
      validCount: 6,
      nearMissCount: 10,
      pda: L2_PARENTHESES_PDA,
    });

    expect(valid).toEqual(['', '()', '(())', '((()))']);
    expect(nearMiss.length).toBeGreaterThanOrEqual(4);
    expect(nearMiss).toContain('()()');
    for (const w of nearMiss) {
      expect(simulatePDA(L2_PARENTHESES_PDA, w).accepted, `nearMiss "${w}"`).toBe(false);
    }
  });

  it('soporta GLC con recursión izquierda (expresiones aritméticas) y palíndromos sin bucles', () => {
    const expr = g(EXPR);
    const exprValid = generateValidStrings(expr, { maxLength: 5, validCount: 8 });
    const exprInvalid = generateNearMissStrings(expr, exprValid, { maxLength: 5, nearMissCount: 6 });

    expect(exprValid).toContain('n');
    expect(exprValid.some((s) => s.includes('+') || s.includes('*'))).toBe(true);
    for (const w of exprValid) expect(cykParse(expr, w).accepted, w).toBe(true);
    for (const w of exprInvalid) expect(cykParse(expr, w).accepted, w).toBe(false);

    const pal = g(PALINDROME);
    const palSet = generateStringSet(pal, { maxLength: 4, validCount: 10, nearMissCount: 6 });
    for (const w of palSet.valid) expect(cykParse(pal, w).accepted, w).toBe(true);
    for (const w of palSet.nearMiss) expect(cykParse(pal, w).accepted, w).toBe(false);
  });
});

describe('generador determinista de ejercicios (3 modos × 3 dificultades)', () => {
  const modes: ExerciseMode[] = ['MEMBERSHIP', 'CLASSIFICATION', 'CORRECTION'];
  const difficulties: ExerciseDifficulty[] = ['BASIC', 'INTERMEDIATE', 'CHALLENGE'];

  it('genera ejercicios válidos y deterministas en todas las combinaciones para L1, L2, a^n b^n e Identificadores', () => {
    const fixtures = [
      { grammar: g(L1), title: 'L1', pda: undefined },
      { grammar: g(L2), title: 'L2', pda: L2_PARENTHESES_PDA },
      { grammar: g(ANBN), title: 'a^n b^n', pda: undefined },
      { grammar: g(IDENT), title: 'Identificadores', pda: undefined },
    ];

    for (const { grammar, title, pda } of fixtures) {
      const validation = validateAndClassifyGrammar(grammar);
      const isAccepted = (w: string) =>
        validation.chomskyType === 'REGULAR'
          ? simulateDFA(grammarToDFA(grammar), w).accepted
          : pda
            ? simulatePDA(pda, w).accepted
            : cykParse(grammar, w).accepted;

      for (const mode of modes) {
        for (const difficulty of difficulties) {
          const ex1 = generateExercise(grammar, { mode, difficulty, seed: 123, pda, grammarTitle: title });
          const ex2 = generateExercise(grammar, { mode, difficulty, seed: 123, pda, grammarTitle: title });
          expect(ex1).toEqual(ex2);
          expect(ex1.prompt.length).toBeGreaterThan(10);

          if (mode === 'MEMBERSHIP') {
            if (difficulty === 'BASIC') {
              const payload = ex1.payloadJson as { input: string };
              const expected = ex1.expectedJson as { accepted: boolean };
              expect(isAccepted(payload.input)).toBe(expected.accepted);
            } else {
              const payload = ex1.payloadJson as { candidates: string[] };
              const expected = ex1.expectedJson as { validStrings: string[] };
              expect(payload.candidates.length).toBeGreaterThanOrEqual(3);
              expect(payload.candidates.filter(isAccepted)).toEqual(expected.validStrings);
            }
          } else if (mode === 'CLASSIFICATION') {
            const payload = ex1.payloadJson as { options: string[]; justifications?: { id: string }[] };
            const expected = ex1.expectedJson as { chomskyType: string; justificationId?: string };
            expect(payload.options).toEqual(['REGULAR', 'CONTEXT_FREE']);
            expect(expected.chomskyType).toBe(validation.chomskyType);
            if (difficulty !== 'BASIC') {
              expect(payload.justifications?.length).toBe(3);
              expect(payload.justifications?.some((j) => j.id === expected.justificationId)).toBe(true);
            }
          } else {
            const payload = ex1.payloadJson as { input: string };
            const expected = ex1.expectedJson as { exampleCorrection: string };
            expect(isAccepted(payload.input)).toBe(false);
            expect(isAccepted(expected.exampleCorrection)).toBe(true);
          }
        }
      }
    }
  });
});
