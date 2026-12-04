import { afterEach, describe, expect, it, vi } from 'vitest';
import { CANONICAL_L2_RECORD, diagnoseGrammarInput } from '../diagnostics/diagnosticHelpers';
import {
  buildProgressFromAttempts,
  evaluateExercise,
  extractDiagnosticForPanel,
  fetchExerciseProgress,
  generateNewExercise,
  listExercises,
  loadLocalGuestProgress,
  recordLocalGuestAttempt,
  resolveEffectiveProgress,
  type EvaluateExerciseResponse,
  type StorageLike,
} from './exerciseService';

function createMemoryStorage(): StorageLike {
  const store = new Map<string, string>();
  return {
    getItem: (key) => store.get(key) ?? null,
    setItem: (key, value) => {
      store.set(key, value);
    },
  };
}

const originalFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = originalFetch;
  vi.restoreAllMocks();
});

describe('exerciseService (Subfase 3.4)', () => {
  it('calcula precisión, racha actual, mejor racha y desglose en respaldo local de invitado', () => {
    const storage = createMemoryStorage();
    const key = 'guest-session-34';

    recordLocalGuestAttempt(
      key,
      {
        id: 'att-1',
        exerciseId: 'ex-1',
        mode: 'MEMBERSHIP',
        difficulty: 'BASIC',
        prompt: 'P1',
        isCorrect: true,
        hintsUsed: 0,
        createdAt: '2026-12-03T20:01:00.000Z',
      },
      storage
    );
    recordLocalGuestAttempt(
      key,
      {
        id: 'att-2',
        exerciseId: 'ex-2',
        mode: 'CLASSIFICATION',
        difficulty: 'INTERMEDIATE',
        prompt: 'P2',
        isCorrect: false,
        hintsUsed: 1,
        createdAt: '2026-12-03T20:02:00.000Z',
      },
      storage
    );
    recordLocalGuestAttempt(
      key,
      {
        id: 'att-3',
        exerciseId: 'ex-3',
        mode: 'CORRECTION',
        difficulty: 'INTERMEDIATE',
        prompt: 'P3',
        isCorrect: true,
        hintsUsed: 2,
        createdAt: '2026-12-03T20:03:00.000Z',
      },
      storage
    );
    const updated = recordLocalGuestAttempt(
      key,
      {
        id: 'att-4',
        exerciseId: 'ex-3',
        mode: 'CORRECTION',
        difficulty: 'CHALLENGE',
        prompt: 'P4',
        isCorrect: true,
        hintsUsed: 0,
        createdAt: '2026-12-03T20:04:00.000Z',
      },
      storage
    );

    expect(updated.identity).toBe('guest');
    expect(updated.totalAttempts).toBe(4);
    expect(updated.correctAttempts).toBe(3);
    expect(updated.accuracy).toBe(75);
    expect(updated.currentStreak).toBe(2);
    expect(updated.bestStreak).toBe(2);
    expect(updated.completedExerciseIds).toEqual(['ex-3', 'ex-1']);
    expect(updated.byMode.CORRECTION).toEqual({ total: 2, correct: 2 });
    expect(updated.byDifficulty.INTERMEDIATE).toEqual({ total: 2, correct: 1 });

    // Persistencia íntegra al recargar desde storage
    const reloaded = loadLocalGuestProgress(key, storage);
    expect(reloaded.totalAttempts).toBe(4);
    expect(reloaded.currentStreak).toBe(2);
  });

  it('usa respaldo local para invitados si el servidor no responde o no tiene intentos', () => {
    const local = buildProgressFromAttempts(
      [
        {
          id: 'att-local-1',
          exerciseId: 'ex-1',
          mode: 'MEMBERSHIP',
          difficulty: 'BASIC',
          prompt: 'P1',
          isCorrect: true,
          hintsUsed: 0,
          createdAt: '2026-12-03T21:00:00.000Z',
        },
      ],
      'guest'
    );

    const offlineGuest = resolveEffectiveProgress(null, local, false);
    expect(offlineGuest.source).toBe('local');
    expect(offlineGuest.progress.totalAttempts).toBe(1);

    const authFallback = resolveEffectiveProgress(null, local, true);
    expect(authFallback.source).toBe('server');
    expect(authFallback.progress.totalAttempts).toBe(0);
  });

  it('extrae DiagnosticResult para DiagnosticPanel desde respuestas CORRECTION, MEMBERSHIP múltiple y CLASSIFICATION', () => {
    const l2Diag = diagnoseGrammarInput(CANONICAL_L2_RECORD.definitionJson, '(()', 'PDA');

    const correctionResponse: EvaluateExerciseResponse = {
      attemptId: 'att-c1',
      exerciseId: 'ex-c1',
      mode: 'CORRECTION',
      isCorrect: false,
      createdAt: '2026-12-03T21:00:00.000Z',
      diagnostic: {
        mode: 'CORRECTION',
        ...l2Diag,
      },
    };
    expect(extractDiagnosticForPanel(correctionResponse)?.halt).toBe(
      'STACK_NOT_EMPTY'
    );

    const multipleMembershipResponse: EvaluateExerciseResponse = {
      attemptId: 'att-m1',
      exerciseId: 'ex-m1',
      mode: 'MEMBERSHIP',
      isCorrect: false,
      createdAt: '2026-12-03T21:00:00.000Z',
      diagnostic: {
        mode: 'MEMBERSHIP',
        accepted: false,
        summary: 'Selección incorrecta',
        falsePositives: ['(()'],
        missingValid: ['(())'],
        primaryFailure: l2Diag,
      },
    };
    expect(extractDiagnosticForPanel(multipleMembershipResponse)?.residualStack).toEqual([
      '(',
    ]);

    const classificationResponse: EvaluateExerciseResponse = {
      attemptId: 'att-cl1',
      exerciseId: 'ex-cl1',
      mode: 'CLASSIFICATION',
      isCorrect: false,
      createdAt: '2026-12-03T21:00:00.000Z',
      diagnostic: {
        mode: 'CLASSIFICATION',
        accepted: false,
        actualType: 'CONTEXT_FREE',
        summary: 'Incorrecto',
      },
    };
    expect(extractDiagnosticForPanel(classificationResponse)).toBeNull();
  });

  it('envía sessionKey consistentemente (body/query y header x-session-key) en endpoints de ejercicios', async () => {
    const fetchMock = vi.fn().mockImplementation(async () => ({
      ok: true,
      status: 200,
      json: async () => ({ ok: true }),
    }));
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    await listExercises({ mode: 'CORRECTION', difficulty: 'INTERMEDIATE' });
    expect(fetchMock.mock.calls[0][0]).toContain(
      '/exercises?mode=CORRECTION&difficulty=INTERMEDIATE'
    );

    await generateNewExercise({
      mode: 'MEMBERSHIP',
      difficulty: 'CHALLENGE',
      grammarType: 'CONTEXT_FREE',
    });
    expect(fetchMock.mock.calls[1][0]).toContain('/exercises/generate');
    expect(JSON.parse(fetchMock.mock.calls[1][1].body as string)).toEqual({
      mode: 'MEMBERSHIP',
      difficulty: 'CHALLENGE',
      grammarType: 'CONTEXT_FREE',
    });

    await evaluateExercise(
      'b0000000-0000-4000-8000-000000000008',
      { correctedInput: '(())' },
      { sessionKey: 'guest-key-abc', hintsUsed: 2, isAuthenticated: false }
    );
    const evalInit = fetchMock.mock.calls[2][1] as RequestInit;
    const evalHeaders = evalInit.headers as Headers;
    expect(evalHeaders.get('x-session-key')).toBe('guest-key-abc');
    expect(JSON.parse(evalInit.body as string)).toEqual({
      answer: { correctedInput: '(())' },
      hintsUsed: 2,
      sessionKey: 'guest-key-abc',
    });

    await fetchExerciseProgress({
      sessionKey: 'guest-key-abc',
      isAuthenticated: false,
    });
    expect(fetchMock.mock.calls[3][0]).toContain(
      '/exercises/progress?sessionKey=guest-key-abc'
    );
    const progressHeaders = (fetchMock.mock.calls[3][1] as RequestInit)
      .headers as Headers;
    expect(progressHeaders.get('x-session-key')).toBe('guest-key-abc');
  });
});
