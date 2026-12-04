import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../api/client';
import {
  MAX_CLIENT_CHAT_HISTORY,
  formatAssistantError,
  getProviderBadgeInfo,
  requestAssistantExplain,
  requestAssistantHint,
  sendAssistantChat,
  trimChatHistory,
  type AssistantChatTurn,
} from './assistantService';

const originalFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = originalFetch;
  vi.restoreAllMocks();
});

describe('assistantService (Subfase 3.4)', () => {
  it('recorta el historial de chat a un máximo de 6 mensajes eliminando vacíos', () => {
    const turns: AssistantChatTurn[] = [
      ...Array.from({ length: 9 }, (_, idx) => ({
        role: (idx % 2 === 0 ? 'user' : 'assistant') as 'user' | 'assistant',
        content: `  Turno ${idx + 1}  `,
      })),
      { role: 'user', content: '   ' },
    ];

    const trimmed = trimChatHistory(turns);
    expect(trimmed).toHaveLength(MAX_CLIENT_CHAT_HISTORY);
    expect(trimmed[0].content).toBe('Turno 4');
    expect(trimmed[5].content).toBe('Turno 9');
  });

  it('muestra badge de respaldo discreto para GROQ y FALLBACK_DETERMINISTIC, pero no para GEMINI', () => {
    const gemini = getProviderBadgeInfo('GEMINI', false);
    expect(gemini.isBackup).toBe(false);

    const groq = getProviderBadgeInfo('GROQ', true);
    expect(groq.isBackup).toBe(true);
    expect(groq.label).toContain('Groq');

    const deterministic = getProviderBadgeInfo('FALLBACK_DETERMINISTIC', true);
    expect(deterministic.isBackup).toBe(true);
    expect(deterministic.shortLabel).toContain('determinista');
  });

  it('formatea errores 429 (rate-limit) y cold start de manera amigable en español', () => {
    const rateLimit = formatAssistantError(
      new ApiError('ThrottlerException: Too Many Requests', 429)
    );
    expect(rateLimit.isRateLimit).toBe(true);
    expect(rateLimit.message).toContain('15 consultas');

    const coldStart = formatAssistantError(
      new Error(
        'El servidor tardó demasiado en responder. Puede estar iniciando; intenta nuevamente.'
      )
    );
    expect(coldStart.isColdStart).toBe(true);
    expect(coldStart.message).toContain('arranque en frío');
  });

  it('invoca únicamente los endpoints proxy /api/assistant/* con sessionKey y máx. 6 mensajes', async () => {
    const fetchMock = vi.fn().mockImplementation(async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        interactionId: 'int-1',
        interactionType: 'HINT_L1',
        message: 'Observa el tope de la pila.',
        provider: 'GROQ',
        model: 'llama-3.3-70b-versatile',
        fallbackUsed: true,
        latencyMs: 120,
      }),
    }));
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    await requestAssistantHint({
      exerciseId: 'b0000000-0000-4000-8000-000000000008',
      input: '(()',
      level: 1,
      sessionKey: 'guest-ai-1',
      isAuthenticated: false,
    });
    expect(fetchMock.mock.calls[0][0]).toMatch(/\/api\/assistant\/hint$/);
    expect(fetchMock.mock.calls[0][0]).not.toContain('googleapis');
    expect(fetchMock.mock.calls[0][0]).not.toContain('groq.com');
    const hintInit = fetchMock.mock.calls[0][1] as RequestInit;
    expect((hintInit.headers as Headers).get('x-session-key')).toBe('guest-ai-1');
    expect(JSON.parse(hintInit.body as string)).toEqual({
      level: 1,
      exerciseId: 'b0000000-0000-4000-8000-000000000008',
      input: '(()',
      sessionKey: 'guest-ai-1',
    });

    await requestAssistantExplain({
      exerciseId: 'b0000000-0000-4000-8000-000000000008',
      attemptId: 'd0000000-0000-4000-8000-000000000001',
      input: '(()',
      engine: 'PDA',
      diagnostic: { halt: 'STACK_NOT_EMPTY' },
      sessionKey: 'guest-ai-1',
      isAuthenticated: false,
    });
    expect(fetchMock.mock.calls[1][0]).toMatch(/\/api\/assistant\/explain$/);

    const longHistory: AssistantChatTurn[] = Array.from({ length: 10 }, (_, i) => ({
      role: i % 2 === 0 ? 'user' : 'assistant',
      content: `Msg ${i + 1}`,
    }));
    await sendAssistantChat({
      message: '¿Por qué falló?',
      history: longHistory,
      exerciseId: 'b0000000-0000-4000-8000-000000000008',
      sessionKey: 'guest-ai-1',
      isAuthenticated: false,
    });
    expect(fetchMock.mock.calls[2][0]).toMatch(/\/api\/assistant\/chat$/);
    const chatBody = JSON.parse(fetchMock.mock.calls[2][1].body as string);
    expect(chatBody.history).toHaveLength(6);
    expect(chatBody.history[0].content).toBe('Msg 5');
    expect(chatBody.sessionKey).toBe('guest-ai-1');
  });
});
