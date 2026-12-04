import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  extractDiagnosticForPanel,
  getExerciseSimulatorTarget,
  type EvaluateExerciseAnswer,
  type EvaluateExerciseResponse,
  type ExerciseRecord,
} from '../exercises/exerciseService';
import {
  formatAssistantError,
  getProviderBadgeInfo,
  requestAssistantExplain,
  requestAssistantHint,
  sendAssistantChat,
  trimChatHistory,
  type AiInteractionType,
  type AiProvider,
  type AssistantApiResponse,
  type AssistantChatTurn,
  type HintLevel,
} from './assistantService';

interface FeedEntry {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  interactionType?: AiInteractionType;
  provider?: AiProvider;
  fallbackUsed?: boolean;
  latencyMs?: number;
  createdAt: string;
}

interface TutorAssistantPanelProps {
  exercise: ExerciseRecord | null;
  lastEvaluation: EvaluateExerciseResponse | null;
  lastSubmittedAnswer: EvaluateExerciseAnswer | null;
  currentDraftInput?: string;
  sessionKey: string;
  isAuthenticated: boolean;
  hintsUsed: number;
  explainSignal: number;
  onHintUsed: () => void;
}

const INTERACTION_TAG_LABELS: Record<AiInteractionType, string> = {
  HINT_L1: 'Pista Nivel 1 · Conceptual',
  HINT_L2: 'Pista Nivel 2 · Dirigida',
  HINT_L3: 'Pista Nivel 3 · Paso a paso',
  EXPLAIN_ERROR: 'Explicación de diagnóstico',
  CHAT: 'Tutor IA',
};

const QUICK_QUESTIONS: Record<string, string[]> = {
  MEMBERSHIP: [
    '¿Qué condición debe cumplir una cadena válida en este lenguaje?',
    '¿Cómo trazo paso a paso el autómata para verificar pertenencia?',
  ],
  CLASSIFICATION: [
    '¿Cómo distingo una gramática Tipo 3 de una Tipo 2?',
    '¿Por qué un AFD no puede reconocer lenguajes anidados como (^n)^n?',
  ],
  CORRECTION: [
    '¿Qué significa el fallo del diagnóstico sobre mi cadena?',
    '¿Qué cambio mínimo vuelve válida la cadena en esta gramática?',
  ],
};

function makeId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

export default function TutorAssistantPanel({
  exercise,
  lastEvaluation,
  lastSubmittedAnswer,
  currentDraftInput,
  sessionKey,
  isAuthenticated,
  hintsUsed,
  explainSignal,
  onHintUsed,
}: TutorAssistantPanelProps) {
  const [feed, setFeed] = useState<FeedEntry[]>([]);
  const [chatInput, setChatInput] = useState('');
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [slowRequest, setSlowRequest] = useState(false);
  const [errorBanner, setErrorBanner] = useState<{
    message: string;
    isRateLimit: boolean;
    isColdStart: boolean;
  } | null>(null);
  const [lastProviderMeta, setLastProviderMeta] = useState<{
    provider: AiProvider;
    fallbackUsed: boolean;
  } | null>(null);

  const feedEndRef = useRef<HTMLDivElement | null>(null);
  const lastExerciseIdRef = useRef<string | null>(null);
  const lastExplainSignalRef = useRef<number>(explainSignal);

  // Reiniciar hilo contextual al cambiar de ejercicio activo.
  useEffect(() => {
    const nextId = exercise?.id ?? null;
    if (lastExerciseIdRef.current !== nextId) {
      lastExerciseIdRef.current = nextId;
      setFeed([]);
      setErrorBanner(null);
      setChatInput('');
    }
  }, [exercise?.id]);

  // Auto-scroll suave al llegar nuevos mensajes.
  useEffect(() => {
    feedEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [feed.length, busyAction]);

  // Aviso de arranque en frío si una solicitud dura > 4 segundos.
  useEffect(() => {
    if (!busyAction) {
      setSlowRequest(false);
      return;
    }
    const timer = window.setTimeout(() => {
      setSlowRequest(true);
    }, 4000);
    return () => window.clearTimeout(timer);
  }, [busyAction]);

  const activeInput = useMemo(() => {
    if (typeof currentDraftInput === 'string' && exercise?.mode === 'CORRECTION') {
      return currentDraftInput;
    }
    if (!exercise) return undefined;
    if (lastEvaluation) {
      const diag = extractDiagnosticForPanel(lastEvaluation);
      if (diag) return diag.inputText;
    }
    if (typeof exercise.payloadJson.input === 'string') {
      return exercise.payloadJson.input;
    }
    return undefined;
  }, [currentDraftInput, exercise, lastEvaluation]);

  const appendAssistantReply = useCallback((res: AssistantApiResponse) => {
    setLastProviderMeta({
      provider: res.provider,
      fallbackUsed: res.fallbackUsed,
    });
    setFeed((prev) => [
      ...prev,
      {
        id: res.interactionId ?? makeId('ai'),
        role: 'assistant',
        content: res.message,
        interactionType: res.interactionType,
        provider: res.provider,
        fallbackUsed: res.fallbackUsed,
        latencyMs: res.latencyMs,
        createdAt: new Date().toISOString(),
      },
    ]);
  }, []);

  const handleRequestHint = useCallback(
    async (level: HintLevel) => {
      if (!exercise || busyAction) return;
      setBusyAction(`Pista Nivel ${level}`);
      setErrorBanner(null);

      try {
        const res = await requestAssistantHint({
          exerciseId: exercise.id,
          attemptId: lastEvaluation?.attemptId,
          input: activeInput,
          userAttempt: lastSubmittedAnswer ?? undefined,
          level,
          sessionKey,
          isAuthenticated,
        });
        appendAssistantReply(res);
        onHintUsed();
      } catch (err) {
        setErrorBanner(formatAssistantError(err));
      } finally {
        setBusyAction(null);
      }
    },
    [
      exercise,
      busyAction,
      lastEvaluation?.attemptId,
      activeInput,
      lastSubmittedAnswer,
      sessionKey,
      isAuthenticated,
      appendAssistantReply,
      onHintUsed,
    ]
  );

  const handleExplainError = useCallback(async () => {
    if (!exercise || busyAction) return;
    setBusyAction('Explicando diagnóstico');
    setErrorBanner(null);

    const panelDiagnostic = extractDiagnosticForPanel(lastEvaluation);
    const simTarget = getExerciseSimulatorTarget(exercise, lastEvaluation);

    try {
      const res = await requestAssistantExplain({
        exerciseId: exercise.id,
        attemptId: lastEvaluation?.attemptId,
        input: activeInput ?? simTarget.input,
        engine: panelDiagnostic?.engine ?? simTarget.engine,
        diagnostic: lastEvaluation?.diagnostic as unknown as
          | Record<string, unknown>
          | undefined,
        trace: panelDiagnostic?.simulation.steps as unknown as
          | Record<string, unknown>[]
          | undefined,
        sessionKey,
        isAuthenticated,
      });
      appendAssistantReply(res);
    } catch (err) {
      setErrorBanner(formatAssistantError(err));
    } finally {
      setBusyAction(null);
    }
  }, [
    exercise,
    busyAction,
    lastEvaluation,
    activeInput,
    sessionKey,
    isAuthenticated,
    appendAssistantReply,
  ]);

  // Permitir disparar "Explicar mi error" desde el botón dentro de la retroalimentación del ejercicio.
  useEffect(() => {
    if (explainSignal > lastExplainSignalRef.current) {
      lastExplainSignalRef.current = explainSignal;
      void handleExplainError();
    }
  }, [explainSignal, handleExplainError]);

  async function sendChatMessage(rawText: string) {
    const trimmed = rawText.trim();
    if (!trimmed || !exercise || busyAction) return;

    const historyPayload: AssistantChatTurn[] = trimChatHistory(
      feed.map((entry) => ({ role: entry.role, content: entry.content }))
    );

    const userEntry: FeedEntry = {
      id: makeId('user'),
      role: 'user',
      content: trimmed,
      createdAt: new Date().toISOString(),
    };

    setFeed((prev) => [...prev, userEntry]);
    setChatInput('');
    setBusyAction('Respondiendo consulta');
    setErrorBanner(null);

    try {
      const res = await sendAssistantChat({
        message: trimmed,
        history: historyPayload,
        exerciseId: exercise.id,
        attemptId: lastEvaluation?.attemptId,
        input: activeInput,
        diagnostic: lastEvaluation?.diagnostic as unknown as
          | Record<string, unknown>
          | undefined,
        sessionKey,
        isAuthenticated,
      });
      appendAssistantReply(res);
    } catch (err) {
      setErrorBanner(formatAssistantError(err));
    } finally {
      setBusyAction(null);
    }
  }

  function handleSubmitChat(e: FormEvent) {
    e.preventDefault();
    void sendChatMessage(chatInput);
  }

  const providerBadge = lastProviderMeta
    ? getProviderBadgeInfo(lastProviderMeta.provider, lastProviderMeta.fallbackUsed)
    : null;

  const quickPrompts = exercise
    ? QUICK_QUESTIONS[exercise.mode] ?? QUICK_QUESTIONS.MEMBERSHIP
    : [];

  return (
    <aside
      aria-label="Panel del Tutor IA"
      className="flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm xl:sticky xl:top-24 xl:max-h-[calc(100vh-120px)]"
    >
      {/* Encabezado */}
      <div className="border-b border-slate-200 bg-slate-50/90 px-4 py-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-indigo-600 font-mono text-xs font-bold text-white">
              IA
            </span>
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                Tutor Pedagógico IA
              </h2>
              <p className="text-[11px] text-slate-500">
                Fundamentado en el motor determinista
              </p>
            </div>
          </div>

          {providerBadge && providerBadge.isBackup && (
            <span
              title={providerBadge.description}
              className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${providerBadge.badgeClass}`}
            >
              {providerBadge.shortLabel}
            </span>
          )}
        </div>
      </div>

      {/* Acciones socráticas rápidas: Pistas 1/2/3 + Explicar mi error */}
      <div className="space-y-2.5 border-b border-slate-200 p-3.5">
        <div className="flex items-center justify-between text-[11px]">
          <span className="font-bold uppercase tracking-wide text-slate-500">
            Pistas progresivas (socráticas)
          </span>
          <span className="font-mono text-slate-500">
            Usadas: <strong>{hintsUsed}</strong>
          </span>
        </div>

        <div className="grid grid-cols-3 gap-1.5">
          {(
            [
              { level: 1, title: 'Nivel 1', subtitle: 'Conceptual' },
              { level: 2, title: 'Nivel 2', subtitle: 'Dirigida' },
              { level: 3, title: 'Nivel 3', subtitle: 'Paso a paso' },
            ] as const
          ).map((item) => (
            <button
              key={item.level}
              type="button"
              disabled={!exercise || Boolean(busyAction)}
              onClick={() => void handleRequestHint(item.level)}
              className="flex flex-col items-center rounded-xl border border-indigo-200 bg-indigo-50/60 px-2 py-2 text-center transition hover:bg-indigo-100 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <span className="text-xs font-bold text-indigo-800">
                Pista {item.title}
              </span>
              <span className="text-[10px] text-indigo-600/90">
                {item.subtitle}
              </span>
            </button>
          ))}
        </div>

        <button
          type="button"
          disabled={!exercise || Boolean(busyAction)}
          onClick={() => void handleExplainError()}
          className={`flex w-full items-center justify-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-50 ${
            lastEvaluation && !lastEvaluation.isCorrect
              ? 'bg-rose-600 text-white shadow-2xs hover:bg-rose-700'
              : 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
          }`}
        >
          <span>
            {lastEvaluation && !lastEvaluation.isCorrect
              ? 'Explicar mi error (con diagnóstico real)'
              : 'Explicar diagnóstico del ejercicio'}
          </span>
        </button>
      </div>

      {/* Hilo de conversación */}
      <div className="min-h-[240px] flex-1 space-y-3 overflow-y-auto bg-slate-50/40 p-3.5">
        {feed.length === 0 ? (
          <div className="space-y-3 rounded-xl border border-dashed border-slate-300 bg-white p-4 text-xs text-slate-600">
            <p className="font-semibold text-slate-800">
              ¿Necesitas una guía sin perder el rigor formal?
            </p>
            <p className="leading-relaxed text-slate-500">
              Pide una <strong>Pista Nivel 1</strong> conceptual, evalúa tu
              respuesta para usar <strong>Explicar mi error</strong> o haz una
              pregunta directa sobre el ejercicio activo.
            </p>

            {quickPrompts.length > 0 && (
              <div className="space-y-1.5 pt-1">
                <span className="block text-[10px] font-bold uppercase tracking-wide text-slate-400">
                  Preguntas sugeridas
                </span>
                {quickPrompts.map((q) => (
                  <button
                    key={q}
                    type="button"
                    disabled={!exercise || Boolean(busyAction)}
                    onClick={() => void sendChatMessage(q)}
                    className="block w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-left text-[11px] font-medium text-slate-700 transition hover:border-indigo-300 hover:bg-indigo-50/60 hover:text-indigo-800 disabled:opacity-50"
                  >
                    {q}
                  </button>
                ))}
              </div>
            )}
          </div>
        ) : (
          feed.map((entry) => {
            const isUser = entry.role === 'user';
            const entryBadge =
              !isUser && entry.provider
                ? getProviderBadgeInfo(entry.provider, entry.fallbackUsed)
                : null;

            return (
              <div
                key={entry.id}
                className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
              >
                <div
                  className={`max-w-[94%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed shadow-2xs ${
                    isUser
                      ? 'bg-indigo-600 text-white'
                      : 'border border-slate-200 bg-white text-slate-800'
                  }`}
                >
                  {!isUser && entry.interactionType && (
                    <div className="mb-1.5 flex flex-wrap items-center justify-between gap-1.5 border-b border-slate-100 pb-1">
                      <span className="text-[10px] font-bold uppercase tracking-wide text-indigo-700">
                        {INTERACTION_TAG_LABELS[entry.interactionType]}
                      </span>
                      {entryBadge && entryBadge.isBackup && (
                        <span
                          title={entryBadge.description}
                          className={`rounded-full border px-1.5 py-0.5 text-[9px] font-semibold ${entryBadge.badgeClass}`}
                        >
                          {entryBadge.shortLabel}
                        </span>
                      )}
                    </div>
                  )}

                  <div className="whitespace-pre-wrap break-words">
                    {entry.content}
                  </div>
                </div>
              </div>
            );
          })
        )}

        {busyAction && (
          <div
            role="status"
            className="rounded-xl border border-indigo-200 bg-indigo-50/70 px-3 py-2.5 text-xs text-indigo-800"
          >
            <div className="flex items-center gap-2 font-semibold">
              <span className="h-2 w-2 animate-pulse rounded-full bg-indigo-600" />
              <span>{busyAction}...</span>
            </div>
            {slowRequest && (
              <p className="mt-1 text-[11px] text-indigo-700/90">
                El servidor gratuito puede estar saliendo de reposo (arranque en
                frío). Gracias por esperar unos segundos...
              </p>
            )}
          </div>
        )}

        {errorBanner && (
          <div
            role="alert"
            className={`rounded-xl border px-3 py-2.5 text-xs ${
              errorBanner.isRateLimit
                ? 'border-amber-300 bg-amber-50 text-amber-900'
                : 'border-rose-200 bg-rose-50 text-rose-800'
            }`}
          >
            <div className="flex items-start justify-between gap-2">
              <p className="leading-relaxed">{errorBanner.message}</p>
              <button
                type="button"
                onClick={() => setErrorBanner(null)}
                aria-label="Cerrar error del tutor"
                className="shrink-0 text-[11px] font-bold opacity-70 hover:opacity-100"
              >
                ✕
              </button>
            </div>
          </div>
        )}

        <div ref={feedEndRef} />
      </div>

      {/* Formulario de chat contextual */}
      <form
        onSubmit={handleSubmitChat}
        className="border-t border-slate-200 bg-white p-3"
      >
        <div className="flex items-center gap-2">
          <label htmlFor="tutor-chat-input" className="sr-only">
            Pregunta al Tutor IA sobre el ejercicio activo
          </label>
          <input
            id="tutor-chat-input"
            type="text"
            value={chatInput}
            onChange={(e) => setChatInput(e.target.value)}
            disabled={!exercise || Boolean(busyAction)}
            maxLength={1000}
            placeholder={
              exercise
                ? 'Pregunta sobre este ejercicio...'
                : 'Selecciona un ejercicio primero'
            }
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs text-slate-900 outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 disabled:bg-slate-50"
          />
          <button
            type="submit"
            disabled={!exercise || !chatInput.trim() || Boolean(busyAction)}
            className="shrink-0 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-45"
          >
            Enviar
          </button>
        </div>
        <div className="mt-1.5 flex items-center justify-between text-[10px] text-slate-400">
          <span>Contexto acotado a los últimos 6 mensajes</span>
          {feed.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setFeed([]);
                setErrorBanner(null);
              }}
              className="font-semibold text-slate-500 hover:text-slate-700"
            >
              Limpiar hilo
            </button>
          )}
        </div>
      </form>
    </aside>
  );
}
