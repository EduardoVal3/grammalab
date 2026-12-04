import { useEffect, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { formatProduction } from '@grammalab/formal-engine';
import DiagnosticPanel from '../diagnostics/DiagnosticPanel';
import {
  buildCorrectionSimulatorState,
  formatDisplayInput,
} from '../diagnostics/diagnosticHelpers';
import {
  EXERCISE_DIFFICULTY_LABELS,
  EXERCISE_MODE_LABELS,
  extractDiagnosticForPanel,
  getClassificationJustifications,
  getExerciseSimulatorTarget,
  getMembershipCandidates,
  isSingleMembershipPayload,
  type EvaluateExerciseAnswer,
  type EvaluateExerciseResponse,
  type ExerciseRecord,
  type GrammarType,
} from './exerciseService';

interface ExerciseRunnerProps {
  exercise: ExerciseRecord;
  isCompleted: boolean;
  evaluating: boolean;
  evaluationError: string | null;
  lastEvaluation: EvaluateExerciseResponse | null;
  onSubmitAnswer: (answer: EvaluateExerciseAnswer) => void;
  onDraftInputChange: (value: string | undefined) => void;
  onAskTutorExplain: () => void;
}

export default function ExerciseRunner({
  exercise,
  isCompleted,
  evaluating,
  evaluationError,
  lastEvaluation,
  onSubmitAnswer,
  onDraftInputChange,
  onAskTutorExplain,
}: ExerciseRunnerProps) {
  const navigate = useNavigate();

  const [singleAccepted, setSingleAccepted] = useState<boolean | null>(null);
  const [selectedStrings, setSelectedStrings] = useState<string[]>([]);
  const [chomskyType, setChomskyType] = useState<GrammarType | null>(null);
  const [justificationId, setJustificationId] = useState<string>('');
  const [correctedInput, setCorrectedInput] = useState<string>('');
  const [validationError, setValidationError] = useState<string | null>(null);

  const singleMembershipInput =
    exercise.mode === 'MEMBERSHIP' &&
    isSingleMembershipPayload(exercise.payloadJson)
      ? exercise.payloadJson.input
      : null;
  const isSingleMembership = singleMembershipInput !== null;
  const membershipCandidates =
    exercise.mode === 'MEMBERSHIP'
      ? getMembershipCandidates(exercise.payloadJson)
      : null;
  const justifications =
    exercise.mode === 'CLASSIFICATION'
      ? getClassificationJustifications(exercise.payloadJson)
      : [];
  const originalCorrectionInput =
    exercise.mode === 'CORRECTION' && typeof exercise.payloadJson.input === 'string'
      ? exercise.payloadJson.input
      : '';

  // Reiniciar estado de formulario cuando cambia el ejercicio activo.
  useEffect(() => {
    setSingleAccepted(null);
    setSelectedStrings([]);
    setChomskyType(null);
    setJustificationId('');
    const initialCorrection =
      exercise.mode === 'CORRECTION' &&
      typeof exercise.payloadJson.input === 'string'
        ? exercise.payloadJson.input
        : '';
    setCorrectedInput(initialCorrection);
    setValidationError(null);
    onDraftInputChange(
      exercise.mode === 'CORRECTION' ? initialCorrection : undefined
    );
  }, [exercise.id, exercise.mode, exercise.payloadJson, onDraftInputChange]);

  function toggleCandidate(candidate: string) {
    setSelectedStrings((prev) =>
      prev.includes(candidate)
        ? prev.filter((item) => item !== candidate)
        : [...prev, candidate]
    );
    setValidationError(null);
  }

  function handleCorrectionChange(next: string) {
    setCorrectedInput(next);
    setValidationError(null);
    onDraftInputChange(next);
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setValidationError(null);

    if (exercise.mode === 'MEMBERSHIP') {
      if (isSingleMembership) {
        if (singleAccepted === null) {
          setValidationError(
            'Selecciona si la cadena pertenece o no pertenece al lenguaje.'
          );
          return;
        }
        onSubmitAnswer({ accepted: singleAccepted });
        return;
      }

      onSubmitAnswer({ selectedStrings });
      return;
    }

    if (exercise.mode === 'CLASSIFICATION') {
      if (!chomskyType) {
        setValidationError(
          'Selecciona si la gramática es Tipo 3 (Regular) o Tipo 2 (Libre de Contexto).'
        );
        return;
      }
      if (justifications.length > 0 && !justificationId) {
        setValidationError(
          'Elige también la justificación estructural que respalda tu clasificación.'
        );
        return;
      }
      onSubmitAnswer({
        chomskyType,
        ...(justificationId ? { justificationId } : {}),
      });
      return;
    }

    onSubmitAnswer({ correctedInput });
  }

  function handleOpenInSimulator() {
    const target = getExerciseSimulatorTarget(exercise, lastEvaluation);
    const inputToTest =
      exercise.mode === 'CORRECTION' && !lastEvaluation
        ? correctedInput
        : target.input;

    navigate('/simulador', {
      state: buildCorrectionSimulatorState({
        grammarId: exercise.grammar.id,
        grammar: exercise.grammar.definitionJson,
        title: exercise.grammar.title,
        description: exercise.grammar.description,
        input: inputToTest,
        engine: target.engine,
      }),
    });
  }

  const hideGrammarTypeSpoiler =
    exercise.mode === 'CLASSIFICATION' && !lastEvaluation;

  const panelDiagnostic = extractDiagnosticForPanel(lastEvaluation);

  return (
    <div className="space-y-5">
      {/* Tarjeta principal del ejercicio */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full bg-indigo-100 px-2.5 py-0.5 text-xs font-bold text-indigo-800">
              {EXERCISE_MODE_LABELS[exercise.mode]}
            </span>
            <span
              className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                exercise.difficulty === 'BASIC'
                  ? 'bg-emerald-100 text-emerald-800'
                  : exercise.difficulty === 'INTERMEDIATE'
                    ? 'bg-amber-100 text-amber-900'
                    : 'bg-rose-100 text-rose-800'
              }`}
            >
              {EXERCISE_DIFFICULTY_LABELS[exercise.difficulty]}
            </span>
            {!exercise.isTemplate && (
              <span className="rounded-full bg-violet-100 px-2.5 py-0.5 text-xs font-semibold text-violet-800">
                Generado
              </span>
            )}
            {isCompleted && (
              <span className="rounded-full bg-emerald-600 px-2.5 py-0.5 text-xs font-bold text-white">
                ✓ Resuelto
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={handleOpenInSimulator}
            className="rounded-lg border border-indigo-200 bg-indigo-50/70 px-3 py-1.5 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-100"
          >
            Probar en Simulador →
          </button>
        </div>

        {/* Consigna */}
        <h2 className="mt-4 text-lg font-bold leading-snug text-slate-900 sm:text-xl">
          {exercise.prompt}
        </h2>

        {/* Gramática de referencia */}
        <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50/80 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
                Gramática de referencia
              </span>
              <h3 className="text-sm font-bold text-slate-900">
                {exercise.grammar.title}
              </h3>
            </div>

            {!hideGrammarTypeSpoiler ? (
              <span
                className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                  exercise.grammar.type === 'REGULAR'
                    ? 'bg-emerald-100 text-emerald-800'
                    : 'bg-indigo-100 text-indigo-800'
                }`}
              >
                {exercise.grammar.type === 'REGULAR'
                  ? 'Tipo 3 · Regular'
                  : 'Tipo 2 · Libre de Contexto'}
              </span>
            ) : (
              <span className="rounded-full bg-slate-200 px-2.5 py-0.5 text-[11px] font-semibold text-slate-600">
                Tipo por determinar
              </span>
            )}
          </div>

          <div className="mt-2.5 flex flex-wrap gap-4 font-mono text-xs text-slate-700">
            <span>
              <strong>V</strong> ={' '}
              {`{${exercise.grammar.definitionJson.nonTerminals.join(', ')}}`}
            </span>
            <span>
              <strong>Σ</strong> ={' '}
              {`{${exercise.grammar.definitionJson.terminals.join(', ')}}`}
            </span>
            <span>
              <strong>S</strong> = {exercise.grammar.definitionJson.startSymbol}
            </span>
          </div>

          <div className="mt-2.5 flex flex-wrap gap-1.5 font-mono text-xs text-slate-800">
            {exercise.grammar.definitionJson.productions.map((prod, idx) => (
              <span
                key={`${prod.left}-${idx}`}
                className="rounded-md border border-slate-200 bg-white px-2 py-0.5"
              >
                {formatProduction(prod)}
              </span>
            ))}
          </div>
        </div>

        {/* Formulario de respuesta según modalidad */}
        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          {/* MODALIDAD 1A: MEMBERSHIP individual */}
          {singleMembershipInput !== null && (
            <div className="space-y-3">
              <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-center">
                <span className="block text-[11px] font-bold uppercase tracking-wide text-slate-500">
                  Cadena a evaluar (w)
                </span>
                <code className="mt-1 inline-block font-mono text-xl font-bold text-slate-900">
                  {formatDisplayInput(singleMembershipInput)}
                </code>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => {
                    setSingleAccepted(true);
                    setValidationError(null);
                  }}
                  className={`rounded-xl border-2 px-4 py-3 text-left transition ${
                    singleAccepted === true
                      ? 'border-emerald-600 bg-emerald-50 text-emerald-950 ring-2 ring-emerald-100'
                      : 'border-slate-200 bg-white text-slate-700 hover:border-emerald-300'
                  }`}
                >
                  <div className="text-sm font-bold">✓ Sí, pertenece</div>
                  <div className="mt-0.5 font-mono text-xs text-slate-500">
                    w ∈ L(G)
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setSingleAccepted(false);
                    setValidationError(null);
                  }}
                  className={`rounded-xl border-2 px-4 py-3 text-left transition ${
                    singleAccepted === false
                      ? 'border-rose-600 bg-rose-50 text-rose-950 ring-2 ring-rose-100'
                      : 'border-slate-200 bg-white text-slate-700 hover:border-rose-300'
                  }`}
                >
                  <div className="text-sm font-bold">✕ No pertenece</div>
                  <div className="mt-0.5 font-mono text-xs text-slate-500">
                    w ∉ L(G)
                  </div>
                </button>
              </div>
            </div>
          )}

          {/* MODALIDAD 1B: MEMBERSHIP múltiple */}
          {exercise.mode === 'MEMBERSHIP' && membershipCandidates && (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-700">
                  Marca todas las cadenas que pertenecen a L(G):
                </span>
                <span className="font-mono text-slate-500">
                  {selectedStrings.length} seleccionada(s)
                </span>
              </div>

              <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                {membershipCandidates.map((candidate) => {
                  const checked = selectedStrings.includes(candidate);
                  return (
                    <button
                      key={candidate}
                      type="button"
                      role="checkbox"
                      aria-checked={checked}
                      onClick={() => toggleCandidate(candidate)}
                      className={`flex items-center justify-between rounded-xl border-2 px-3.5 py-2.5 font-mono text-sm font-bold transition ${
                        checked
                          ? 'border-indigo-600 bg-indigo-50 text-indigo-900 ring-2 ring-indigo-100'
                          : 'border-slate-200 bg-white text-slate-800 hover:border-indigo-300'
                      }`}
                    >
                      <span>{formatDisplayInput(candidate)}</span>
                      <span
                        className={`flex h-5 w-5 items-center justify-center rounded border text-xs ${
                          checked
                            ? 'border-indigo-600 bg-indigo-600 text-white'
                            : 'border-slate-300 bg-white text-transparent'
                        }`}
                      >
                        ✓
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* MODALIDAD 2: CLASSIFICATION */}
          {exercise.mode === 'CLASSIFICATION' && (
            <div className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                {(
                  [
                    {
                      value: 'REGULAR',
                      title: 'Tipo 3 · Regular',
                      subtitle:
                        'Producciones lineales (derecha o izquierda). Reconocible por AFD.',
                    },
                    {
                      value: 'CONTEXT_FREE',
                      title: 'Tipo 2 · Libre de Contexto',
                      subtitle:
                        'Permite anidamiento / auto-incrustación. Requiere PDA o CYK.',
                    },
                  ] as const
                ).map((option) => (
                  <button
                    key={option.value}
                    type="button"
                    onClick={() => {
                      setChomskyType(option.value);
                      setValidationError(null);
                    }}
                    className={`rounded-xl border-2 p-3.5 text-left transition ${
                      chomskyType === option.value
                        ? 'border-indigo-600 bg-indigo-50/70 ring-2 ring-indigo-100'
                        : 'border-slate-200 bg-white hover:border-indigo-300'
                    }`}
                  >
                    <div className="text-sm font-bold text-slate-900">
                      {option.title}
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-slate-600">
                      {option.subtitle}
                    </p>
                  </button>
                ))}
              </div>

              {justifications.length > 0 && (
                <fieldset className="space-y-2">
                  <legend className="text-xs font-bold uppercase tracking-wide text-slate-500">
                    Justificación estructural
                  </legend>
                  <div className="space-y-2">
                    {justifications.map((item) => {
                      const selected = justificationId === item.id;
                      return (
                        <label
                          key={item.id}
                          className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3 text-xs transition ${
                            selected
                              ? 'border-indigo-500 bg-indigo-50/60 text-indigo-950'
                              : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                          }`}
                        >
                          <input
                            type="radio"
                            name={`justification-${exercise.id}`}
                            value={item.id}
                            checked={selected}
                            onChange={() => {
                              setJustificationId(item.id);
                              setValidationError(null);
                            }}
                            className="mt-0.5 accent-indigo-600"
                          />
                          <span className="leading-relaxed">{item.text}</span>
                        </label>
                      );
                    })}
                  </div>
                </fieldset>
              )}
            </div>
          )}

          {/* MODALIDAD 3: CORRECTION */}
          {exercise.mode === 'CORRECTION' && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-200 bg-rose-50/70 px-4 py-2.5 text-xs">
                <span className="font-semibold text-rose-900">
                  Cadena inválida original:{' '}
                  <code className="ml-1 rounded bg-white px-2 py-0.5 font-mono text-sm font-bold text-rose-800">
                    {formatDisplayInput(originalCorrectionInput)}
                  </code>
                </span>
                <button
                  type="button"
                  onClick={() => handleCorrectionChange(originalCorrectionInput)}
                  className="font-semibold text-rose-700 hover:underline"
                >
                  Restaurar original
                </button>
              </div>

              <div>
                <label
                  htmlFor="exercise-correction-input"
                  className="block text-xs font-bold uppercase tracking-wide text-slate-500"
                >
                  Tu cadena corregida (se valida determinísticamente en el motor)
                </label>
                <div className="mt-1.5 flex items-center gap-2">
                  <input
                    id="exercise-correction-input"
                    type="text"
                    value={correctedInput}
                    onChange={(e) => handleCorrectionChange(e.target.value)}
                    placeholder="Escribe una cadena válida ∈ L(G) o usa ε"
                    maxLength={200}
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 font-mono text-sm text-slate-900 outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
                  />
                  <button
                    type="button"
                    onClick={() => handleCorrectionChange('')}
                    className="shrink-0 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 font-mono text-xs font-bold text-slate-700 hover:bg-slate-100"
                    title="Probar cadena vacía (ε)"
                  >
                    ε
                  </button>
                </div>
              </div>
            </div>
          )}

          {validationError && (
            <div
              role="alert"
              className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs font-medium text-amber-900"
            >
              {validationError}
            </div>
          )}

          {evaluationError && (
            <div
              role="alert"
              className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800"
            >
              {evaluationError}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <button
              type="submit"
              disabled={evaluating}
              className="rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-2xs transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-55"
            >
              {evaluating ? 'Evaluando en el motor formal...' : 'Evaluar respuesta'}
            </button>

            <span className="text-[11px] text-slate-400">
              Verificación 100 % determinista en @grammalab/formal-engine
            </span>
          </div>
        </form>
      </section>

      {/* Retroalimentación determinista inmediata */}
      {lastEvaluation && (
        <div className="space-y-4">
          <div
            role="status"
            className={`rounded-2xl border p-4 shadow-sm ${
              lastEvaluation.isCorrect
                ? 'border-emerald-200 bg-emerald-50 text-emerald-950'
                : 'border-rose-200 bg-rose-50 text-rose-950'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span
                  className={`rounded-full px-3 py-1 text-xs font-extrabold uppercase text-white ${
                    lastEvaluation.isCorrect ? 'bg-emerald-600' : 'bg-rose-600'
                  }`}
                >
                  {lastEvaluation.isCorrect ? '✓ ¡Correcto!' : '✕ Incorrecto'}
                </span>
                <p className="text-sm font-semibold">
                  {lastEvaluation.diagnostic.summary}
                </p>
              </div>

              {!lastEvaluation.isCorrect && (
                <button
                  type="button"
                  onClick={onAskTutorExplain}
                  className="rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white shadow-2xs transition hover:bg-rose-700"
                >
                  Explicar mi error con Tutor IA
                </button>
              )}
            </div>

            {lastEvaluation.diagnostic.details &&
              lastEvaluation.diagnostic.details.length > 0 &&
              !panelDiagnostic && (
                <ul className="mt-3 space-y-1 text-xs opacity-95">
                  {lastEvaluation.diagnostic.details.map((item, idx) => (
                    <li key={`${item}-${idx}`} className="flex items-start gap-2">
                      <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-current" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              )}
          </div>

          {/* Desglose por candidato para MEMBERSHIP múltiple */}
          {lastEvaluation.mode === 'MEMBERSHIP' &&
            Array.isArray(lastEvaluation.diagnostic.candidateResults) && (
              <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500">
                  Veredicto determinista por cadena candidata
                </h3>
                <div className="mt-3 grid gap-2 sm:grid-cols-2">
                  {lastEvaluation.diagnostic.candidateResults.map((item) => {
                    const isFalsePositive =
                      lastEvaluation.diagnostic.falsePositives?.includes(
                        item.candidate
                      );
                    const isMissing =
                      lastEvaluation.diagnostic.missingValid?.includes(
                        item.candidate
                      );
                    return (
                      <div
                        key={item.candidate}
                        className={`rounded-xl border p-3 text-xs ${
                          isFalsePositive || isMissing
                            ? 'border-rose-200 bg-rose-50/60'
                            : 'border-slate-200 bg-slate-50/70'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <code className="font-mono text-sm font-bold text-slate-900">
                            {formatDisplayInput(item.candidate)}
                          </code>
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                              item.accepted
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-rose-100 text-rose-800'
                            }`}
                          >
                            {item.accepted ? '∈ L(G)' : '∉ L(G)'}
                          </span>
                        </div>
                        <p className="mt-1 text-[11px] leading-snug text-slate-600">
                          {item.summary}
                        </p>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}

          {/* Detalle estructural para CLASSIFICATION */}
          {lastEvaluation.mode === 'CLASSIFICATION' &&
            Array.isArray(lastEvaluation.diagnostic.nonRegularProductions) &&
            lastEvaluation.diagnostic.nonRegularProductions.length > 0 && (
              <section className="rounded-2xl border border-indigo-200 bg-white p-4 shadow-sm">
                <h3 className="text-xs font-bold uppercase tracking-wide text-indigo-800">
                  Producciones que rompen regularidad (Tipo 3 → Tipo 2)
                </h3>
                <div className="mt-2.5 space-y-2">
                  {lastEvaluation.diagnostic.nonRegularProductions.map(
                    (item, idx) => (
                      <div
                        key={`${item.rule}-${idx}`}
                        className="rounded-xl border border-indigo-100 bg-indigo-50/50 px-3 py-2 text-xs"
                      >
                        <code className="font-mono font-bold text-indigo-900">
                          {item.rule}
                        </code>
                        <span className="ml-2 text-slate-700">
                          — {item.reason}
                        </span>
                      </div>
                    )
                  )}
                </div>
              </section>
            )}

          {/* Panel de diagnóstico formal reutilizado de Subfase 3.3 */}
          {panelDiagnostic && (
            <DiagnosticPanel
              diagnostic={panelDiagnostic}
              grammar={exercise.grammar.definitionJson}
              grammarId={exercise.grammar.id}
              grammarTitle={exercise.grammar.title}
              grammarDescription={exercise.grammar.description}
              showOpenInSimulator
              compact
            />
          )}
        </div>
      )}
    </div>
  );
}
