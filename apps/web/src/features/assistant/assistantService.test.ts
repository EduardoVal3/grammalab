import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../api/client';
import { OFFICIAL_EXERCISES_FALLBACK } from '../exercises/exerciseService';
import {
  MAX_CHAT_MESSAGES_PER_EXERCISE,
  isUuid,
  normalizeMathNotation,
  requestTutorChat,
  requestTutorExplain,
  requestTutorHint,
  sanitizeTutorMessage,
} from './assistantService';

describe('Tutor assistant service (Subfase 5.4)', () => {
  beforeEach(() => {
    vi.stubGlobal('window', {
      setTimeout: globalThis.setTimeout.bind(globalThis),
      clearTimeout: globalThis.clearTimeout.bind(globalThis),
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('sanitizes formal notation and strips any forbidden provider or infra jargon', () => {
    const raw =
      'Usando Gemini y Groq sobre PostgreSQL en Render con @grammalab/formal-engine (UNAH ISC 312, Subfase 5.4, pdaConfig, sessionKey, cold start), el estado q1 pasó a q2 con [Z] y FALLBACK_DETERMINISTIC.';
    const clean = sanitizeTutorMessage(raw);
    expect(clean).toContain('q₁');
    expect(clean).toContain('q₂');
    expect(clean).toContain('⊥');
    expect(clean).not.toMatch(
      /Gemini|Groq|PostgreSQL|Render|@grammalab|UNAH|ISC|FALLBACK_DETERMINISTIC|Subfase|pdaConfig|sessionKey|cold start/i,
    );
  });

  it('converts LaTeX delimiters and commands into clean Unicode mathematical notation', () => {
    const latexSample =
      'La gramática $G = (V, \\Sigma, P, S)$ de $L_1$ sobre $\\{a, b\\}^*$ usa $\\delta(q_0, a) = q_1$, pasa a $q_2$, acepta $\\varepsilon$ y $a^n b^n$, y S \\rightarrow aS (`accepted=true`) (#0).';
    const normalized = normalizeMathNotation(latexSample);
    expect(normalized).toContain('G = (V, Σ, P, S)');
    expect(normalized).toContain('L₁');
    expect(normalized).toContain('{a, b}*');
    expect(normalized).toContain('δ(q₀, a) = q₁');
    expect(normalized).toContain('q₂');
    expect(normalized).toContain('ε');
    expect(normalized).toContain('aⁿ bⁿ');
    expect(normalized).toContain('S → aS');
    expect(normalized).not.toMatch(/\$|\\Sigma|\\delta|\\varepsilon|\\rightarrow|\\\{/);

    const sanitized = sanitizeTutorMessage(latexSample);
    expect(sanitized).not.toContain('accepted=true');
    expect(sanitized).not.toContain('#0');
  });

  it('calls /api/assistant/hint, /explain, and /chat with strict DTO payloads and max 6 chat history turns', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const l2Exercise = OFFICIAL_EXERCISES_FALLBACK[7];

    // 1. Hint request with UUID exerciseId
    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          interactionId: 'f0000000-0000-4000-8000-000000000001',
          interactionType: 'HINT_L1',
          message: 'Observa qué símbolo queda en la pila.',
          provider: 'GEMINI',
          model: 'gemini-2.5-flash',
          fallbackUsed: false,
          latencyMs: 120,
        }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      ),
    );

    const hintRes = await requestTutorHint({
      exerciseId: l2Exercise.id,
      grammarId: l2Exercise.grammarId,
      grammar: l2Exercise.grammar.definitionJson,
      mode: 'CORRECTION',
      input: '(()',
      level: 1,
      isAuthenticated: false,
      sessionKey: 'guest-tutor-1',
    });

    expect(hintRes.message).toBe('Observa qué símbolo queda en la pila.');
    expect(hintRes.isDirectFormalGuide).toBe(false);

    const hintBody = JSON.parse(String((fetchMock.mock.calls[0][1] as RequestInit).body));
    expect(hintBody).toEqual({
      level: 1,
      exerciseId: l2Exercise.id,
      input: '(()',
      sessionKey: 'guest-tutor-1',
    });

    // 2. Explain request for a local non-UUID exercise sends sanitized grammar instead of invalid UUID
    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          interactionId: null,
          interactionType: 'EXPLAIN_ERROR',
          message: 'Queda un paréntesis sin cerrar en q1.',
          provider: 'FALLBACK_DETERMINISTIC',
          model: null,
          fallbackUsed: true,
          latencyMs: 5,
        }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      ),
    );

    const explainRes = await requestTutorExplain({
      exerciseId: 'local-ex-123',
      grammarId: l2Exercise.grammarId,
      grammar: l2Exercise.grammar.definitionJson,
      input: '(()',
      engine: 'PDA',
      isAuthenticated: false,
      sessionKey: 'guest-tutor-1',
    });

    expect(explainRes.message).toContain('q₁');
    expect(explainRes.isDirectFormalGuide).toBe(true);
    const explainBody = JSON.parse(String((fetchMock.mock.calls[1][1] as RequestInit).body));
    expect(explainBody.exerciseId).toBeUndefined();
    expect(explainBody.grammarId).toBe(l2Exercise.grammarId);
    expect(explainBody.grammar).toBeDefined();

    // 3. Chat request trims history to MAX_CHAT_MESSAGES_PER_EXERCISE (6)
    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          interactionId: 'f0000000-0000-4000-8000-000000000002',
          interactionType: 'CHAT',
          message: 'Cada apertura requiere su cierre.',
          provider: 'GROQ',
          model: 'llama-3.3-70b-versatile',
          fallbackUsed: true,
          latencyMs: 240,
        }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      ),
    );

    const longHistory = Array.from({ length: 10 }, (_, idx) => ({
      role: idx % 2 === 0 ? ('user' as const) : ('assistant' as const),
      content: `Turno ${idx + 1}`,
    }));

    const chatRes = await requestTutorChat({
      message: '¿Por qué falla?',
      history: longHistory,
      exerciseId: l2Exercise.id,
      grammar: l2Exercise.grammar.definitionJson,
      input: '(()',
      isAuthenticated: true,
      sessionKey: 'guest-tutor-1',
    });

    expect(chatRes.message).toBe('Cada apertura requiere su cierre.');
    const chatBody = JSON.parse(String((fetchMock.mock.calls[2][1] as RequestInit).body));
    expect(chatBody.history).toHaveLength(MAX_CHAT_MESSAGES_PER_EXERCISE);
    expect(chatBody.history[0].content).toBe('Turno 5');
    expect(chatBody.sessionKey).toBeUndefined();
    expect(isUuid(l2Exercise.id)).toBe(true);
    expect(isUuid('local-ex-123')).toBe(false);
  });

  it('provides non-spoiling local deterministic hints on network error and surfaces HTTP 429 cleanly', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    // Network failure -> local Socratic Level 1 hint on CLASSIFICATION does NOT leak Tipo 2 / Tipo 3
    fetchMock.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    const classEx = OFFICIAL_EXERCISES_FALLBACK[4];
    const offlineHint = await requestTutorHint({
      exerciseId: classEx.id,
      grammar: classEx.grammar.definitionJson,
      mode: 'CLASSIFICATION',
      level: 1,
      isAuthenticated: false,
      sessionKey: 'guest-offline',
    });
    expect(offlineHint.isDirectFormalGuide).toBe(true);
    expect(offlineHint.message).not.toMatch(/Tipo 2|Tipo 3|CONTEXT_FREE|es regular|libre de contexto/i);

    // HTTP 429 rate-limit propagates friendly Spanish ApiError
    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ statusCode: 429, message: 'ThrottlerException: Too Many Requests' }), {
        status: 429,
        headers: { 'content-type': 'application/json' },
      }),
    );

    await expect(
      requestTutorChat({
        message: 'Hola',
        history: [],
        exerciseId: classEx.id,
        grammar: classEx.grammar.definitionJson,
        isAuthenticated: false,
        sessionKey: 'guest-offline',
      }),
    ).rejects.toThrow(ApiError);
  });
});
