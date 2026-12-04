import type { SimulationEngine } from '@grammalab/formal-engine';
import { ApiError, apiRequest } from '../../api/client';
import type { StoredGrammarDefinition } from '../grammars/types';

export type AiProvider = 'GEMINI' | 'GROQ' | 'FALLBACK_DETERMINISTIC';

export type AiInteractionType =
  | 'HINT_L1'
  | 'HINT_L2'
  | 'HINT_L3'
  | 'EXPLAIN_ERROR'
  | 'CHAT';

export type HintLevel = 1 | 2 | 3;

export interface AssistantChatTurn {
  role: 'user' | 'assistant';
  content: string;
}

export interface AssistantApiResponse {
  interactionId: string | null;
  interactionType: AiInteractionType;
  message: string;
  provider: AiProvider;
  model: string | null;
  fallbackUsed: boolean;
  latencyMs: number;
  formalContext?: {
    chomskyType?: string | null;
    accepted?: boolean;
    halt?: string;
  };
}

export interface AssistantHintRequest {
  exerciseId?: string;
  attemptId?: string;
  grammarId?: string;
  grammar?: StoredGrammarDefinition;
  input?: string;
  userAttempt?: unknown;
  level: HintLevel;
  sessionKey?: string;
  isAuthenticated?: boolean;
}

export interface AssistantExplainRequest {
  exerciseId?: string;
  attemptId?: string;
  grammarId?: string;
  grammar?: StoredGrammarDefinition;
  input?: string;
  engine?: SimulationEngine;
  diagnostic?: Record<string, unknown>;
  trace?: Record<string, unknown>[];
  sessionKey?: string;
  isAuthenticated?: boolean;
}

export interface AssistantChatRequest {
  message: string;
  history?: AssistantChatTurn[];
  exerciseId?: string;
  attemptId?: string;
  grammarId?: string;
  grammar?: StoredGrammarDefinition;
  input?: string;
  diagnostic?: Record<string, unknown>;
  sessionKey?: string;
  isAuthenticated?: boolean;
}

export interface ProviderBadgeInfo {
  label: string;
  shortLabel: string;
  isBackup: boolean;
  badgeClass: string;
  description: string;
}

export interface FormattedAssistantError {
  message: string;
  isRateLimit: boolean;
  isColdStart: boolean;
}

export const MAX_CLIENT_CHAT_HISTORY = 6;
const MAX_TURN_CONTENT_LENGTH = 1500;
const MAX_USER_MESSAGE_LENGTH = 1000;

export function trimChatHistory(
  turns: AssistantChatTurn[],
  limit = MAX_CLIENT_CHAT_HISTORY
): AssistantChatTurn[] {
  return turns
    .map((turn) => ({
      role: turn.role,
      content: turn.content.trim().slice(0, MAX_TURN_CONTENT_LENGTH),
    }))
    .filter((turn) => turn.content.length > 0)
    .slice(-limit);
}

export function getProviderBadgeInfo(
  provider: AiProvider,
  fallbackUsed = provider !== 'GEMINI'
): ProviderBadgeInfo {
  if (provider === 'FALLBACK_DETERMINISTIC') {
    return {
      label: 'Respaldo determinista',
      shortLabel: 'Modo determinista',
      isBackup: true,
      badgeClass: 'border-slate-300 bg-slate-100 text-slate-700',
      description:
        'Operando en modo respaldo determinista basado en @grammalab/formal-engine (sin proveedores IA externos).',
    };
  }

  if (provider === 'GROQ' || fallbackUsed) {
    return {
      label: 'Modo respaldo · Groq',
      shortLabel: 'Respaldo Groq',
      isBackup: true,
      badgeClass: 'border-amber-200 bg-amber-50 text-amber-800',
      description:
        'Conmutación automática al proveedor gratuito de respaldo (Groq Cloud).',
    };
  }

  return {
    label: 'Gemini',
    shortLabel: 'Gemini',
    isBackup: false,
    badgeClass: 'border-indigo-200 bg-indigo-50 text-indigo-700',
    description: 'Respuesta generada con Google AI Studio (Gemini).',
  };
}

export function formatAssistantError(error: unknown): FormattedAssistantError {
  if (error instanceof ApiError) {
    if (error.status === 429) {
      return {
        message:
          'Alcanzaste el límite temporal del Tutor IA (15 consultas por minuto). Espera unos segundos e intenta nuevamente.',
        isRateLimit: true,
        isColdStart: false,
      };
    }
    if (error.status >= 500) {
      return {
        message:
          'El servidor de GrammaLab encontró un error temporal o está iniciando. Intenta de nuevo en unos segundos.',
        isRateLimit: false,
        isColdStart: true,
      };
    }
    return {
      message: error.message,
      isRateLimit: false,
      isColdStart: false,
    };
  }

  if (error instanceof Error) {
    const looksLikeColdStart =
      /tardó demasiado|iniciando|timeout|abort/i.test(error.message);
    return {
      message: looksLikeColdStart
        ? 'El servidor está iniciando (arranque en frío) o tardó demasiado en responder. Espera un momento y reintenta.'
        : error.message,
      isRateLimit: false,
      isColdStart: looksLikeColdStart,
    };
  }

  return {
    message: 'No se pudo consultar al Tutor IA. Verifica tu conexión e intenta de nuevo.',
    isRateLimit: false,
    isColdStart: false,
  };
}

function serializeGrammarDto(grammar: StoredGrammarDefinition) {
  return {
    nonTerminals: grammar.nonTerminals,
    terminals: grammar.terminals,
    startSymbol: grammar.startSymbol,
    productions: grammar.productions.map((p) => ({
      left: p.left,
      right: [...p.right],
    })),
    ...(grammar.pdaConfig
      ? { pdaConfig: grammar.pdaConfig as unknown as Record<string, unknown> }
      : {}),
  };
}

function buildGuestHeaders(
  sessionKey?: string,
  isAuthenticated?: boolean
): Record<string, string> {
  if (!isAuthenticated && sessionKey) {
    return { 'x-session-key': sessionKey };
  }
  return {};
}

export async function requestAssistantHint(
  params: AssistantHintRequest
): Promise<AssistantApiResponse> {
  const body: Record<string, unknown> = { level: params.level };

  if (params.exerciseId) body.exerciseId = params.exerciseId;
  if (params.attemptId) body.attemptId = params.attemptId;
  if (params.grammarId) body.grammarId = params.grammarId;
  if (!params.exerciseId && params.grammar) {
    body.grammar = serializeGrammarDto(params.grammar);
  }
  if (typeof params.input === 'string') body.input = params.input.slice(0, 200);
  if (params.userAttempt !== undefined) body.userAttempt = params.userAttempt;
  if (!params.isAuthenticated && params.sessionKey) {
    body.sessionKey = params.sessionKey;
  }

  return apiRequest<AssistantApiResponse>('/assistant/hint', {
    method: 'POST',
    headers: buildGuestHeaders(params.sessionKey, params.isAuthenticated),
    body: JSON.stringify(body),
  });
}

export async function requestAssistantExplain(
  params: AssistantExplainRequest
): Promise<AssistantApiResponse> {
  const body: Record<string, unknown> = {};

  if (params.exerciseId) body.exerciseId = params.exerciseId;
  if (params.attemptId) body.attemptId = params.attemptId;
  if (params.grammarId) body.grammarId = params.grammarId;
  if (!params.exerciseId && params.grammar) {
    body.grammar = serializeGrammarDto(params.grammar);
  }
  if (typeof params.input === 'string') body.input = params.input.slice(0, 200);
  if (params.engine) body.engine = params.engine;
  if (params.diagnostic) body.diagnostic = params.diagnostic;
  if (Array.isArray(params.trace) && params.trace.length > 0) {
    body.trace = params.trace.slice(0, 20);
  }
  if (!params.isAuthenticated && params.sessionKey) {
    body.sessionKey = params.sessionKey;
  }

  return apiRequest<AssistantApiResponse>('/assistant/explain', {
    method: 'POST',
    headers: buildGuestHeaders(params.sessionKey, params.isAuthenticated),
    body: JSON.stringify(body),
  });
}

export async function sendAssistantChat(
  params: AssistantChatRequest
): Promise<AssistantApiResponse> {
  const trimmedMessage = params.message.trim().slice(0, MAX_USER_MESSAGE_LENGTH);
  if (!trimmedMessage) {
    throw new Error('Escribe una pregunta antes de enviar.');
  }

  const body: Record<string, unknown> = {
    message: trimmedMessage,
  };

  const compactHistory = params.history ? trimChatHistory(params.history) : [];
  if (compactHistory.length > 0) {
    body.history = compactHistory;
  }

  if (params.exerciseId) body.exerciseId = params.exerciseId;
  if (params.attemptId) body.attemptId = params.attemptId;
  if (params.grammarId) body.grammarId = params.grammarId;
  if (!params.exerciseId && params.grammar) {
    body.grammar = serializeGrammarDto(params.grammar);
  }
  if (typeof params.input === 'string') body.input = params.input.slice(0, 200);
  if (params.diagnostic) body.diagnostic = params.diagnostic;
  if (!params.isAuthenticated && params.sessionKey) {
    body.sessionKey = params.sessionKey;
  }

  return apiRequest<AssistantApiResponse>('/assistant/chat', {
    method: 'POST',
    headers: buildGuestHeaders(params.sessionKey, params.isAuthenticated),
    body: JSON.stringify(body),
  });
}
