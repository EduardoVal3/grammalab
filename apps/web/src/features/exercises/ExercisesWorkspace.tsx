import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSession } from '../../context/SessionContext';
import TutorAssistantPanel from '../assistant/TutorAssistantPanel';
import ExerciseRunner from './ExerciseRunner';
import ProgressSummaryBar from './ProgressSummaryBar';
import {
  EXERCISE_DIFFICULTY_LABELS,
  EXERCISE_MODE_LABELS,
  evaluateExercise,
  fetchExerciseProgress,
  generateNewExercise,
  listExercises,
  loadLocalGuestProgress,
  recordLocalGuestAttempt,
  resolveEffectiveProgress,
  type EvaluateExerciseAnswer,
  type EvaluateExerciseResponse,
  type ExerciseDifficulty,
  type ExerciseMode,
  type ExerciseProgressResponse,
  type ExerciseRecord,
  type GrammarType,
} from './exerciseService';

interface ExercisesWorkspaceProps {
  onRequestAuth?: () => void;
}

type ModeFilter = 'ALL' | ExerciseMode;
type DifficultyFilter = 'ALL' | ExerciseDifficulty;
type GenGrammarType = 'ANY' | GrammarType;

export default function ExercisesWorkspace({
  onRequestAuth,
}: ExercisesWorkspaceProps) {
  const { user, sessionKey, isAuthenticated } = useSession();

  const [modeFilter, setModeFilter] = useState<ModeFilter>('ALL');
  const [difficultyFilter, setDifficultyFilter] =
    useState<DifficultyFilter>('ALL');

  const [exercises, setExercises] = useState<ExerciseRecord[]>([]);
  const [selectedId, setSelectedId] = useState<string>('');
  const [loadingList, setLoadingList] = useState(true);
  const [listError, setListError] = useState<string | null>(null);
  const [slowLoad, setSlowLoad] = useState(false);

  // Generador dinámico
  const [showGenerator, setShowGenerator] = useState(false);
  const [genMode, setGenMode] = useState<ExerciseMode>('CORRECTION');
  const [genDifficulty, setGenDifficulty] =
    useState<ExerciseDifficulty>('INTERMEDIATE');
  const [genGrammarType, setGenGrammarType] = useState<GenGrammarType>('ANY');
  const [generating, setGenerating] = useState(false);
  const [generatorError, setGeneratorError] = useState<string | null>(null);

  // Estado del intento activo + conexión con Tutor IA
  const [evaluating, setEvaluating] = useState(false);
  const [evaluationError, setEvaluationError] = useState<string | null>(null);
  const [lastEvaluation, setLastEvaluation] =
    useState<EvaluateExerciseResponse | null>(null);
  const [lastSubmittedAnswer, setLastSubmittedAnswer] =
    useState<EvaluateExerciseAnswer | null>(null);
  const [draftCorrectionInput, setDraftCorrectionInput] = useState<
    string | undefined
  >(undefined);
  const [hintsUsed, setHintsUsed] = useState(0);
  const [explainSignal, setExplainSignal] = useState(0);

  // Progreso (servidor + respaldo local invitado)
  const [serverProgress, setServerProgress] =
    useState<ExerciseProgressResponse | null>(null);
  const [localGuestProgress, setLocalGuestProgress] =
    useState<ExerciseProgressResponse>(() =>
      loadLocalGuestProgress(sessionKey)
    );
  const [loadingProgress, setLoadingProgress] = useState(true);

  useEffect(() => {
    if (!loadingList) {
      setSlowLoad(false);
      return;
    }
    const timer = window.setTimeout(() => setSlowLoad(true), 3500);
    return () => window.clearTimeout(timer);
  }, [loadingList]);

  const refreshExercises = useCallback(async () => {
    setLoadingList(true);
    setListError(null);
    try {
      const items = await listExercises({
        ...(modeFilter !== 'ALL' ? { mode: modeFilter } : {}),
        ...(difficultyFilter !== 'ALL' ? { difficulty: difficultyFilter } : {}),
      });
      setExercises(items);
      setSelectedId((prev) => {
        if (prev && items.some((item) => item.id === prev)) return prev;
        return items[0]?.id ?? '';
      });
    } catch (err) {
      setListError(
        err instanceof Error
          ? err.message
          : 'No se pudo cargar el banco de ejercicios.'
      );
    } finally {
      setLoadingList(false);
    }
  }, [modeFilter, difficultyFilter]);

  const refreshProgress = useCallback(async () => {
    setLoadingProgress(true);
    if (!isAuthenticated) {
      setLocalGuestProgress(loadLocalGuestProgress(sessionKey));
    }
    try {
      const remote = await fetchExerciseProgress({
        sessionKey,
        isAuthenticated,
      });
      setServerProgress(remote);
    } catch {
      setServerProgress(null);
    } finally {
      setLoadingProgress(false);
    }
  }, [sessionKey, isAuthenticated]);

  useEffect(() => {
    void refreshExercises();
  }, [refreshExercises]);

  useEffect(() => {
    void refreshProgress();
  }, [refreshProgress, user?.id]);

  const activeExercise = useMemo(
    () =>
      exercises.find((item) => item.id === selectedId) ?? exercises[0] ?? null,
    [exercises, selectedId]
  );

  const effectiveProgress = useMemo(
    () =>
      resolveEffectiveProgress(
        serverProgress,
        localGuestProgress,
        isAuthenticated
      ),
    [serverProgress, localGuestProgress, isAuthenticated]
  );

  const completedSet = useMemo(
    () => new Set(effectiveProgress.progress.completedExerciseIds),
    [effectiveProgress.progress.completedExerciseIds]
  );

  function handleSelectExercise(id: string) {
    if (id === activeExercise?.id) return;
    setSelectedId(id);
    setLastEvaluation(null);
    setLastSubmittedAnswer(null);
    setEvaluationError(null);
    setHintsUsed(0);
  }

  async function handleGenerateExercise() {
    setGenerating(true);
    setGeneratorError(null);
    try {
      const created = await generateNewExercise({
        mode: genMode,
        difficulty: genDifficulty,
        ...(genGrammarType !== 'ANY' ? { grammarType: genGrammarType } : {}),
      });

      // Ajustar filtros si ocultarían el ejercicio recién generado.
      if (modeFilter !== 'ALL' && modeFilter !== created.mode) {
        setModeFilter('ALL');
      }
      if (
        difficultyFilter !== 'ALL' &&
        difficultyFilter !== created.difficulty
      ) {
        setDifficultyFilter('ALL');
      }

      setExercises((prev) => [
        created,
        ...prev.filter((item) => item.id !== created.id),
      ]);
      setSelectedId(created.id);
      setLastEvaluation(null);
      setLastSubmittedAnswer(null);
      setEvaluationError(null);
      setHintsUsed(0);
      setShowGenerator(false);
    } catch (err) {
      setGeneratorError(
        err instanceof Error
          ? err.message
          : 'No se pudo generar un nuevo ejercicio.'
      );
    } finally {
      setGenerating(false);
    }
  }

  async function handleEvaluateAnswer(answer: EvaluateExerciseAnswer) {
    if (!activeExercise) return;
    setEvaluating(true);
    setEvaluationError(null);
    setLastSubmittedAnswer(answer);

    try {
      const response = await evaluateExercise(activeExercise.id, answer, {
        sessionKey,
        hintsUsed,
        isAuthenticated,
      });
      setLastEvaluation(response);

      if (!isAuthenticated) {
        const updatedLocal = recordLocalGuestAttempt(sessionKey, {
          id: response.attemptId,
          exerciseId: activeExercise.id,
          mode: activeExercise.mode,
          difficulty: activeExercise.difficulty,
          prompt: activeExercise.prompt,
          isCorrect: response.isCorrect,
          hintsUsed,
          createdAt: response.createdAt,
        });
        setLocalGuestProgress(updatedLocal);
      }

      void refreshProgress();
    } catch (err) {
      setEvaluationError(
        err instanceof Error
          ? err.message
          : 'No se pudo evaluar el ejercicio. Intenta nuevamente.'
      );
    } finally {
      setEvaluating(false);
    }
  }

  const handleHintUsed = useCallback(() => {
    setHintsUsed((prev) => prev + 1);
  }, []);

  const handleDraftInputChange = useCallback((value: string | undefined) => {
    setDraftCorrectionInput(value);
  }, []);

  return (
    <div className="space-y-6">
      {/* Encabezado */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <span className="text-xs font-semibold uppercase tracking-widest text-indigo-600">
            Módulos 4 y 5 · Evaluación Determinista + Tutor IA
          </span>
          <h1 className="mt-1 text-2xl font-bold text-slate-900 sm:text-3xl">
            Ejercicios Interactivos y Tutor Pedagógico
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Practica pertenencia, clasificación de Chomsky y corrección guiada
            con diagnóstico exacto y pistas socráticas progresivas.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowGenerator((prev) => !prev)}
          className="rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white shadow-2xs transition hover:bg-indigo-700"
        >
          {showGenerator ? 'Cerrar generador' : '+ Generar ejercicio dinámico'}
        </button>
      </div>

      {/* Generador dinámico de ejercicios */}
      {showGenerator && (
        <section className="rounded-2xl border border-indigo-200 bg-indigo-50/60 p-4 shadow-sm sm:p-5">
          <div className="flex flex-wrap items-end gap-4">
            <div className="min-w-[160px] flex-1">
              <label
                htmlFor="gen-mode"
                className="block text-[11px] font-bold uppercase tracking-wide text-indigo-900"
              >
                Modalidad
              </label>
              <select
                id="gen-mode"
                value={genMode}
                onChange={(e) => setGenMode(e.target.value as ExerciseMode)}
                className="mt-1 w-full rounded-xl border border-indigo-200 bg-white px-3 py-2 text-xs font-medium text-slate-900"
              >
                <option value="MEMBERSHIP">Pertenencia (w ∈ L)</option>
                <option value="CLASSIFICATION">Clasificación (Tipo 3 / 2)</option>
                <option value="CORRECTION">Corrección guiada</option>
              </select>
            </div>

            <div className="min-w-[150px] flex-1">
              <label
                htmlFor="gen-difficulty"
                className="block text-[11px] font-bold uppercase tracking-wide text-indigo-900"
              >
                Dificultad
              </label>
              <select
                id="gen-difficulty"
                value={genDifficulty}
                onChange={(e) =>
                  setGenDifficulty(e.target.value as ExerciseDifficulty)
                }
                className="mt-1 w-full rounded-xl border border-indigo-200 bg-white px-3 py-2 text-xs font-medium text-slate-900"
              >
                <option value="BASIC">Básico</option>
                <option value="INTERMEDIATE">Intermedio</option>
                <option value="CHALLENGE">Reto</option>
              </select>
            </div>

            <div className="min-w-[170px] flex-1">
              <label
                htmlFor="gen-grammar-type"
                className="block text-[11px] font-bold uppercase tracking-wide text-indigo-900"
              >
                Tipo de gramática
              </label>
              <select
                id="gen-grammar-type"
                value={genGrammarType}
                onChange={(e) =>
                  setGenGrammarType(e.target.value as GenGrammarType)
                }
                className="mt-1 w-full rounded-xl border border-indigo-200 bg-white px-3 py-2 text-xs font-medium text-slate-900"
              >
                <option value="ANY">Cualquiera (Tipo 3 o Tipo 2)</option>
                <option value="REGULAR">Solo Tipo 3 (Regular)</option>
                <option value="CONTEXT_FREE">Solo Tipo 2 (GLC)</option>
              </select>
            </div>

            <button
              type="button"
              disabled={generating}
              onClick={() => void handleGenerateExercise()}
              className="rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white shadow-2xs transition hover:bg-indigo-700 disabled:opacity-50"
            >
              {generating ? 'Generando...' : 'Crear y abrir'}
            </button>
          </div>

          {generatorError && (
            <p role="alert" className="mt-2.5 text-xs font-medium text-rose-700">
              {generatorError}
            </p>
          )}
        </section>
      )}

      {/* Tablero de progreso y racha */}
      <ProgressSummaryBar
        progress={effectiveProgress.progress}
        source={effectiveProgress.source}
        isAuthenticated={isAuthenticated}
        loading={loadingProgress}
        onRequestAuth={onRequestAuth}
      />

      {/* Área principal de 3 paneles: Banco | Ejercicio activo | Tutor IA */}
      <div className="grid items-start gap-6 xl:grid-cols-[290px_minmax(0,1fr)_360px]">
        {/* Panel izquierdo: Filtros y lista de ejercicios */}
        <aside className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-slate-900">
              Banco de ejercicios
            </h2>
            <span className="rounded-full bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-semibold text-slate-600">
              {exercises.length}
            </span>
          </div>

          {/* Filtros por modalidad */}
          <div className="mt-3 space-y-2.5">
            <div>
              <span className="block text-[10px] font-bold uppercase tracking-wide text-slate-400">
                Modalidad
              </span>
              <div className="mt-1 flex flex-wrap gap-1">
                {(
                  [
                    { value: 'ALL', label: 'Todas' },
                    { value: 'MEMBERSHIP', label: 'Pertenencia' },
                    { value: 'CLASSIFICATION', label: 'Clasificación' },
                    { value: 'CORRECTION', label: 'Corrección' },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.value}
                    type="button"
                    onClick={() => setModeFilter(item.value)}
                    className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition ${
                      modeFilter === item.value
                        ? 'bg-indigo-600 text-white'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Filtros por dificultad */}
            <div>
              <span className="block text-[10px] font-bold uppercase tracking-wide text-slate-400">
                Dificultad
              </span>
              <div className="mt-1 grid grid-cols-4 rounded-lg bg-slate-100 p-0.5 text-[11px]">
                {(
                  [
                    { value: 'ALL', label: 'Todas' },
                    { value: 'BASIC', label: 'Básico' },
                    { value: 'INTERMEDIATE', label: 'Medio' },
                    { value: 'CHALLENGE', label: 'Reto' },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.value}
                    type="button"
                    onClick={() => setDifficultyFilter(item.value)}
                    className={`rounded-md py-1 font-semibold transition ${
                      difficultyFilter === item.value
                        ? 'bg-white text-indigo-700 shadow-2xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Lista de ejercicios */}
          <div className="mt-4 max-h-[540px] space-y-2 overflow-y-auto pr-1">
            {loadingList ? (
              <div className="space-y-2 py-6 text-center text-xs text-slate-500">
                <p>Cargando ejercicios...</p>
                {slowLoad && (
                  <p className="text-[11px] text-amber-700">
                    El servidor puede estar iniciando en frío; espera un
                    momento...
                  </p>
                )}
              </div>
            ) : listError ? (
              <div className="space-y-2 rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-xs text-rose-800">
                <p>{listError}</p>
                <button
                  type="button"
                  onClick={() => void refreshExercises()}
                  className="rounded-lg border border-rose-300 bg-white px-2.5 py-1 font-semibold text-rose-700 hover:bg-rose-100"
                >
                  Reintentar
                </button>
              </div>
            ) : exercises.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-4 text-center text-xs text-slate-500">
                No hay ejercicios con estos filtros. Prueba generar uno nuevo.
              </div>
            ) : (
              exercises.map((item) => {
                const isSelected = activeExercise?.id === item.id;
                const done = completedSet.has(item.id);
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleSelectExercise(item.id)}
                    className={`w-full rounded-xl border p-3 text-left transition ${
                      isSelected
                        ? 'border-indigo-500 bg-indigo-50/70 ring-1 ring-indigo-200'
                        : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/70'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-1">
                      <span className="text-[10px] font-bold uppercase tracking-wide text-indigo-700">
                        {EXERCISE_MODE_LABELS[item.mode]} ·{' '}
                        {EXERCISE_DIFFICULTY_LABELS[item.difficulty]}
                      </span>
                      {done && (
                        <span
                          className="rounded-full bg-emerald-100 px-1.5 py-0.5 text-[10px] font-bold text-emerald-800"
                          title="Resuelto correctamente"
                        >
                          ✓
                        </span>
                      )}
                    </div>
                    <p className="mt-1 line-clamp-2 text-xs font-semibold text-slate-900">
                      {item.prompt}
                    </p>
                    <span className="mt-1 block truncate text-[11px] text-slate-500">
                      {item.grammar.title}
                    </span>
                  </button>
                );
              })
            )}
          </div>
        </aside>

        {/* Panel central: Ejercicio activo y retroalimentación determinista */}
        <div className="min-w-0">
          {activeExercise ? (
            <ExerciseRunner
              exercise={activeExercise}
              isCompleted={completedSet.has(activeExercise.id)}
              evaluating={evaluating}
              evaluationError={evaluationError}
              lastEvaluation={lastEvaluation}
              onSubmitAnswer={(answer) => void handleEvaluateAnswer(answer)}
              onDraftInputChange={handleDraftInputChange}
              onAskTutorExplain={() => setExplainSignal((prev) => prev + 1)}
            />
          ) : (
            <section className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 shadow-sm">
              {loadingList
                ? 'Cargando ejercicios del laboratorio...'
                : 'Selecciona un ejercicio del banco o genera uno dinámico para comenzar.'}
            </section>
          )}
        </div>

        {/* Panel derecho: Asistente Pedagógico IA */}
        <TutorAssistantPanel
          exercise={activeExercise}
          lastEvaluation={lastEvaluation}
          lastSubmittedAnswer={lastSubmittedAnswer}
          currentDraftInput={draftCorrectionInput}
          sessionKey={sessionKey}
          isAuthenticated={isAuthenticated}
          hintsUsed={hintsUsed}
          explainSignal={explainSignal}
          onHintUsed={handleHintUsed}
        />
      </div>
    </div>
  );
}
