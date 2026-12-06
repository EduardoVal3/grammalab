import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import type {
  ExerciseDifficulty,
  ExerciseMode,
  GrammarType,
  ClassificationJustificationOption,
} from '@grammalab/formal-engine';
import { ApiError } from '../../api/client';
import { useAuthModal } from '../../components/layout/AppShell';
import { DieCutSideNotches, PaperButton } from '../../components/ui/PaperControls';
import {
  AlertPinIcon,
  ArrowRightIcon,
  CheckSealIcon,
  PlusMarkIcon,
  ResetCrankIcon,
} from '../../components/ui/PaperIcons';
import { useSession } from '../../context/SessionContext';
import TutorDrawerPanel from '../assistant/TutorDrawerPanel';
import DiagnosticSheet from '../diagnostics/DiagnosticSheet';
import {
  OFFICIAL_GRAMMAR_RECORDS,
  fetchGrammars,
  type GrammarRecord,
} from '../grammars/grammarService';
import { formatFormalNotation, type SimulatorLocationState } from '../simulator/simulatorEngine';
import {
  DIFFICULTY_LABELS,
  MODE_LABELS,
  OFFICIAL_EXERCISES_FALLBACK,
  evaluateExerciseRequest,
  extractDiagnosticResult,
  fetchExerciseProgress,
  fetchExercises,
  formatProductionsPretty,
  generateExerciseRequest,
  loadLocalProgress,
  maskGrammarTitleForClassification,
  type EvaluateAnswerPayload,
  type EvaluateExerciseResponse,
  type ExerciseProgressSummary,
  type ExerciseRecord,
} from './exerciseService';

type ModeFilter = 'ALL' | ExerciseMode;
type DifficultyFilter = 'ALL' | ExerciseDifficulty;

function parseModeParam(raw: string | null): ModeFilter {
  if (raw === 'MEMBERSHIP' || raw === 'CLASSIFICATION' || raw === 'CORRECTION') return raw;
  return 'ALL';
}

function parseDifficultyParam(raw: string | null): DifficultyFilter {
  if (raw === 'BASIC' || raw === 'INTERMEDIATE' || raw === 'CHALLENGE') return raw;
  return 'ALL';
}

export default function ExercisesPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const openAuthModal = useAuthModal();
  const { isAuthenticated, user, sessionKey } = useSession();

  const initialExerciseIdParam = searchParams.get('exerciseId');

  const [modeFilter, setModeFilter] = useState<ModeFilter>(() =>
    parseModeParam(searchParams.get('mode')),
  );
  const [difficultyFilter, setDifficultyFilter] = useState<DifficultyFilter>(() =>
    parseDifficultyParam(searchParams.get('difficulty')),
  );

  const [exercises, setExercises] = useState<ExerciseRecord[]>(OFFICIAL_EXERCISES_FALLBACK);
  const [grammars, setGrammars] = useState<GrammarRecord[]>(OFFICIAL_GRAMMAR_RECORDS);
  const [progress, setProgress] = useState<ExerciseProgressSummary>(() =>
    loadLocalProgress(sessionKey),
  );
  const [loadingList, setLoadingList] = useState(true);
  const [selectedId, setSelectedId] = useState<string>(
    initialExerciseIdParam || OFFICIAL_EXERCISES_FALLBACK[0].id,
  );

  // Interactive answer state for the active exercise
  const [singleChoice, setSingleChoice] = useState<boolean | null>(null);
  const [multiChoice, setMultiChoice] = useState<string[]>([]);
  const [classChoice, setClassChoice] = useState<GrammarType | null>(null);
  const [justificationChoice, setJustificationChoice] = useState<string>('');
  const [correctionInput, setCorrectionInput] = useState<string>('');

  const [hintsUsed, setHintsUsed] = useState(0);
  const [evaluating, setEvaluating] = useState(false);
  const [evaluation, setEvaluation] = useState<EvaluateExerciseResponse | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  // Dynamic generator controls
  const [generatorOpen, setGeneratorOpen] = useState(false);
  const [genMode, setGenMode] = useState<ExerciseMode>('MEMBERSHIP');
  const [genDifficulty, setGenDifficulty] = useState<ExerciseDifficulty>('INTERMEDIATE');
  const [genGrammarId, setGenGrammarId] = useState<string>('AUTO');
  const [generating, setGenerating] = useState(false);

  // History & Mobile Tutor Drawer
  const [historyOpen, setHistoryOpen] = useState(false);
  const [tutorMobileOpen, setTutorMobileOpen] = useState(false);
  const [explainTriggerSeq, setExplainTriggerSeq] = useState(0);

  // Load exercises & progress when filters or auth session change
  useEffect(() => {
    let cancelled = false;
    setLoadingList(true);
    setErrorBanner(null);

    Promise.all([
      fetchExercises({
        mode: modeFilter === 'ALL' ? undefined : modeFilter,
        difficulty: difficultyFilter === 'ALL' ? undefined : difficultyFilter,
      }),
      fetchExerciseProgress({ isAuthenticated, sessionKey }),
    ])
      .then(([exRes, progRes]) => {
        if (cancelled) return;
        setExercises(exRes.exercises);
        setProgress(progRes.progress);
      })
      .catch((err) => {
        if (cancelled) return;
        setErrorBanner(
          err instanceof ApiError
            ? err.message
            : 'No pudimos cargar los ejercicios en este momento.',
        );
      })
      .finally(() => {
        if (!cancelled) setLoadingList(false);
      });

    return () => {
      cancelled = true;
    };
  }, [modeFilter, difficultyFilter, isAuthenticated, user?.id, sessionKey]);

  // Load available grammars for the dynamic generator
  useEffect(() => {
    let cancelled = false;
    fetchGrammars()
      .then((list) => {
        if (!cancelled && list.length > 0) setGrammars(list);
      })
      .catch(() => {
        // Keep official grammars available offline
      });
    return () => {
      cancelled = true;
    };
  }, [isAuthenticated, user?.id]);

  // Ensure selectedId always points to an item in the filtered list
  useEffect(() => {
    if (exercises.length === 0) return;
    const stillVisible = exercises.some((ex) => ex.id === selectedId);
    if (!stillVisible) {
      setSelectedId(exercises[0].id);
    }
  }, [exercises, selectedId]);

  const activeExercise = useMemo(
    () => exercises.find((ex) => ex.id === selectedId) ?? exercises[0] ?? null,
    [exercises, selectedId],
  );

  const activeIndex = useMemo(
    () => (activeExercise ? exercises.findIndex((ex) => ex.id === activeExercise.id) : -1),
    [activeExercise, exercises],
  );

  // Reset answer inputs when switching exercise
  useEffect(() => {
    setSingleChoice(null);
    setMultiChoice([]);
    setClassChoice(null);
    setJustificationChoice('');
    setCorrectionInput('');
    setHintsUsed(0);
    setEvaluation(null);
    setErrorBanner(null);
  }, [activeExercise?.id]);

  const payload = (activeExercise?.payloadJson ?? {}) as {
    input?: string;
    candidates?: string[];
    options?: GrammarType[];
    justifications?: ClassificationJustificationOption[];
  };

  const isSingleMembership =
    activeExercise?.mode === 'MEMBERSHIP' && typeof payload.input === 'string';
  const isMultiMembership =
    activeExercise?.mode === 'MEMBERSHIP' && Array.isArray(payload.candidates);
  const hasJustifications =
    activeExercise?.mode === 'CLASSIFICATION' &&
    Array.isArray(payload.justifications) &&
    payload.justifications.length > 0;

  const canSubmitAnswer = useMemo(() => {
    if (!activeExercise || evaluating) return false;
    if (isSingleMembership) return singleChoice !== null;
    if (isMultiMembership) return true;
    if (activeExercise.mode === 'CLASSIFICATION') {
      if (!classChoice) return false;
      if (hasJustifications && !justificationChoice) return false;
      return true;
    }
    if (activeExercise.mode === 'CORRECTION') {
      return correctionInput.trim().length > 0;
    }
    return false;
  }, [
    activeExercise,
    classChoice,
    correctionInput,
    evaluating,
    hasJustifications,
    isMultiMembership,
    isSingleMembership,
    justificationChoice,
    singleChoice,
  ]);

  const buildCurrentAnswer = useCallback((): EvaluateAnswerPayload | null => {
    if (!activeExercise) return null;
    if (isSingleMembership) {
      return singleChoice === null ? null : { accepted: singleChoice };
    }
    if (isMultiMembership) {
      return { selectedStrings: multiChoice };
    }
    if (activeExercise.mode === 'CLASSIFICATION') {
      if (!classChoice) return null;
      return {
        chomskyType: classChoice,
        ...(hasJustifications && justificationChoice
          ? { justificationId: justificationChoice }
          : {}),
      };
    }
    if (activeExercise.mode === 'CORRECTION') {
      return { correctedInput: correctionInput };
    }
    return null;
  }, [
    activeExercise,
    classChoice,
    correctionInput,
    hasJustifications,
    isMultiMembership,
    isSingleMembership,
    justificationChoice,
    multiChoice,
    singleChoice,
  ]);

  const handleEvaluate = useCallback(
    async (e?: FormEvent) => {
      if (e) e.preventDefault();
      if (!activeExercise || !canSubmitAnswer) return;
      const answer = buildCurrentAnswer();
      if (!answer) return;

      setEvaluating(true);
      setErrorBanner(null);

      try {
        const { result } = await evaluateExerciseRequest(activeExercise, answer, hintsUsed, {
          isAuthenticated,
          sessionKey,
        });
        setEvaluation(result);

        const { progress: nextProgress } = await fetchExerciseProgress({
          isAuthenticated,
          sessionKey,
        });
        setProgress(nextProgress);
      } catch (err) {
        setErrorBanner(
          err instanceof ApiError
            ? err.message
            : 'No pudimos evaluar tu respuesta en este momento.',
        );
      } finally {
        setEvaluating(false);
      }
    },
    [
      activeExercise,
      buildCurrentAnswer,
      canSubmitAnswer,
      hintsUsed,
      isAuthenticated,
      sessionKey,
    ],
  );

  const handleGenerateExercise = async () => {
    setGenerating(true);
    setErrorBanner(null);
    try {
      const { exercise: created } = await generateExerciseRequest(
        {
          mode: genMode,
          difficulty: genDifficulty,
          grammarId: genGrammarId === 'AUTO' ? undefined : genGrammarId,
        },
        grammars,
      );

      // Ajustar filtros si el ejercicio recién generado no coincide con el filtro activo
      if (modeFilter !== 'ALL' && modeFilter !== created.mode) {
        setModeFilter(created.mode);
      }
      if (difficultyFilter !== 'ALL' && difficultyFilter !== created.difficulty) {
        setDifficultyFilter(created.difficulty);
      }

      setExercises((prev) => [created, ...prev.filter((item) => item.id !== created.id)]);
      setSelectedId(created.id);
      setGeneratorOpen(false);
    } catch (err) {
      setErrorBanner(
        err instanceof ApiError
          ? err.message
          : 'No pudimos generar un nuevo ejercicio para esta gramática.',
      );
    } finally {
      setGenerating(false);
    }
  };

  const openInSimulator = (inputToTest?: string) => {
    if (!activeExercise) return;
    const grammarType =
      evaluation?.diagnostic.actualType ?? activeExercise.grammar.type ?? 'CONTEXT_FREE';
    const engine = grammarType === 'REGULAR' ? 'DFA' : 'PDA';
    const fallbackInput =
      typeof payload.input === 'string'
        ? payload.input
        : Array.isArray(payload.candidates) && payload.candidates.length > 0
          ? payload.candidates[0]
          : '';
    const state: SimulatorLocationState = {
      grammarId: activeExercise.grammar.id,
      grammar: activeExercise.grammar.definitionJson,
      title: activeExercise.grammar.title,
      input: inputToTest ?? fallbackInput,
      engine,
    };
    navigate('/simulador', { state });
  };

  const handleHintUsed = useCallback(() => {
    setHintsUsed((h) => h + 1);
  }, []);

  const resetAttempt = () => {
    setSingleChoice(null);
    setMultiChoice([]);
    setClassChoice(null);
    setJustificationChoice('');
    setCorrectionInput('');
    setEvaluation(null);
    setErrorBanner(null);
  };

  const goRelative = (delta: -1 | 1) => {
    if (exercises.length === 0 || activeIndex < 0) return;
    const nextIdx = (activeIndex + delta + exercises.length) % exercises.length;
    setSelectedId(exercises[nextIdx].id);
  };

  const completedSet = useMemo(
    () => new Set(progress.completedExerciseIds),
    [progress.completedExerciseIds],
  );

  const diagnosticForSheet = useMemo(
    () => extractDiagnosticResult(evaluation?.diagnostic),
    [evaluation],
  );

  const showClassificationSpoiler =
    activeExercise?.mode === 'CLASSIFICATION' && !evaluation;

  const displayedGrammarTitle = activeExercise
    ? showClassificationSpoiler
      ? maskGrammarTitleForClassification(activeExercise.grammar.title)
      : activeExercise.grammar.title
    : '';

  const revealedGrammarType: GrammarType | null = activeExercise
    ? showClassificationSpoiler
      ? null
      : evaluation?.diagnostic.actualType ?? activeExercise.grammar.type
    : null;

  const tutorCurrentInput = useMemo(() => {
    if (!activeExercise) return undefined;
    if (activeExercise.mode === 'CORRECTION') {
      if (evaluation && !evaluation.isCorrect && correctionInput.trim()) {
        return correctionInput.trim();
      }
      return payload.input;
    }
    if (isSingleMembership) return payload.input;
    if (isMultiMembership && evaluation?.diagnostic.primaryFailure) {
      return evaluation.diagnostic.primaryFailure.inputText;
    }
    return undefined;
  }, [activeExercise, correctionInput, evaluation, isMultiMembership, isSingleMembership, payload.input]);

  return (
    <main className="px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
      {/* Compact Operate Header + Tabular Progress Bar */}
      <div className="flex flex-col justify-between gap-4 border-b border-[var(--kraft-seam)]/55 pb-5 lg:flex-row lg:items-end">
        <div>
          <h1 className="type-display ink-pressed text-4xl text-[var(--ink-charcoal)] sm:text-5xl">
            Ejercicios de práctica
          </h1>
          <p className="mt-2 max-w-[64ch] text-sm leading-relaxed text-[var(--ink-charcoal)] sm:text-base">
            Practica pertenencia, clasificación en la Jerarquía de Chomsky y corrección mínima de
            cadenas con diagnóstico inmediato y guía socrática.
          </p>
        </div>

        {/* Sober Tabular Progress & Streak Strip */}
        <div className="surface-pulp-tab relative grid grid-cols-2 gap-x-4 gap-y-2 rounded-[1px] px-4 py-2.5 sm:flex sm:flex-wrap sm:items-center sm:gap-x-5">
          <DieCutSideNotches />
          <div className="flex items-baseline gap-2">
            <span className="text-xs font-bold text-[var(--ink-muted)]">Resueltos</span>
            <span className="type-mono text-sm font-bold text-[var(--ink-charcoal)]">
              {progress.completedExerciseIds.length}
            </span>
          </div>

          <div className="flex items-baseline gap-2 sm:border-l sm:border-[var(--kraft-rule)] sm:pl-4">
            <span className="text-xs font-bold text-[var(--ink-muted)]">Precisión</span>
            <span className="type-mono text-sm font-bold text-[var(--ink-charcoal)]">
              {progress.accuracy}%
            </span>
          </div>

          <div className="flex items-baseline gap-2 sm:border-l sm:border-[var(--kraft-rule)] sm:pl-4">
            <span className="text-xs font-bold text-[var(--ink-muted)]">Racha</span>
            <span className="type-mono text-sm font-bold text-[var(--crimson-deep)]">
              {progress.currentStreak}
            </span>
            <span className="type-mono text-xs text-[var(--ink-muted)]">
              (máx. {progress.bestStreak})
            </span>
          </div>

          <div className="flex items-center gap-3 sm:border-l sm:border-[var(--kraft-rule)] sm:pl-4">
            <button
              type="button"
              onClick={() => setHistoryOpen((prev) => !prev)}
              aria-expanded={historyOpen}
              className="cursor-pointer text-xs font-bold text-[var(--ink-charcoal)] underline hover:text-[var(--crimson-fold)]"
            >
              {historyOpen ? 'Ocultar historial' : `Historial (${progress.totalAttempts})`}
            </button>

            {!isAuthenticated && progress.totalAttempts > 0 && (
              <button
                type="button"
                onClick={() => openAuthModal('register')}
                className="cursor-pointer text-xs font-bold text-[var(--crimson-deep)] underline hover:text-[var(--crimson-fold)]"
              >
                Guardar en cuenta
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Mode / Difficulty Filters & Dynamic Generator Trigger */}
      <div className="mt-5 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-3">
          {/* Mode Filter Strip */}
          <div
            className="inline-flex flex-wrap border border-[var(--kraft-seam)]/60 bg-[var(--pulp-shaded)] p-1 shadow-[var(--shadow-tab)]"
            role="group"
            aria-label="Filtrar por modalidad"
          >
            {(
              [
                { id: 'ALL', label: 'Todos' },
                { id: 'MEMBERSHIP', label: 'Pertenencia' },
                { id: 'CLASSIFICATION', label: 'Clasificación' },
                { id: 'CORRECTION', label: 'Corrección' },
              ] as Array<{ id: ModeFilter; label: string }>
            ).map((opt) => {
              const active = modeFilter === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setModeFilter(opt.id)}
                  aria-pressed={active}
                  className={`cursor-pointer px-3 py-1.5 text-xs font-bold transition ${
                    active
                      ? 'bg-[var(--pulp-bright)] text-[var(--ink-charcoal)] shadow-[0_1px_2px_rgba(30,21,10,0.2)]'
                      : 'text-[var(--ink-muted)] hover:text-[var(--ink-charcoal)]'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          {/* Difficulty Filter Strip */}
          <div
            className="inline-flex flex-wrap border border-[var(--kraft-seam)]/60 bg-[var(--pulp-shaded)] p-1 shadow-[var(--shadow-tab)]"
            role="group"
            aria-label="Filtrar por dificultad"
          >
            {(
              [
                { id: 'ALL', label: 'Todas' },
                { id: 'BASIC', label: 'Básico' },
                { id: 'INTERMEDIATE', label: 'Intermedio' },
                { id: 'CHALLENGE', label: 'Desafío' },
              ] as Array<{ id: DifficultyFilter; label: string }>
            ).map((opt) => {
              const active = difficultyFilter === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setDifficultyFilter(opt.id)}
                  aria-pressed={active}
                  className={`cursor-pointer px-3 py-1.5 text-xs font-bold transition ${
                    active
                      ? 'bg-[var(--pulp-bright)] text-[var(--ink-charcoal)] shadow-[0_1px_2px_rgba(30,21,10,0.2)]'
                      : 'text-[var(--ink-muted)] hover:text-[var(--ink-charcoal)]'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <PaperButton
            variant="secondary"
            onClick={() => setGeneratorOpen((prev) => !prev)}
            aria-expanded={generatorOpen}
          >
            <PlusMarkIcon className="mr-1 inline h-4 w-4 align-text-bottom" />
            {generatorOpen ? 'Cerrar generador' : 'Nuevo ejercicio'}
          </PaperButton>
        </div>
      </div>

      {/* Inline Dynamic Exercise Generator Bar */}
      {generatorOpen && (
        <section
          aria-label="Generador de ejercicios nuevos"
          className="surface-pulp relative mt-4 rounded-[1px] p-4 sm:p-5"
        >
          <span aria-hidden="true" className="slot-notch-top" />
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_1.4fr_auto] lg:items-end">
            <div>
              <label
                htmlFor="gen-mode-select"
                className="block text-xs font-bold text-[var(--ink-charcoal)]"
              >
                Modalidad
              </label>
              <select
                id="gen-mode-select"
                name="genMode"
                value={genMode}
                onChange={(e) => setGenMode(e.target.value as ExerciseMode)}
                className="mt-1 w-full rounded-[1px] border border-[var(--kraft-seam)]/65 bg-[var(--pulp-bright)] px-3 py-2 text-xs font-semibold text-[var(--ink-charcoal)] shadow-[var(--shadow-recess)]"
              >
                <option value="MEMBERSHIP">Pertenencia de cadenas</option>
                <option value="CLASSIFICATION">Clasificación de Chomsky</option>
                <option value="CORRECTION">Corrección mínima</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="gen-difficulty-select"
                className="block text-xs font-bold text-[var(--ink-charcoal)]"
              >
                Dificultad
              </label>
              <select
                id="gen-difficulty-select"
                name="genDifficulty"
                value={genDifficulty}
                onChange={(e) => setGenDifficulty(e.target.value as ExerciseDifficulty)}
                className="mt-1 w-full rounded-[1px] border border-[var(--kraft-seam)]/65 bg-[var(--pulp-bright)] px-3 py-2 text-xs font-semibold text-[var(--ink-charcoal)] shadow-[var(--shadow-recess)]"
              >
                <option value="BASIC">Básico</option>
                <option value="INTERMEDIATE">Intermedio</option>
                <option value="CHALLENGE">Desafío</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="gen-grammar-select"
                className="block text-xs font-bold text-[var(--ink-charcoal)]"
              >
                Gramática base
              </label>
              <select
                id="gen-grammar-select"
                name="genGrammarId"
                value={genGrammarId}
                onChange={(e) => setGenGrammarId(e.target.value)}
                className="mt-1 w-full rounded-[1px] border border-[var(--kraft-seam)]/65 bg-[var(--pulp-bright)] px-3 py-2 text-xs font-semibold text-[var(--ink-charcoal)] shadow-[var(--shadow-recess)]"
              >
                <option value="AUTO">Selección variada de plantillas</option>
                {grammars.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.title}
                  </option>
                ))}
              </select>
            </div>

            <PaperButton
              variant="primary"
              disabled={generating}
              onClick={() => void handleGenerateExercise()}
            >
              {generating ? 'Generando…' : 'Generar ejercicio'}
            </PaperButton>
          </div>
        </section>
      )}

      {/* Compact Exercise Selector & Relative Navigation */}
      {exercises.length > 0 && (
        <div
          className="mt-4 flex flex-wrap items-center justify-between gap-2.5"
          aria-label="Navegación entre ejercicios disponibles"
        >
          <div className="flex min-w-0 flex-1 items-center gap-2 sm:max-w-[460px]">
            <label htmlFor="exercise-picker" className="sr-only">
              Seleccionar ejercicio activo
            </label>
            <select
              id="exercise-picker"
              name="exercisePicker"
              value={activeExercise?.id ?? ''}
              onChange={(e) => setSelectedId(e.target.value)}
              className="w-full rounded-[1px] border border-[var(--kraft-seam)]/60 bg-[var(--pulp-bright)] px-3 py-2 text-xs font-bold text-[var(--ink-charcoal)] shadow-[var(--shadow-tab)]"
            >
              {exercises.map((ex, idx) => {
                const isSolved = completedSet.has(ex.id);
                return (
                  <option key={ex.id} value={ex.id}>
                    {`Ejercicio ${idx + 1} de ${exercises.length} · ${MODE_LABELS[ex.mode]} (${DIFFICULTY_LABELS[ex.difficulty]})${isSolved ? ' ✓' : ''}`}
                  </option>
                );
              })}
            </select>
          </div>

          {exercises.length > 1 && (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => goRelative(-1)}
                className="surface-pulp-tab min-h-[32px] cursor-pointer rounded-[1px] px-3 py-1.5 text-xs font-bold text-[var(--ink-charcoal)] hover:bg-[var(--pulp-bright)]"
              >
                Anterior
              </button>
              <button
                type="button"
                onClick={() => goRelative(1)}
                className="surface-pulp-tab min-h-[32px] cursor-pointer rounded-[1px] px-3 py-1.5 text-xs font-bold text-[var(--ink-charcoal)] hover:bg-[var(--pulp-bright)]"
              >
                Siguiente
              </button>
            </div>
          )}
        </div>
      )}

      {errorBanner && (
        <div
          role="alert"
          className="mt-4 flex items-start gap-2 rounded-[1px] border border-[var(--crimson-fold)]/60 bg-[var(--crimson-tint)] p-3.5 text-sm font-medium text-[var(--crimson-deep)]"
        >
          <AlertPinIcon className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{errorBanner}</span>
        </div>
      )}

      {/* Main Two-Column Operate Workbench (1.5fr Exercise Sheet / 0.8fr Socratic Tutor) */}
      {loadingList && exercises.length === 0 ? (
        <div className="surface-pulp mt-6 rounded-[1px] p-6">
          <div className="h-5 w-1/3 rounded-[1px] bg-[var(--pulp-shaded)] animate-pulse" />
          <div className="mt-4 h-4 w-3/4 rounded-[1px] bg-[var(--pulp-shaded)] animate-pulse" />
          <div className="mt-2 h-24 w-full rounded-[1px] bg-[var(--pulp-shaded)] animate-pulse" />
        </div>
      ) : !activeExercise ? (
        <div className="surface-pulp mt-6 rounded-[1px] p-6">
          <p className="m-0 text-sm font-semibold text-[var(--ink-charcoal)]">
            No hay ejercicios que coincidan con los filtros seleccionados.
          </p>
          <div className="mt-4 flex flex-wrap gap-3">
            <PaperButton
              variant="secondary"
              onClick={() => {
                setModeFilter('ALL');
                setDifficultyFilter('ALL');
              }}
            >
              Mostrar todos los ejercicios
            </PaperButton>
            <PaperButton variant="primary" onClick={() => setGeneratorOpen(true)}>
              Generar un ejercicio nuevo
            </PaperButton>
          </div>
        </div>
      ) : (
        <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1.5fr)_minmax(340px,0.8fr)] lg:items-start">
          {/* Left Focused Pulp Examination Sheet */}
          <section
            aria-label="Hoja de ejercicio activo"
            className="surface-pulp relative rounded-[1px] p-5 sm:p-7"
          >
            <span aria-hidden="true" className="slot-notch-top" />

            {/* Metadata Tags & Mobile Tutor Trigger */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--kraft-rule)] pb-3.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-[1px] border border-[var(--kraft-seam)]/55 bg-[var(--pulp-shaded)] px-2.5 py-0.5 text-xs font-bold text-[var(--ink-charcoal)]">
                  {MODE_LABELS[activeExercise.mode]}
                </span>
                <span className="rounded-[1px] border border-[var(--kraft-seam)]/45 bg-[var(--pulp-bright)] px-2.5 py-0.5 text-xs font-semibold text-[var(--ink-muted)]">
                  Nivel: {DIFFICULTY_LABELS[activeExercise.difficulty]}
                </span>
                {completedSet.has(activeExercise.id) && (
                  <span className="inline-flex items-center gap-1 rounded-[1px] border border-[var(--forest-accept)]/50 bg-[var(--forest-tint)] px-2 py-0.5 text-xs font-bold text-[var(--forest-accept)]">
                    <CheckSealIcon className="h-3.5 w-3.5" />
                    <span>Resuelto</span>
                  </span>
                )}
              </div>

              <button
                type="button"
                onClick={() => setTutorMobileOpen(true)}
                className="surface-pulp-tab cursor-pointer rounded-[1px] px-3 py-1.5 text-xs font-bold text-[var(--crimson-deep)] lg:hidden"
              >
                Abrir tutor
              </button>
            </div>

            {/* Exercise Prompt */}
            <h2 className="mt-4 text-balance text-lg font-bold leading-snug text-[var(--ink-charcoal)] sm:text-xl">
              {activeExercise.prompt}
            </h2>

            {/* Flat Bright Pulp Grammar Specification Block (respects CLASSIFICATION anti-spoiler) */}
            <div className="mt-4 border-y border-[var(--kraft-rule)] bg-[var(--pulp-bright)]/75 px-3 py-3.5 sm:px-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--kraft-rule)] pb-2.5">
                <span className="text-sm font-bold text-[var(--ink-charcoal)]">
                  {displayedGrammarTitle}
                </span>
                <span className="rounded-[1px] border border-[var(--kraft-seam)]/50 bg-[var(--pulp-shaded)] px-2 py-0.5 text-xs font-semibold text-[var(--ink-charcoal)]">
                  {revealedGrammarType === 'REGULAR'
                    ? 'Tipo 3 · Regular'
                    : revealedGrammarType === 'CONTEXT_FREE'
                      ? 'Tipo 2 · Libre de contexto'
                      : 'Tipo por clasificar'}
                </span>
              </div>

              {!showClassificationSpoiler && activeExercise.grammar.description && (
                <p className="mt-2 mb-0 text-xs leading-relaxed text-[var(--ink-muted)]">
                  {activeExercise.grammar.description}
                </p>
              )}

              <div className="mt-3 grid grid-cols-1 gap-2 text-xs sm:grid-cols-3">
                <div>
                  <span className="font-bold text-[var(--ink-muted)]">No terminales V: </span>
                  <span className="type-mono font-bold text-[var(--ink-charcoal)]">
                    {'{'}
                    {activeExercise.grammar.definitionJson.nonTerminals.join(', ')}
                    {'}'}
                  </span>
                </div>
                <div>
                  <span className="font-bold text-[var(--ink-muted)]">Alfabeto Σ: </span>
                  <span className="type-mono font-bold text-[var(--ink-charcoal)]">
                    {'{'}
                    {activeExercise.grammar.definitionJson.terminals.join(', ')}
                    {'}'}
                  </span>
                </div>
                <div>
                  <span className="font-bold text-[var(--ink-muted)]">Inicial S: </span>
                  <span className="type-mono font-bold text-[var(--ink-charcoal)]">
                    {activeExercise.grammar.definitionJson.startSymbol}
                  </span>
                </div>
              </div>

              <pre className="type-mono mt-3 mb-0 overflow-x-auto border-t border-[var(--kraft-rule)] pt-2.5 text-xs leading-relaxed text-[var(--ink-charcoal)] whitespace-pre-wrap">
                {formatProductionsPretty(activeExercise.grammar.definitionJson)}
              </pre>
            </div>

            {/* Interactive Answer Form */}
            <form onSubmit={(e) => void handleEvaluate(e)} className="mt-5 space-y-4">
              {/* Mode 1A: Single Membership */}
              {isSingleMembership && (
                <div className="space-y-3">
                  <div>
                    <span className="block text-xs font-bold text-[var(--ink-muted)]">
                      Cadena por analizar
                    </span>
                    <div className="mt-2 flex flex-wrap items-center gap-1.5">
                      {payload.input === '' ? (
                        <span className="type-mono inline-flex h-9 min-w-[2.5rem] items-center justify-center rounded-[1px] border border-[var(--kraft-seam)]/60 bg-[var(--pulp-bright)] px-2.5 text-sm font-bold text-[var(--ink-charcoal)]">
                          ε
                        </span>
                      ) : (
                        payload.input!.split('').map((ch, idx) => (
                          <span
                            key={`${ch}-${idx}`}
                            className="type-mono inline-flex h-9 min-w-[2.25rem] items-center justify-center rounded-[1px] border border-[var(--kraft-seam)]/60 bg-[var(--pulp-bright)] px-2 text-sm font-bold text-[var(--ink-charcoal)]"
                          >
                            {ch}
                          </span>
                        ))
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2" role="radiogroup" aria-label="¿Pertenece al lenguaje?">
                    {[
                      { value: true, label: 'Sí, pertenece al lenguaje' },
                      { value: false, label: 'No pertenece al lenguaje' },
                    ].map((opt) => {
                      const active = singleChoice === opt.value;
                      return (
                        <button
                          key={String(opt.value)}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          onClick={() => setSingleChoice(opt.value)}
                          className={`cursor-pointer rounded-[1px] border px-4 py-3 text-left text-sm font-bold transition ${
                            active
                              ? 'border-[var(--ink-charcoal)] bg-[var(--ink-charcoal)] text-[var(--pulp-bright)] shadow-[var(--shadow-tab)]'
                              : 'border-[var(--kraft-seam)]/55 bg-[var(--pulp-bright)] text-[var(--ink-charcoal)] hover:bg-[var(--pulp-shaded)]'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Mode 1B: Multiple Membership */}
              {isMultiMembership && (
                <div>
                  <span className="block text-xs font-bold text-[var(--ink-muted)]">
                    Marca todas las cadenas válidas del lenguaje (puedes elegir ninguna o varias)
                  </span>
                  <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {(payload.candidates ?? []).map((candidate) => {
                      const checked = multiChoice.includes(candidate);
                      const candidateOutcome = evaluation?.diagnostic.candidateResults?.find(
                        (c) => c.candidate === candidate,
                      );
                      const isMissing = evaluation?.diagnostic.missingValid?.includes(candidate);
                      const isFalsePos =
                        evaluation?.diagnostic.falsePositives?.includes(candidate);

                      return (
                        <button
                          key={candidate}
                          type="button"
                          role="checkbox"
                          aria-checked={checked}
                          onClick={() =>
                            setMultiChoice((prev) =>
                              prev.includes(candidate)
                                ? prev.filter((item) => item !== candidate)
                                : [...prev, candidate],
                            )
                          }
                          className={`flex cursor-pointer items-center justify-between gap-2 rounded-[1px] border px-3.5 py-2.5 text-left transition ${
                            checked
                              ? 'border-[var(--ink-charcoal)] bg-[var(--ink-charcoal)] text-[var(--pulp-bright)]'
                              : 'border-[var(--kraft-seam)]/55 bg-[var(--pulp-bright)] text-[var(--ink-charcoal)] hover:bg-[var(--pulp-shaded)]'
                          }`}
                        >
                          <span className="flex items-center gap-2.5">
                            <span
                              aria-hidden="true"
                              className={`inline-flex h-4 w-4 items-center justify-center rounded-[1px] border text-xs font-bold ${
                                checked
                                  ? 'border-[var(--pulp-bright)] bg-[var(--crimson-fold)] text-[var(--pulp-bright)]'
                                  : 'border-[var(--kraft-seam)] bg-[var(--pulp-base)] text-transparent'
                              }`}
                            >
                              ✓
                            </span>
                            <span className="type-mono text-sm font-bold">
                              {candidate === '' ? 'ε' : candidate}
                            </span>
                          </span>

                          {candidateOutcome && (
                            <span
                              className={`rounded-[1px] px-1.5 py-0.5 text-xs font-bold ${
                                isFalsePos || isMissing
                                  ? 'bg-[var(--crimson-tint)] text-[var(--crimson-deep)]'
                                  : candidateOutcome.accepted
                                    ? 'bg-[var(--forest-tint)] text-[var(--forest-accept)]'
                                    : 'bg-[var(--pulp-shaded)] text-[var(--ink-muted)]'
                              }`}
                            >
                              {isFalsePos
                                ? 'No pertenece'
                                : isMissing
                                  ? 'Faltó marcar'
                                  : candidateOutcome.accepted
                                    ? 'Válida'
                                    : 'Descartada'}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Mode 2: Classification */}
              {activeExercise.mode === 'CLASSIFICATION' && (
                <div className="space-y-4">
                  <div>
                    <span className="block text-xs font-bold text-[var(--ink-muted)]">
                      1. Tipo en la Jerarquía de Chomsky
                    </span>
                    <div
                      className="mt-2 grid grid-cols-1 gap-2.5 sm:grid-cols-2"
                      role="radiogroup"
                      aria-label="Tipo de gramática"
                    >
                      {(
                        [
                          {
                            type: 'REGULAR' as const,
                            title: 'Tipo 3 · Regular',
                            detail: 'Reconocible con autómata finito (AFD)',
                          },
                          {
                            type: 'CONTEXT_FREE' as const,
                            title: 'Tipo 2 · Libre de contexto',
                            detail: 'Requiere autómata con pila (PDA) o análisis CYK',
                          },
                        ] as const
                      ).map((opt) => {
                        const active = classChoice === opt.type;
                        return (
                          <button
                            key={opt.type}
                            type="button"
                            role="radio"
                            aria-checked={active}
                            onClick={() => setClassChoice(opt.type)}
                            className={`cursor-pointer rounded-[1px] border px-4 py-3 text-left transition ${
                              active
                                ? 'border-[var(--ink-charcoal)] bg-[var(--ink-charcoal)] text-[var(--pulp-bright)] shadow-[var(--shadow-tab)]'
                                : 'border-[var(--kraft-seam)]/55 bg-[var(--pulp-bright)] text-[var(--ink-charcoal)] hover:bg-[var(--pulp-shaded)]'
                            }`}
                          >
                            <span className="block text-sm font-bold">{opt.title}</span>
                            <span
                              className={`mt-0.5 block text-xs ${
                                active ? 'text-[var(--pulp-base)]' : 'text-[var(--ink-muted)]'
                              }`}
                            >
                              {opt.detail}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {hasJustifications && (
                    <div>
                      <span className="block text-xs font-bold text-[var(--ink-muted)]">
                        2. Justificación estructural
                      </span>
                      <div
                        className="mt-2 space-y-2"
                        role="radiogroup"
                        aria-label="Justificación estructural"
                      >
                        {payload.justifications!.map((just) => {
                          const active = justificationChoice === just.id;
                          return (
                            <button
                              key={just.id}
                              type="button"
                              role="radio"
                              aria-checked={active}
                              onClick={() => setJustificationChoice(just.id)}
                              className={`block w-full cursor-pointer rounded-[1px] border px-3.5 py-2.5 text-left text-xs leading-relaxed font-medium transition ${
                                active
                                  ? 'border-[var(--ink-charcoal)] bg-[var(--ink-charcoal)] font-semibold text-[var(--pulp-bright)]'
                                  : 'border-[var(--kraft-seam)]/55 bg-[var(--pulp-bright)] text-[var(--ink-charcoal)] hover:bg-[var(--pulp-shaded)]'
                              }`}
                            >
                              {just.text}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Mode 3: Correction */}
              {activeExercise.mode === 'CORRECTION' && (
                <div className="space-y-3">
                  <div>
                    <span className="block text-xs font-bold text-[var(--ink-muted)]">
                      Cadena original inválida
                    </span>
                    <div className="mt-1.5 inline-flex items-center gap-2 rounded-[1px] border border-[var(--crimson-fold)]/55 bg-[var(--crimson-tint)] px-3 py-1.5">
                      <span className="type-mono text-sm font-bold text-[var(--crimson-deep)]">
                        {payload.input || 'ε'}
                      </span>
                    </div>
                  </div>

                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label
                        htmlFor="correction-answer-input"
                        className="text-xs font-bold text-[var(--ink-charcoal)]"
                      >
                        Propón una cadena corregida válida
                      </label>
                      <button
                        type="button"
                        onClick={() => setCorrectionInput('ε')}
                        className="cursor-pointer text-xs font-bold text-[var(--crimson-deep)] underline hover:text-[var(--crimson-fold)]"
                      >
                        Proponer ε (cadena vacía)
                      </button>
                    </div>
                    <input
                      id="correction-answer-input"
                      name="correctedInput"
                      type="text"
                      value={correctionInput}
                      onChange={(e) => setCorrectionInput(e.target.value)}
                      placeholder="Ej. (()) o ab"
                      spellCheck={false}
                      autoComplete="off"
                      className="type-mono mt-1.5 w-full rounded-[1px] border border-[var(--kraft-seam)]/70 bg-[var(--pulp-bright)] px-3.5 py-2.5 text-sm font-bold text-[var(--ink-charcoal)] shadow-[var(--shadow-recess)] placeholder:font-normal placeholder:text-[var(--ink-subtle)]"
                    />
                  </div>
                </div>
              )}

              {/* Action Strip */}
              <div className="flex flex-wrap items-center gap-3 border-t border-[var(--kraft-rule)] pt-4">
                <PaperButton
                  type="submit"
                  variant="primary"
                  withRivet
                  disabled={!canSubmitAnswer}
                >
                  {evaluating ? 'Evaluando…' : 'Evaluar respuesta'}
                </PaperButton>

                {!canSubmitAnswer && !evaluating && !evaluation && (
                  <span className="text-xs font-medium text-[var(--ink-muted)]">
                    {activeExercise.mode === 'CORRECTION'
                      ? 'Escribe una cadena corregida para evaluar'
                      : 'Selecciona una opción para evaluar'}
                  </span>
                )}

                {evaluation && (
                  <PaperButton variant="secondary" onClick={resetAttempt}>
                    <ResetCrankIcon className="mr-1 inline h-3.5 w-3.5 align-text-bottom" />
                    Reintentar
                  </PaperButton>
                )}

                {!showClassificationSpoiler && (
                  <button
                    type="button"
                    onClick={() => openInSimulator()}
                    className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-bold text-[var(--crimson-deep)] hover:underline"
                  >
                    <span>Abrir en simulador</span>
                    <ArrowRightIcon className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </form>

            {/* Deterministic Verdict & Diagnostic Sheet */}
            {evaluation && (
              <div
                aria-live="polite"
                className="mt-5 space-y-4 border-t-2 border-[var(--ink-charcoal)]/80 pt-5"
              >
                <div
                  className={`flex flex-wrap items-center justify-between gap-3 rounded-[1px] border p-3.5 ${
                    evaluation.isCorrect
                      ? 'border-[var(--forest-accept)]/55 bg-[var(--forest-tint)] text-[var(--forest-accept)]'
                      : 'border-[var(--crimson-fold)]/60 bg-[var(--crimson-tint)] text-[var(--crimson-deep)]'
                  }`}
                >
                  <div className="flex items-start gap-2.5">
                    {evaluation.isCorrect ? (
                      <CheckSealIcon className="mt-0.5 h-4 w-4 shrink-0" />
                    ) : (
                      <AlertPinIcon className="mt-0.5 h-4 w-4 shrink-0" />
                    )}
                    <div>
                      <span className="block text-sm font-bold">
                        {evaluation.isCorrect ? 'Respuesta correcta' : 'Respuesta incorrecta'}
                      </span>
                      <p className="mt-1 mb-0 text-xs leading-relaxed text-[var(--ink-charcoal)]">
                        {formatFormalNotation(evaluation.diagnostic.summary)}
                      </p>
                    </div>
                  </div>

                  {!evaluation.isCorrect && (
                    <button
                      type="button"
                      onClick={() => {
                        setTutorMobileOpen(true);
                        setExplainTriggerSeq((s) => s + 1);
                      }}
                      className="surface-pulp-tab cursor-pointer rounded-[1px] px-3 py-1.5 text-xs font-bold text-[var(--ink-charcoal)] hover:bg-[var(--pulp-bright)]"
                    >
                      Explicar mi error con el tutor
                    </button>
                  )}
                </div>

                {/* Reuse DiagnosticSheet for MEMBERSHIP (single/primary failure) and CORRECTION */}
                {diagnosticForSheet && (
                  <div className="border-t border-[var(--kraft-rule)] pt-4">
                    <DiagnosticSheet
                      diagnostic={diagnosticForSheet}
                      onOpenInSimulator={(corrected) => openInSimulator(corrected)}
                    />
                  </div>
                )}

                {/* Details for Multi-Membership without primaryFailure or Classification */}
                {!diagnosticForSheet &&
                  evaluation.diagnostic.details &&
                  evaluation.diagnostic.details.length > 0 && (
                    <ul className="m-0 list-disc space-y-1.5 border-t border-[var(--kraft-rule)] pt-3 pl-6 text-xs leading-relaxed text-[var(--ink-muted)]">
                      {evaluation.diagnostic.details.map((detail, idx) => (
                        <li key={idx}>{formatFormalNotation(detail)}</li>
                      ))}
                    </ul>
                  )}

                {exercises.length > 1 && evaluation.isCorrect && (
                  <div className="flex justify-end">
                    <PaperButton variant="ink" onClick={() => goRelative(1)}>
                      <span>Siguiente ejercicio</span>
                      <ArrowRightIcon className="ml-1 inline h-4 w-4 align-text-bottom" />
                    </PaperButton>
                  </div>
                )}
              </div>
            )}
          </section>

          {/* Right Socratic Tutor Panel / Drawer */}
          <TutorDrawerPanel
            exercise={activeExercise}
            evaluation={evaluation}
            currentInput={tutorCurrentInput}
            userAttempt={buildCurrentAnswer()}
            mobileOpen={tutorMobileOpen}
            onCloseMobile={() => setTutorMobileOpen(false)}
            onHintUsed={handleHintUsed}
            explainTriggerSeq={explainTriggerSeq}
          />
        </div>
      )}

      {/* Collapsible Recent Attempt History Ledger */}
      {historyOpen && (
        <section
          aria-label="Historial reciente de intentos"
          className="ledger-ruled relative mt-6 rounded-[1px] p-5 sm:p-6"
        >
          <span aria-hidden="true" className="slot-notch-top" />
          <div className="flex flex-wrap items-baseline justify-between gap-2 border-b-2 border-[var(--ink-charcoal)]/80 pb-3">
            <h2 className="type-display text-2xl text-[var(--ink-charcoal)]">
              Historial de intentos
            </h2>
            <Link
              to="/simulador"
              className="text-xs font-bold text-[var(--crimson-deep)] hover:underline"
            >
              Abrir simulador libre
            </Link>
          </div>

          {progress.recentAttempts.length === 0 ? (
            <p className="mt-4 mb-0 text-sm text-[var(--ink-muted)]">
              Aún no registras intentos en esta sesión. Evalúa un ejercicio para ver tu historial.
            </p>
          ) : (
            <div className="mt-3 overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[var(--kraft-rule)] text-[var(--ink-muted)]">
                    <th className="py-2 pr-3 font-bold">Modalidad</th>
                    <th className="py-2 pr-3 font-bold">Nivel</th>
                    <th className="py-2 pr-3 font-bold">Consigna</th>
                    <th className="py-2 pr-3 font-bold">Resultado</th>
                    <th className="py-2 font-bold">Pistas</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--kraft-rule)]">
                  {progress.recentAttempts.map((item) => (
                    <tr key={item.id}>
                      <td className="py-2.5 pr-3 font-semibold text-[var(--ink-charcoal)]">
                        {item.mode ? MODE_LABELS[item.mode] : '—'}
                      </td>
                      <td className="py-2.5 pr-3 text-[var(--ink-muted)]">
                        {item.difficulty ? DIFFICULTY_LABELS[item.difficulty] : '—'}
                      </td>
                      <td className="max-w-[340px] truncate py-2.5 pr-3 text-[var(--ink-charcoal)]">
                        {item.prompt ?? 'Ejercicio'}
                      </td>
                      <td className="py-2.5 pr-3">
                        <span
                          className={`inline-flex items-center gap-1 rounded-[1px] border px-2 py-0.5 text-xs font-bold ${
                            item.isCorrect
                              ? 'border-[var(--forest-accept)]/50 bg-[var(--forest-tint)] text-[var(--forest-accept)]'
                              : 'border-[var(--crimson-fold)]/50 bg-[var(--crimson-tint)] text-[var(--crimson-deep)]'
                          }`}
                        >
                          {item.isCorrect ? 'Acierto' : 'Error'}
                        </span>
                      </td>
                      <td className="type-mono py-2.5 font-bold text-[var(--ink-muted)]">
                        {item.hintsUsed}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}
    </main>
  );
}
