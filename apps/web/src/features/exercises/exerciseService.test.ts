import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  OFFICIAL_EXERCISES_FALLBACK,
  computeProgressFromAttempts,
  evaluateExerciseLocally,
  evaluateExerciseRequest,
  extractDiagnosticResult,
  fetchExercises,
  generateExerciseLocally,
  loadLocalProgress,
  maskGrammarTitleForClassification,
  normalizeCorrectionInput,
  recordLocalAttempt,
} from './exerciseService';

function createMemoryStorage() {
  const store = new Map<string, string>();
  return {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      store.set(key, value);
    },
    removeItem: (key: string) => {
      store.delete(key);
    },
    clear: () => store.clear(),
  };
}

describe('Exercise service & deterministic evaluation (Subfase 5.4)', () => {
  beforeEach(() => {
    vi.stubGlobal('window', {
      setTimeout: globalThis.setTimeout.bind(globalThis),
      clearTimeout: globalThis.clearTimeout.bind(globalThis),
    });
    vi.stubGlobal('localStorage', createMemoryStorage());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('masks grammar type and type-revealing titles on CLASSIFICATION exercises', () => {
    const classExercises = OFFICIAL_EXERCISES_FALLBACK.filter((e) => e.mode === 'CLASSIFICATION');
    expect(classExercises).toHaveLength(3);
    for (const ex of classExercises) {
      expect(ex.grammar.type).toBeNull();
    }
    expect(maskGrammarTitleForClassification('Identificadores (regular)')).toBe('Identificadores');
    expect(maskGrammarTitleForClassification('Gramática (Tipo 2)')).toBe('Gramática');
  });

  it('evaluates MEMBERSHIP (single and multiple) deterministically and extracts DiagnosticSheet data', () => {
    const singleL1 = OFFICIAL_EXERCISES_FALLBACK[0]; // aab in L1
    const okSingle = evaluateExerciseLocally(singleL1, { accepted: true });
    expect(okSingle.isCorrect).toBe(true);
    expect(extractDiagnosticResult(okSingle.diagnostic)?.accepted).toBe(true);

    const multiL2 = OFFICIAL_EXERCISES_FALLBACK[2]; // ()(), (()), (())), ((())), ()
    const wrongMulti = evaluateExerciseLocally(multiL2, {
      selectedStrings: ['()()', '(())'],
    });
    expect(wrongMulti.isCorrect).toBe(false);
    expect(wrongMulti.diagnostic.falsePositives).toEqual(['()()']);
    expect(wrongMulti.diagnostic.missingValid).toEqual(['((()))', '()']);

    const extracted = extractDiagnosticResult(wrongMulti.diagnostic);
    expect(extracted).not.toBeNull();
    expect(extracted?.accepted).toBe(false);
    expect(extracted?.inputText).toBe('()()');
  });

  it('evaluates CLASSIFICATION with and without justification', () => {
    const classL2 = OFFICIAL_EXERCISES_FALLBACK[4]; // S -> (S) | ε with justifications
    const wrongJust = evaluateExerciseLocally(classL2, {
      chomskyType: 'CONTEXT_FREE',
      justificationId: 'RIGHT_LINEAR',
    });
    expect(wrongJust.isCorrect).toBe(false);
    expect(wrongJust.diagnostic.typeCorrect).toBe(true);
    expect(wrongJust.diagnostic.justificationCorrect).toBe(false);

    const correct = evaluateExerciseLocally(classL2, {
      chomskyType: 'CONTEXT_FREE',
      justificationId: 'NESTED_NONTERMINAL',
    });
    expect(correct.isCorrect).toBe(true);
    expect(correct.diagnostic.actualType).toBe('CONTEXT_FREE');
  });

  it('evaluates CORRECTION deterministically, returns DiagnosticResult on failure, and normalizes ε', () => {
    const corrL2 = OFFICIAL_EXERCISES_FALLBACK[7]; // (() -> (())
    const badAttempt = evaluateExerciseLocally(corrL2, { correctedInput: '(((' });
    expect(badAttempt.isCorrect).toBe(false);
    expect(badAttempt.diagnostic.halt).toBe('STACK_NOT_EMPTY');
    expect(badAttempt.diagnostic.residualStack).toEqual(['(', '(', '(']);
    expect(extractDiagnosticResult(badAttempt.diagnostic)?.minimalCorrection).not.toBeNull();

    const goodAttempt = evaluateExerciseLocally(corrL2, { correctedInput: '(())' });
    expect(goodAttempt.isCorrect).toBe(true);
    expect(goodAttempt.diagnostic.editDistance).toBe(1);

    expect(normalizeCorrectionInput('ε')).toBe('');
    expect(normalizeCorrectionInput('lambda')).toBe('');
    expect(normalizeCorrectionInput(' ab ')).toBe('ab');
  });

  it('generates valid local exercises without leaking CLASSIFICATION grammar.type', () => {
    const genClass = generateExerciseLocally({
      mode: 'CLASSIFICATION',
      difficulty: 'INTERMEDIATE',
      seed: 101,
    });
    expect(genClass.localOnly).toBe(true);
    expect(genClass.grammar.type).toBeNull();

    const evalClass = evaluateExerciseLocally(genClass, {
      chomskyType: 'REGULAR',
      justificationId: 'RIGHT_LINEAR',
    });
    expect(typeof evalClass.isCorrect).toBe('boolean');
  });

  it('tracks guest progress and streaks accurately in localStorage', () => {
    const guestKey = 'guest-test-54';
    expect(loadLocalProgress(guestKey).totalAttempts).toBe(0);

    recordLocalAttempt(guestKey, OFFICIAL_EXERCISES_FALLBACK[0], true, 0);
    recordLocalAttempt(guestKey, OFFICIAL_EXERCISES_FALLBACK[1], false, 1);
    recordLocalAttempt(guestKey, OFFICIAL_EXERCISES_FALLBACK[7], true, 1);
    const prog = recordLocalAttempt(guestKey, OFFICIAL_EXERCISES_FALLBACK[8], true, 0);

    expect(prog.totalAttempts).toBe(4);
    expect(prog.correctAttempts).toBe(3);
    expect(prog.accuracy).toBe(75);
    expect(prog.currentStreak).toBe(2);
    expect(prog.bestStreak).toBe(2);
    expect(prog.completedExerciseIds).toHaveLength(3);

    const emptyProg = computeProgressFromAttempts([], 'guest');
    expect(emptyProg.accuracy).toBe(0);
  });

  it('sends exact whitelisted DTO payload to POST /api/exercises/:id/evaluate and masks CLASSIFICATION on fetchExercises', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    // 1. fetchExercises masks grammar.type on CLASSIFICATION even if omitted/present
    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify([
          {
            ...OFFICIAL_EXERCISES_FALLBACK[3],
            grammar: { ...OFFICIAL_EXERCISES_FALLBACK[3].grammar, type: 'REGULAR' },
          },
        ]),
        { status: 200, headers: { 'content-type': 'application/json' } },
      ),
    );
    const fetched = await fetchExercises({ mode: 'CLASSIFICATION' });
    expect(fetched.offlineFallback).toBe(false);
    expect(fetched.exercises[0].grammar.type).toBeNull();

    // 1b. fetchExercises with empty DB and no active filters falls back cleanly to localOnly official set
    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify([]), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      }),
    );
    const emptyFallback = await fetchExercises({});
    expect(emptyFallback.offlineFallback).toBe(true);
    expect(emptyFallback.exercises).toHaveLength(9);
    expect(emptyFallback.exercises[0].localOnly).toBe(true);

    // 2. evaluateExerciseRequest sends exact DTO + x-session-key
    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          attemptId: 'd0000000-0000-4000-8000-000000000001',
          exerciseId: OFFICIAL_EXERCISES_FALLBACK[7].id,
          mode: 'CORRECTION',
          isCorrect: true,
          diagnostic: { mode: 'CORRECTION', accepted: true, summary: '¡Correcto!' },
          createdAt: '2026-12-04T12:00:00.000Z',
        }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      ),
    );

    const evalRes = await evaluateExerciseRequest(
      OFFICIAL_EXERCISES_FALLBACK[7],
      { correctedInput: 'ε' },
      2,
      { isAuthenticated: false, sessionKey: 'guest-abc' },
    );

    expect(evalRes.offlineFallback).toBe(false);
    expect(evalRes.result.isCorrect).toBe(true);

    const [, init] = fetchMock.mock.calls[2] as [string, RequestInit];
    const sentBody = JSON.parse(String(init.body));
    expect(sentBody).toEqual({
      answer: { correctedInput: '' },
      hintsUsed: 2,
      sessionKey: 'guest-abc',
    });
    expect((init.headers as Headers).get('x-session-key')).toBeTruthy();
  });
});
