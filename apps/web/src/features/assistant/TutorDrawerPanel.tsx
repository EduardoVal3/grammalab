import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
} from 'react';
import { ApiError } from '../../api/client';
import {
  AlertPinIcon,
  ArrowRightIcon,
  CloseMarkIcon,
} from '../../components/ui/PaperIcons';
import { useSession } from '../../context/SessionContext';
import type {
  EvaluateExerciseResponse,
  ExerciseRecord,
} from '../exercises/exerciseService';
import {
  MAX_CHAT_MESSAGES_PER_EXERCISE,
  requestTutorChat,
  requestTutorExplain,
  requestTutorHint,
  type ChatTurn,
} from './assistantService';

interface TutorDrawerPanelProps {
  exercise: ExerciseRecord;
  evaluation: EvaluateExerciseResponse | null;
  currentInput?: string;
  userAttempt?: unknown;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  onHintUsed: (level: 1 | 2 | 3) => void;
  explainTriggerSeq: number;
}

type TutorTab = 'hints' | 'explain' | 'chat';

interface ExerciseTutorState {
  activeLevel: 1 | 2 | 3;
  hintsByLevel: Partial<Record<1 | 2 | 3, string>>;
  explanation: string | null;
  chatTurns: ChatTurn[];
}

const HINT_LEVEL_TABS: Array<{ level: 1 | 2 | 3; label: string; subtitle: string }> = [
  { level: 1, label: 'Nivel 1', subtitle: 'Conceptual' },
  { level: 2, label: 'Nivel 2', subtitle: 'Dirigida' },
  { level: 3, label: 'Nivel 3', subtitle: 'Paso a paso' },
];

function createEmptyTutorState(): ExerciseTutorState {
  return {
    activeLevel: 1,
    hintsByLevel: {},
    explanation: null,
    chatTurns: [],
  };
}

function renderInlineFormatting(text: string): ReactNode[] {
  const parts = text.split(/(`[^`]+`|\*\*[^*\n]+\*\*)/g);
  return parts.map((part, index) => {
    if (part.startsWith('`') && part.endsWith('`') && part.length >= 2) {
      return (
        <code
          key={index}
          className="type-mono rounded-[1px] border border-[var(--kraft-seam)]/40 bg-[var(--pulp-shaded)] px-1 py-0.5 text-xs font-bold text-[var(--ink-charcoal)]"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    if (part.startsWith('**') && part.endsWith('**') && part.length >= 4) {
      return (
        <strong key={index} className="font-bold text-[var(--ink-charcoal)]">
          {renderInlineFormatting(part.slice(2, -2))}
        </strong>
      );
    }
    return <span key={index}>{part}</span>;
  });
}

type MarkdownBlock =
  | { kind: 'heading'; text: string }
  | { kind: 'ul'; items: string[] }
  | { kind: 'ol'; items: string[] }
  | { kind: 'p'; lines: string[] };

function parseTutorBlocks(text: string): MarkdownBlock[] {
  const rawLines = text.split(/\r?\n/);
  const blocks: MarkdownBlock[] = [];
  let currentParagraph: string[] = [];
  let currentList: { kind: 'ul' | 'ol'; items: string[] } | null = null;

  const flushParagraph = () => {
    if (currentParagraph.length > 0) {
      blocks.push({ kind: 'p', lines: currentParagraph });
      currentParagraph = [];
    }
  };

  const flushList = () => {
    if (currentList) {
      blocks.push(currentList);
      currentList = null;
    }
  };

  for (const rawLine of rawLines) {
    const line = rawLine.trim();
    if (!line) {
      flushParagraph();
      flushList();
      continue;
    }

    const headingMatch = line.match(/^#{1,4}\s+(.+)$/);
    if (headingMatch) {
      flushParagraph();
      flushList();
      blocks.push({ kind: 'heading', text: headingMatch[1].trim() });
      continue;
    }

    const bulletMatch = line.match(/^[-*•]\s+(.+)$/);
    if (bulletMatch) {
      flushParagraph();
      if (!currentList || currentList.kind !== 'ul') {
        flushList();
        currentList = { kind: 'ul', items: [] };
      }
      currentList.items.push(bulletMatch[1].trim());
      continue;
    }

    const orderedMatch = line.match(/^\d+[.)]\s+(.+)$/);
    if (orderedMatch) {
      flushParagraph();
      if (!currentList || currentList.kind !== 'ol') {
        flushList();
        currentList = { kind: 'ol', items: [] };
      }
      currentList.items.push(orderedMatch[1].trim());
      continue;
    }

    flushList();
    currentParagraph.push(line);
  }

  flushParagraph();
  flushList();
  return blocks;
}

function RichTutorText({ text }: { text: string }) {
  const blocks = useMemo(() => parseTutorBlocks(text), [text]);

  return (
    <div className="space-y-2.5 text-sm leading-relaxed text-[var(--ink-muted)]">
      {blocks.map((block, bIdx) => {
        if (block.kind === 'heading') {
          return (
            <h3
              key={bIdx}
              className="mt-3 mb-1 text-sm font-bold leading-snug text-[var(--ink-charcoal)] first:mt-0"
            >
              {renderInlineFormatting(block.text)}
            </h3>
          );
        }

        if (block.kind === 'ul') {
          return (
            <ul key={bIdx} className="m-0 list-disc space-y-1.5 pl-4">
              {block.items.map((item, idx) => (
                <li key={idx}>{renderInlineFormatting(item)}</li>
              ))}
            </ul>
          );
        }

        if (block.kind === 'ol') {
          return (
            <ol key={bIdx} className="m-0 list-decimal space-y-1.5 pl-5">
              {block.items.map((item, idx) => (
                <li key={idx}>{renderInlineFormatting(item)}</li>
              ))}
            </ol>
          );
        }

        return (
          <p key={bIdx} className="m-0">
            {block.lines.map((line, lIdx) => (
              <span key={lIdx}>
                {lIdx > 0 && ' '}
                {renderInlineFormatting(line)}
              </span>
            ))}
          </p>
        );
      })}
    </div>
  );
}

function LoadingPaperBars() {
  return (
    <div className="space-y-2 py-1" aria-label="Consultando al tutor">
      <div className="h-3 w-11/12 rounded-[1px] bg-[var(--pulp-shaded)] animate-pulse" />
      <div className="h-3 w-4/5 rounded-[1px] bg-[var(--pulp-shaded)] animate-pulse" />
      <div className="h-3 w-2/3 rounded-[1px] bg-[var(--pulp-shaded)] animate-pulse" />
    </div>
  );
}

export default function TutorDrawerPanel({
  exercise,
  evaluation,
  currentInput,
  userAttempt,
  mobileOpen,
  onCloseMobile,
  onHintUsed,
  explainTriggerSeq,
}: TutorDrawerPanelProps) {
  const { isAuthenticated, sessionKey } = useSession();

  const [activeTab, setActiveTab] = useState<TutorTab>('hints');
  const [stateByExercise, setStateByExercise] = useState<Record<string, ExerciseTutorState>>({});
  const [loadingHint, setLoadingHint] = useState(false);
  const [loadingExplain, setLoadingExplain] = useState(false);
  const [loadingChat, setLoadingChat] = useState(false);
  const [chatInput, setChatInput] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const lastExplainSeqRef = useRef(0);
  const chatScrollRef = useRef<HTMLDivElement | null>(null);
  const composerRef = useRef<HTMLTextAreaElement | null>(null);
  const drawerRef = useRef<HTMLElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const prevChatLengthRef = useRef(0);

  const currentState = stateByExercise[exercise.id] ?? createEmptyTutorState();
  const hintsLoadedCount = Object.keys(currentState.hintsByLevel).length;
  const userMessageCount = currentState.chatTurns.filter((t) => t.role === 'user').length;
  const remainingMessages = Math.max(0, MAX_CHAT_MESSAGES_PER_EXERCISE - userMessageCount);

  const updateExerciseTutorState = useCallback(
    (exerciseId: string, updater: (prev: ExerciseTutorState) => ExerciseTutorState) => {
      setStateByExercise((prev) => ({
        ...prev,
        [exerciseId]: updater(prev[exerciseId] ?? createEmptyTutorState()),
      }));
    },
    [],
  );

  // Al cambiar de ejercicio, limpiar mensajes transitorios sin perder historial guardado por id
  useEffect(() => {
    setErrorMsg(null);
    setChatInput('');
    prevChatLengthRef.current = (stateByExercise[exercise.id]?.chatTurns.length ?? 0);
  }, [exercise.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // Ajustar altura del textarea del compositor
  useEffect(() => {
    const el = composerRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 96)}px`;
  }, [chatInput]);

  // Cerrar gaveta móvil con tecla Escape y mantener trampa de foco
  useEffect(() => {
    if (!mobileOpen) return;
    previousFocusRef.current = document.activeElement as HTMLElement | null;
    const container = drawerRef.current;

    const frame = window.requestAnimationFrame(() => {
      if (!container) return;
      const focusables = container.querySelectorAll<HTMLElement>(
        'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
      );
      (focusables[0] ?? container).focus();
    });

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onCloseMobile();
        return;
      }
      if (event.key === 'Tab' && container) {
        const focusables = Array.from(
          container.querySelectorAll<HTMLElement>(
            'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
          ),
        );
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener('keydown', onKeyDown);
      previousFocusRef.current?.focus();
    };
  }, [mobileOpen, onCloseMobile]);

  const effectiveInput = useMemo(() => {
    if (typeof currentInput === 'string') return currentInput;
    const payload = exercise.payloadJson as { input?: string };
    return typeof payload.input === 'string' ? payload.input : undefined;
  }, [currentInput, exercise.payloadJson]);

  const handleRequestHint = useCallback(
    async (level: 1 | 2 | 3) => {
      setErrorMsg(null);
      setActiveTab('hints');
      updateExerciseTutorState(exercise.id, (prev) => ({ ...prev, activeLevel: level }));

      if (currentState.hintsByLevel[level]) {
        return;
      }

      setLoadingHint(true);
      try {
        const res = await requestTutorHint({
          exerciseId: exercise.id,
          attemptId: evaluation?.attemptId ?? null,
          grammarId: exercise.grammarId,
          grammar: exercise.grammar.definitionJson,
          mode: exercise.mode,
          input: effectiveInput,
          userAttempt,
          level,
          isAuthenticated,
          sessionKey,
        });
        updateExerciseTutorState(exercise.id, (prev) => ({
          ...prev,
          activeLevel: level,
          hintsByLevel: { ...prev.hintsByLevel, [level]: res.message },
        }));
        onHintUsed(level);
      } catch (err) {
        setErrorMsg(
          err instanceof ApiError
            ? err.message
            : 'No fue posible obtener la pista en este momento.',
        );
      } finally {
        setLoadingHint(false);
      }
    },
    [
      currentState.hintsByLevel,
      effectiveInput,
      evaluation?.attemptId,
      exercise,
      isAuthenticated,
      onHintUsed,
      sessionKey,
      updateExerciseTutorState,
      userAttempt,
    ],
  );

  const handleRequestExplain = useCallback(async () => {
    setErrorMsg(null);
    setActiveTab('explain');
    setLoadingExplain(true);
    try {
      const diagPayload = evaluation?.diagnostic
        ? (evaluation.diagnostic as unknown as Record<string, unknown>)
        : undefined;
      const tracePayload = evaluation?.diagnostic?.simulation?.steps as
        | Record<string, unknown>[]
        | undefined;

      const res = await requestTutorExplain({
        exerciseId: exercise.id,
        attemptId: evaluation?.attemptId ?? null,
        grammarId: exercise.grammarId,
        grammar: exercise.grammar.definitionJson,
        mode: exercise.mode,
        input: effectiveInput,
        engine: evaluation?.diagnostic?.engine,
        diagnostic: diagPayload,
        trace: tracePayload,
        isAuthenticated,
        sessionKey,
      });

      updateExerciseTutorState(exercise.id, (prev) => ({
        ...prev,
        explanation: res.message,
      }));
    } catch (err) {
      setErrorMsg(
        err instanceof ApiError
          ? err.message
          : 'No pudimos generar la explicación en este momento.',
      );
    } finally {
      setLoadingExplain(false);
    }
  }, [
    effectiveInput,
    evaluation,
    exercise,
    isAuthenticated,
    sessionKey,
    updateExerciseTutorState,
  ]);

  useEffect(() => {
    if (explainTriggerSeq > lastExplainSeqRef.current) {
      lastExplainSeqRef.current = explainTriggerSeq;
      setActiveTab('explain');
      void handleRequestExplain();
    }
  }, [explainTriggerSeq, handleRequestExplain]);

  const sendChatMessage = useCallback(
    async (rawText: string) => {
      const trimmed = rawText.trim();
      if (!trimmed || loadingChat || remainingMessages <= 0) return;

      setErrorMsg(null);
      setActiveTab('chat');
      setChatInput('');
      setLoadingChat(true);

      const priorTurns = currentState.chatTurns;
      const userTurn: ChatTurn = { role: 'user', content: trimmed };

      updateExerciseTutorState(exercise.id, (prev) => ({
        ...prev,
        chatTurns: [...prev.chatTurns, userTurn],
      }));

      try {
        const res = await requestTutorChat({
          message: trimmed,
          history: priorTurns,
          exerciseId: exercise.id,
          attemptId: evaluation?.attemptId ?? null,
          grammarId: exercise.grammarId,
          grammar: exercise.grammar.definitionJson,
          mode: exercise.mode,
          input: effectiveInput,
          diagnostic: evaluation?.diagnostic
            ? (evaluation.diagnostic as unknown as Record<string, unknown>)
            : undefined,
          isAuthenticated,
          sessionKey,
        });

        updateExerciseTutorState(exercise.id, (prev) => ({
          ...prev,
          chatTurns: [...prev.chatTurns, { role: 'assistant', content: res.message }],
        }));
      } catch (err) {
        updateExerciseTutorState(exercise.id, (prev) => ({
          ...prev,
          chatTurns: prev.chatTurns.slice(0, -1),
        }));
        setChatInput(trimmed);
        setErrorMsg(
          err instanceof ApiError
            ? err.message
            : 'No fue posible enviar tu consulta al tutor.',
        );
      } finally {
        setLoadingChat(false);
      }
    },
    [
      currentState.chatTurns,
      effectiveInput,
      evaluation,
      exercise,
      isAuthenticated,
      loadingChat,
      remainingMessages,
      sessionKey,
      updateExerciseTutorState,
    ],
  );

  // Scroll interno inteligente solo dentro del contenedor del chat (nunca mueve la ventana)
  useEffect(() => {
    const container = chatScrollRef.current;
    const len = currentState.chatTurns.length;
    if (!container || activeTab !== 'chat') {
      prevChatLengthRef.current = len;
      return;
    }
    if (len > prevChatLengthRef.current) {
      const lastTurn = currentState.chatTurns[len - 1];
      if (lastTurn?.role === 'assistant') {
        const nodes = container.querySelectorAll<HTMLElement>('[data-chat-turn]');
        const lastEl = nodes[nodes.length - 1];
        if (lastEl) {
          const topOffset = Math.max(0, lastEl.offsetTop - container.offsetTop - 8);
          container.scrollTo({ top: topOffset, behavior: 'smooth' });
        }
      } else {
        container.scrollTo({ top: container.scrollHeight, behavior: 'smooth' });
      }
    }
    prevChatLengthRef.current = len;
  }, [activeTab, currentState.chatTurns]);

  const handleComposerKeyDown = (e: ReactKeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void sendChatMessage(chatInput);
    }
  };

  const starterQuestions = useMemo(() => {
    if (exercise.mode === 'CLASSIFICATION') {
      return [
        '¿Qué forma debe tener una regla regular?',
        '¿Por qué este lenguaje necesitaría una pila?',
      ];
    }
    if (exercise.mode === 'CORRECTION') {
      return [
        '¿Dónde empieza a fallar la cadena original?',
        '¿Cuál es el menor cambio posible aquí?',
      ];
    }
    return [
      '¿Qué condición exige esta gramática al final?',
      '¿Cómo recorro esta cadena paso a paso?',
    ];
  }, [exercise.mode]);

  const activeHintText = currentState.hintsByLevel[currentState.activeLevel] ?? null;
  const hasFailureVerdict = Boolean(evaluation && !evaluation.isCorrect);

  const panelBody = (isDrawer: boolean) => (
    <div className="flex min-h-0 flex-1 flex-col">
      {/* Encabezado fijo */}
      <div className="flex shrink-0 items-start justify-between gap-3 border-b-2 border-[var(--ink-charcoal)]/80 pb-3">
        <div>
          <h2 className="type-display text-2xl text-[var(--ink-charcoal)]">
            Tutor pedagógico
          </h2>
          <p className="mt-0.5 mb-0 text-xs leading-relaxed text-[var(--ink-muted)]">
            Pistas socráticas, explicación del ejercicio y consultas en un solo panel.
          </p>
        </div>
        {isDrawer && (
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Cerrar tutor pedagógico"
            className="surface-pulp-tab shrink-0 cursor-pointer rounded-[1px] p-1.5 text-[var(--ink-charcoal)]"
          >
            <CloseMarkIcon className="h-4 w-4" />
          </button>
        )}
      </div>

      {/* Navegación por 3 pestañas troqueladas (evita apilamiento infinito) */}
      <div
        role="tablist"
        aria-label="Secciones del tutor pedagógico"
        className="mt-3 grid shrink-0 grid-cols-3 divide-x divide-[var(--kraft-seam)]/45 border border-[var(--kraft-seam)]/60 bg-[var(--pulp-shaded)]"
      >
        {(
          [
            {
              id: 'hints' as const,
              label: 'Pistas',
              badge: hintsLoadedCount > 0 ? `${hintsLoadedCount}/3` : null,
            },
            {
              id: 'explain' as const,
              label: hasFailureVerdict ? 'Error' : 'Explicación',
              badge: currentState.explanation ? '✓' : null,
            },
            {
              id: 'chat' as const,
              label: 'Chat',
              badge: `${userMessageCount}/${MAX_CHAT_MESSAGES_PER_EXERCISE}`,
            },
          ] as const
        ).map((tab) => {
          const selected = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={selected}
              onClick={() => {
                setErrorMsg(null);
                setActiveTab(tab.id);
              }}
              className={`flex cursor-pointer items-center justify-center gap-1.5 px-2 py-2 text-xs font-bold transition ${
                selected
                  ? 'bg-[var(--ink-charcoal)] text-[var(--pulp-bright)]'
                  : 'text-[var(--ink-charcoal)] hover:bg-[var(--pulp-base)]'
              }`}
            >
              <span>{tab.label}</span>
              {tab.badge && (
                <span
                  className={`type-mono rounded-[1px] px-1 py-0.5 text-xs ${
                    selected
                      ? 'bg-[var(--pulp-bright)]/15 text-[var(--pulp-bright)]'
                      : 'bg-[var(--pulp-bright)] text-[var(--ink-muted)]'
                  }`}
                >
                  {tab.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="mt-3 flex shrink-0 items-start gap-2 rounded-[1px] border border-[var(--crimson-fold)]/60 bg-[var(--crimson-tint)] p-3 text-xs font-medium text-[var(--crimson-deep)]"
        >
          <AlertPinIcon className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Cuerpo activo acotado con scroll interno */}
      {activeTab === 'hints' && (
        <div className="mt-3 flex min-h-0 flex-1 flex-col">
          <div
            className="grid shrink-0 grid-cols-3 gap-1.5"
            role="tablist"
            aria-label="Niveles de pista pedagógica"
          >
            {HINT_LEVEL_TABS.map((tab) => {
              const isSelected = currentState.activeLevel === tab.level;
              const isLoaded = Boolean(currentState.hintsByLevel[tab.level]);
              return (
                <button
                  key={tab.level}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  disabled={loadingHint}
                  onClick={() => void handleRequestHint(tab.level)}
                  className={`cursor-pointer rounded-[1px] border px-2 py-2 text-left transition disabled:cursor-wait ${
                    isSelected
                      ? 'border-[var(--ink-charcoal)] bg-[var(--ink-charcoal)] text-[var(--pulp-bright)]'
                      : 'border-[var(--kraft-seam)]/55 bg-[var(--pulp-shaded)] text-[var(--ink-charcoal)] hover:bg-[var(--pulp-base)]'
                  }`}
                >
                  <span className="block text-xs font-bold leading-tight">
                    {tab.label}
                    {isLoaded ? ' · ✓' : ''}
                  </span>
                  <span
                    className={`mt-0.5 block text-xs ${
                      isSelected ? 'text-[var(--pulp-base)]' : 'text-[var(--ink-muted)]'
                    }`}
                  >
                    {tab.subtitle}
                  </span>
                </button>
              );
            })}
          </div>

          <div
            role="tabpanel"
            aria-live="polite"
            className="mt-3 min-h-0 flex-1 overflow-y-auto border-t border-[var(--kraft-rule)] pt-3"
          >
            {loadingHint ? (
              <LoadingPaperBars />
            ) : activeHintText ? (
              <RichTutorText text={activeHintText} />
            ) : (
              <div className="space-y-3">
                <p className="m-0 text-xs leading-relaxed text-[var(--ink-muted)]">
                  Solicita la pista de <strong>Nivel {currentState.activeLevel}</strong> si
                  necesitas orientación socrática antes de enviar tu respuesta.
                </p>
                <button
                  type="button"
                  onClick={() => void handleRequestHint(currentState.activeLevel)}
                  className="surface-pulp-tab w-full cursor-pointer rounded-[1px] px-3 py-2 text-center text-xs font-bold text-[var(--ink-charcoal)] hover:bg-[var(--pulp-bright)]"
                >
                  Pedir pista nivel {currentState.activeLevel}
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {activeTab === 'explain' && (
        <div className="mt-3 flex min-h-0 flex-1 flex-col">
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-bold text-[var(--ink-charcoal)]">
              {hasFailureVerdict ? 'Diagnóstico de tu intento' : 'Guía completa del ejercicio'}
            </span>
            <button
              type="button"
              disabled={loadingExplain}
              onClick={() => void handleRequestExplain()}
              className="surface-pulp-tab cursor-pointer rounded-[1px] px-3 py-1.5 text-xs font-bold text-[var(--ink-charcoal)] hover:bg-[var(--pulp-bright)] disabled:opacity-55"
            >
              {loadingExplain
                ? 'Analizando…'
                : hasFailureVerdict
                  ? 'Explicar mi error'
                  : currentState.explanation
                    ? 'Actualizar explicación'
                    : 'Explicar ejercicio'}
            </button>
          </div>

          <div
            role="tabpanel"
            aria-live="polite"
            className="mt-3 min-h-0 flex-1 overflow-y-auto border-t border-[var(--kraft-rule)] pt-3"
          >
            {loadingExplain ? (
              <LoadingPaperBars />
            ) : currentState.explanation ? (
              <RichTutorText text={currentState.explanation} />
            ) : (
              <div className="space-y-3">
                <p className="m-0 text-xs leading-relaxed text-[var(--ink-muted)]">
                  {hasFailureVerdict
                    ? 'Pulsa el botón superior para traducir el punto exacto del rechazo y cómo corregirlo.'
                    : 'Obtén una explicación clara de qué lenguaje genera esta gramática y cómo analizar paso a paso el ejercicio.'}
                </p>
                <button
                  type="button"
                  onClick={() => void handleRequestExplain()}
                  className="surface-pulp-tab w-full cursor-pointer rounded-[1px] px-3 py-2 text-center text-xs font-bold text-[var(--ink-charcoal)] hover:bg-[var(--pulp-bright)]"
                >
                  {hasFailureVerdict ? 'Explicar mi error' : 'Explicar ejercicio'}
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {activeTab === 'chat' && (
        <div role="tabpanel" className="mt-3 flex min-h-0 flex-1 flex-col">
          {/* Stream scrollable con altura acotada */}
          <div
            ref={chatScrollRef}
            aria-live="polite"
            className="min-h-0 flex-1 space-y-2.5 overflow-y-auto border-t border-[var(--kraft-rule)] pt-3 pr-1"
          >
            {currentState.chatTurns.length === 0 ? (
              <div className="space-y-3">
                <p className="m-0 text-xs leading-relaxed text-[var(--ink-muted)]">
                  Pregunta cualquier duda sobre las reglas de esta gramática o sobre cómo evalúa el
                  autómata.
                </p>
                <div className="flex flex-col gap-1.5">
                  {starterQuestions.map((q) => (
                    <button
                      key={q}
                      type="button"
                      disabled={loadingChat}
                      onClick={() => void sendChatMessage(q)}
                      className="cursor-pointer rounded-[1px] border border-[var(--kraft-seam)]/55 bg-[var(--pulp-bright)] px-3 py-2 text-left text-xs font-semibold text-[var(--ink-charcoal)] hover:bg-[var(--pulp-shaded)]"
                    >
                      {q}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              currentState.chatTurns.map((turn, idx) => (
                <div
                  key={idx}
                  data-chat-turn={turn.role}
                  className={`rounded-[1px] border px-3 py-2.5 text-xs leading-relaxed ${
                    turn.role === 'user'
                      ? 'ml-5 border-[var(--kraft-seam)]/50 bg-[var(--pulp-shaded)] text-[var(--ink-charcoal)]'
                      : 'mr-2 border-[var(--kraft-seam)]/45 bg-[var(--pulp-base)] text-[var(--ink-muted)]'
                  }`}
                >
                  <span className="mb-1 block text-xs font-bold text-[var(--ink-charcoal)]">
                    {turn.role === 'user' ? 'Tú' : 'Tutor'}
                  </span>
                  {turn.role === 'assistant' ? (
                    <RichTutorText text={turn.content} />
                  ) : (
                    <p className="m-0 whitespace-pre-wrap">{turn.content}</p>
                  )}
                </div>
              ))
            )}

            {loadingChat && (
              <div className="mr-2 rounded-[1px] border border-[var(--kraft-seam)]/45 bg-[var(--pulp-base)] p-3">
                <LoadingPaperBars />
              </div>
            )}
          </div>

          {/* Compositor fijo al pie (siempre visible en desktop y móvil) */}
          <form
            onSubmit={(e: FormEvent) => {
              e.preventDefault();
              void sendChatMessage(chatInput);
            }}
            className="mt-3 shrink-0 border-t border-[var(--kraft-rule)] pt-3 pb-[max(0px,env(safe-area-inset-bottom))]"
          >
            <div className="flex items-end gap-2">
              <label htmlFor="tutor-chat-input" className="sr-only">
                Escribe tu pregunta para el tutor
              </label>
              <textarea
                ref={composerRef}
                id="tutor-chat-input"
                name="tutorMessage"
                rows={1}
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                onKeyDown={handleComposerKeyDown}
                disabled={loadingChat || remainingMessages <= 0}
                maxLength={500}
                placeholder={
                  remainingMessages > 0
                    ? 'Escribe tu duda sobre este ejercicio…'
                    : 'Alcanzaste el límite de 6 mensajes'
                }
                className="min-h-[38px] max-h-24 min-w-0 flex-1 resize-none rounded-[1px] border border-[var(--kraft-seam)]/65 bg-[var(--pulp-bright)] px-3 py-2 text-xs leading-snug text-[var(--ink-charcoal)] shadow-[var(--shadow-recess)] placeholder:text-[var(--ink-subtle)] disabled:opacity-60"
              />
              <button
                type="submit"
                disabled={loadingChat || remainingMessages <= 0 || chatInput.trim().length === 0}
                className="surface-crimson inline-flex h-[38px] shrink-0 cursor-pointer items-center gap-1 rounded-[1px] px-3 text-xs font-bold disabled:cursor-not-allowed disabled:opacity-45"
              >
                <span>Enviar</span>
                <ArrowRightIcon className="h-3.5 w-3.5" />
              </button>
            </div>
            <p className="mt-1.5 mb-0 text-xs text-[var(--ink-muted)]">
              {remainingMessages > 0
                ? `Enter para enviar · ${remainingMessages} consulta${remainingMessages === 1 ? '' : 's'} disponible${remainingMessages === 1 ? '' : 's'}`
                : 'Límite de 6 consultas por ejercicio alcanzado.'}
            </p>
          </form>
        </div>
      )}
    </div>
  );

  return (
    <>
      {/* Desktop Viewport-Locked Sticky Paper Ledger Sheet */}
      <aside
        aria-label="Tutor pedagógico"
        className="ledger-ruled relative hidden rounded-[1px] p-5 sm:p-6 lg:sticky lg:top-20 lg:flex lg:h-[calc(100dvh-6.25rem)] lg:max-h-[760px] lg:min-h-[500px] lg:flex-col lg:overflow-hidden"
      >
        <span aria-hidden="true" className="slot-notch-top" />
        {panelBody(false)}
      </aside>

      {/* Mobile / Tablet Full-Height Slide-Over Paper Drawer (sin backdrop-blur) */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 flex justify-end bg-[var(--ink-charcoal)]/55 lg:hidden"
          onClick={(e) => {
            if (e.target === e.currentTarget) onCloseMobile();
          }}
        >
          <aside
            ref={drawerRef}
            tabIndex={-1}
            role="dialog"
            aria-modal="true"
            aria-label="Tutor pedagógico"
            className="ledger-ruled flex h-[100dvh] w-full flex-col overflow-hidden p-4 shadow-[var(--shadow-sheet)] outline-none sm:max-w-[440px] sm:p-5"
          >
            {panelBody(true)}
          </aside>
        </div>
      )}
    </>
  );
}
