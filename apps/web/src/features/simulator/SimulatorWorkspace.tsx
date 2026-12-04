import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import {
  formatProduction,
  validateAndClassifyGrammar,
  type SimulationEngine,
} from '@grammalab/formal-engine';
import { useSession } from '../../context/SessionContext';
import { listGrammars } from '../grammars/grammarService';
import type { GrammarRecord, StoredGrammarDefinition } from '../grammars/types';
import CykVisualizer from './CykVisualizer';
import DfaFlowView from './DfaFlowView';
import PdaVisualizer from './PdaVisualizer';
import PlaybackControls, {
  SPEED_DELAY_MS,
  type PlaybackSpeed,
} from './PlaybackControls';
import DiagnosticPanel from '../diagnostics/DiagnosticPanel';
import { buildDiagnosticFromSimulation } from '../diagnostics/diagnosticHelpers';
import {
  BUILTIN_FALLBACK_GRAMMARS,
  HALT_REASON_LABELS,
  getSuggestedInputs,
  runClientSimulation,
  toPureGrammar,
  type SimulatorLocationState,
} from './simulatorEngine';
import TraceTable from './TraceTable';

export type { SimulatorLocationState };

const DRAFT_GRAMMAR_ID = '__constructor_draft__';

function isValidEngine(value: string | null | undefined): value is SimulationEngine {
  return value === 'DFA' || value === 'PDA' || value === 'CYK';
}

function defaultEngineForGrammar(definition: StoredGrammarDefinition): SimulationEngine {
  const validation = validateAndClassifyGrammar(toPureGrammar(definition));
  return validation.chomskyType === 'REGULAR' ? 'DFA' : 'PDA';
}

export default function SimulatorWorkspace() {
  const { user } = useSession();
  const location = useLocation();
  const [searchParams] = useSearchParams();

  const initialState = (location.state as SimulatorLocationState | null) ?? null;
  const queryGrammarId = searchParams.get('grammarId') ?? initialState?.grammarId ?? null;
  const queryInput = searchParams.get('input') ?? initialState?.input ?? null;
  const rawQueryEngine = searchParams.get('engine') ?? initialState?.engine ?? null;
  const queryEngine = isValidEngine(rawQueryEngine) ? rawQueryEngine : null;

  const initialDraftRecord: GrammarRecord | null = useMemo(() => {
    if (!initialState?.grammar) return null;
    const validation = validateAndClassifyGrammar(
      toPureGrammar(initialState.grammar)
    );
    return {
      id: initialState.grammarId ?? DRAFT_GRAMMAR_ID,
      title: initialState.title?.trim() || 'Gramática desde el Constructor',
      description: initialState.description?.trim() || null,
      type: validation.chomskyType ?? 'CONTEXT_FREE',
      definitionJson: initialState.grammar,
      isTemplate: false,
      isPublic: false,
    };
    // Solo se evalúa con el estado de navegación de la entrada actual.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.key]);

  const [library, setLibrary] = useState<GrammarRecord[]>([]);
  const [loadingLibrary, setLoadingLibrary] = useState(true);
  const [usingFallback, setUsingFallback] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [selectedId, setSelectedId] = useState<string>(
    initialDraftRecord?.id ?? queryGrammarId ?? ''
  );
  const [inputValue, setInputValue] = useState<string>(() => {
    if (queryInput !== null) return queryInput;
    if (initialDraftRecord) {
      return (
        getSuggestedInputs(
          initialDraftRecord.definitionJson,
          initialDraftRecord.title
        )[0]?.value ?? ''
      );
    }
    return '';
  });
  const [engine, setEngine] = useState<SimulationEngine>(() => {
    if (queryEngine) return queryEngine;
    if (initialDraftRecord) {
      return defaultEngineForGrammar(initialDraftRecord.definitionJson);
    }
    return 'DFA';
  });

  const [stepIndex, setStepIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [speed, setSpeed] = useState<PlaybackSpeed>(1);
  const [showProductions, setShowProductions] = useState(false);

  const fetchLibrary = useCallback(async () => {
    setLoadingLibrary(true);
    setLoadError(null);
    try {
      const loaded = await listGrammars();
      setLibrary(loaded);
      setUsingFallback(false);
    } catch (err) {
      setLibrary(BUILTIN_FALLBACK_GRAMMARS);
      setUsingFallback(true);
      setLoadError(
        err instanceof Error
          ? err.message
          : 'No se pudo conectar con la API; se cargaron las plantillas locales L1 y L2.'
      );
    } finally {
      setLoadingLibrary(false);
    }
  }, []);

  useEffect(() => {
    void fetchLibrary();
  }, [fetchLibrary, user?.id]);

  // Lista combinada: si viene un borrador personalizado del Constructor que no está en biblioteca, incluirlo arriba.
  const availableGrammars = useMemo(() => {
    if (!initialDraftRecord) return library;
    const existsInLibrary = library.some((g) => g.id === initialDraftRecord.id);
    if (existsInLibrary && initialDraftRecord.id !== DRAFT_GRAMMAR_ID) {
      // Si viene desde el constructor con ediciones locales sobre un ID existente, respetamos el borrador si difiere.
      return library.map((g) =>
        g.id === initialDraftRecord.id
          ? {
              ...g,
              title: initialDraftRecord.title,
              description: initialDraftRecord.description,
              definitionJson: initialDraftRecord.definitionJson,
            }
          : g
      );
    }
    return [initialDraftRecord, ...library];
  }, [initialDraftRecord, library]);

  // Selección inicial cuando carga la biblioteca y no había gramática elegida.
  useEffect(() => {
    if (availableGrammars.length === 0) return;

    const currentMatch = availableGrammars.find((g) => g.id === selectedId);
    if (currentMatch) return;

    const target =
      (queryGrammarId
        ? availableGrammars.find((g) => g.id === queryGrammarId)
        : undefined) ?? availableGrammars[0];

    if (!target) return;

    setSelectedId(target.id);
    const nextEngine =
      queryEngine &&
      (queryEngine !== 'DFA' || target.type === 'REGULAR')
        ? queryEngine
        : defaultEngineForGrammar(target.definitionJson);
    setEngine(nextEngine);

    if (queryInput === null) {
      const firstSuggestion = getSuggestedInputs(
        target.definitionJson,
        target.title
      )[0];
      setInputValue(firstSuggestion?.value ?? '');
    }
    setStepIndex(0);
    setIsPlaying(false);
  }, [availableGrammars, selectedId, queryGrammarId, queryEngine, queryInput]);

  const activeGrammar = useMemo(
    () =>
      availableGrammars.find((g) => g.id === selectedId) ??
      availableGrammars[0] ??
      null,
    [availableGrammars, selectedId]
  );

  const activeValidation = useMemo(
    () =>
      activeGrammar
        ? validateAndClassifyGrammar(toPureGrammar(activeGrammar.definitionJson))
        : null,
    [activeGrammar]
  );

  const isRegularGrammar = activeValidation?.chomskyType === 'REGULAR';

  const effectiveEngine: SimulationEngine =
    engine === 'DFA' && activeGrammar && !isRegularGrammar ? 'PDA' : engine;

  const simulation = useMemo(() => {
    if (!activeGrammar) return null;
    return runClientSimulation(
      activeGrammar.definitionJson,
      inputValue,
      effectiveEngine
    );
  }, [activeGrammar, inputValue, effectiveEngine]);

  const diagnostic = useMemo(() => {
    if (!simulation || !activeGrammar) return null;
    return buildDiagnosticFromSimulation(
      simulation,
      activeGrammar.definitionJson
    );
  }, [simulation, activeGrammar]);

  const suggestedInputs = useMemo(() => {
    if (!activeGrammar) return [];
    return getSuggestedInputs(activeGrammar.definitionJson, activeGrammar.title);
  }, [activeGrammar]);

  const totalSteps = simulation?.ok ? simulation.result.steps.length : 0;
  const maxStep = Math.max(0, totalSteps - 1);
  const safeStepIndex = Math.min(stepIndex, maxStep);

  useEffect(() => {
    if (!isPlaying) return;
    if (maxStep === 0) {
      setIsPlaying(false);
      return;
    }

    const timer = window.setInterval(() => {
      setStepIndex((prev) => {
        if (prev >= maxStep) {
          setIsPlaying(false);
          return maxStep;
        }
        return prev + 1;
      });
    }, SPEED_DELAY_MS[speed]);

    return () => window.clearInterval(timer);
  }, [isPlaying, speed, maxStep]);

  function handleSelectGrammar(nextId: string) {
    const next = availableGrammars.find((g) => g.id === nextId);
    if (!next) return;
    setSelectedId(next.id);
    const nextDefaultEngine = defaultEngineForGrammar(next.definitionJson);
    setEngine(nextDefaultEngine);

    const firstSuggestion = getSuggestedInputs(
      next.definitionJson,
      next.title
    )[0];
    setInputValue(firstSuggestion?.value ?? '');
    setStepIndex(0);
    setIsPlaying(false);
  }

  function handleInputChange(nextInput: string) {
    setInputValue(nextInput);
    setStepIndex(0);
    setIsPlaying(false);
  }

  function handleEngineChange(nextEngine: SimulationEngine) {
    if (nextEngine === 'DFA' && !isRegularGrammar) return;
    setEngine(nextEngine);
    setStepIndex(0);
    setIsPlaying(false);
  }

  function handleStepChange(nextStep: number) {
    setIsPlaying(false);
    setStepIndex(Math.max(0, Math.min(maxStep, nextStep)));
  }

  function handleTogglePlay() {
    if (maxStep === 0) return;
    if (isPlaying) {
      setIsPlaying(false);
      return;
    }
    if (safeStepIndex >= maxStep) {
      setStepIndex(0);
    }
    setIsPlaying(true);
  }

  function handleReset() {
    setIsPlaying(false);
    setStepIndex(0);
  }

  const isAtFinalStep = simulation?.ok ? safeStepIndex === maxStep : false;

  return (
    <div className="space-y-6">
      {/* Encabezado */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <span className="text-xs font-semibold uppercase tracking-widest text-indigo-600">
            Módulo 3 · Motor Formal Determinista
          </span>
          <h1 className="mt-1 text-2xl font-bold text-slate-900 sm:text-3xl">
            Simulador y Visualizador Dual (AFD · PDA · CYK)
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Ejecuta cadenas paso a paso directamente en tu navegador con{' '}
            <code className="font-mono text-xs text-slate-700">
              @grammalab/formal-engine
            </code>{' '}
            y observa la traza completa en tiempo real.
          </p>
        </div>

        <Link
          to="/constructor"
          className="rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-2xs transition hover:bg-slate-50"
        >
          ← Ir al Constructor
        </Link>
      </div>

      {/* Aviso de respaldo si la API falló */}
      {loadError && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
          <span>
            {loadError}
            {usingFallback
              ? ' Puedes seguir simulando localmente con L1 y L2.'
              : ''}
          </span>
          <button
            type="button"
            onClick={() => void fetchLibrary()}
            className="rounded-md border border-amber-300 bg-white px-2.5 py-1 font-semibold text-amber-800 transition hover:bg-amber-100"
          >
            Reintentar conexión
          </button>
        </div>
      )}

      {/* Panel de control de entrada: Gramática + Cadena + Motor */}
      <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_auto]">
          {/* Selector de gramática */}
          <div>
            <label
              htmlFor="sim-grammar-select"
              className="block text-xs font-bold uppercase tracking-wide text-slate-500"
            >
              Gramática activa
            </label>
            <select
              id="sim-grammar-select"
              value={activeGrammar?.id ?? ''}
              onChange={(e) => handleSelectGrammar(e.target.value)}
              disabled={loadingLibrary && availableGrammars.length === 0}
              className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-medium text-slate-900 outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
            >
              {availableGrammars.length === 0 ? (
                <option value="">Cargando gramáticas...</option>
              ) : (
                availableGrammars.map((g) => (
                  <option key={g.id} value={g.id}>
                    [{g.type === 'REGULAR' ? 'Tipo 3 · AFD' : 'Tipo 2 · GLC'}]{' '}
                    {g.title}
                  </option>
                ))
              )}
            </select>
          </div>

          {/* Entrada de cadena w */}
          <div>
            <label
              htmlFor="sim-input-string"
              className="block text-xs font-bold uppercase tracking-wide text-slate-500"
            >
              Cadena de entrada (w)
            </label>
            <div className="mt-1.5 flex items-center gap-2">
              <input
                id="sim-input-string"
                type="text"
                value={inputValue}
                onChange={(e) => handleInputChange(e.target.value)}
                placeholder="Ej. aab, (()), o vacío para ε"
                className="w-full rounded-xl border border-slate-300 px-3 py-2.5 font-mono text-sm text-slate-900 outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
              />
              <button
                type="button"
                onClick={() => handleInputChange('')}
                className="shrink-0 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 font-mono text-xs font-bold text-slate-700 transition hover:bg-slate-100"
                title="Probar cadena vacía (ε)"
              >
                ε
              </button>
            </div>
          </div>

          {/* Selector de motor */}
          <div>
            <span className="block text-xs font-bold uppercase tracking-wide text-slate-500">
              Motor de reconocimiento
            </span>
            <div
              className="mt-1.5 inline-flex rounded-xl bg-slate-100 p-1"
              role="group"
              aria-label="Selector de motor de simulación"
            >
              {(
                [
                  { id: 'DFA', label: 'AFD', requiresRegular: true },
                  { id: 'PDA', label: 'PDA', requiresRegular: false },
                  { id: 'CYK', label: 'CYK', requiresRegular: false },
                ] as const
              ).map((item) => {
                const disabled = item.requiresRegular && !isRegularGrammar;
                const isSelected = effectiveEngine === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    disabled={disabled}
                    onClick={() => handleEngineChange(item.id)}
                    title={
                      disabled
                        ? 'AFD solo aplica a gramáticas regulares (Tipo 3); usa PDA o CYK.'
                        : `Simular con motor ${item.label}`
                    }
                    className={`rounded-lg px-3.5 py-2 text-xs font-bold transition ${
                      isSelected
                        ? 'bg-indigo-600 text-white shadow-xs'
                        : disabled
                          ? 'cursor-not-allowed text-slate-400 opacity-60'
                          : 'text-slate-700 hover:bg-white hover:text-indigo-700'
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Cadenas rápidas sugeridas + Resumen formal de la gramática */}
        {activeGrammar && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs font-semibold text-slate-500">
                Ejemplos rápidos:
              </span>
              {suggestedInputs.map((item) => {
                const isCurrent = inputValue === item.value;
                return (
                  <button
                    key={`${item.label}-${item.hint}`}
                    type="button"
                    onClick={() => handleInputChange(item.value)}
                    className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 font-mono text-xs font-semibold transition ${
                      isCurrent
                        ? 'border-indigo-500 bg-indigo-600 text-white'
                        : item.hint === 'valid'
                          ? 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                          : 'border-rose-200 bg-rose-50 text-rose-800 hover:bg-rose-100'
                    }`}
                  >
                    <span>{item.label}</span>
                    <span className="font-sans text-[10px] opacity-80">
                      {item.hint === 'valid' ? '✓' : '✕'}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span
                className={`rounded-full px-2.5 py-0.5 font-semibold ${
                  isRegularGrammar
                    ? 'bg-emerald-100 text-emerald-800'
                    : 'bg-indigo-100 text-indigo-800'
                }`}
              >
                {isRegularGrammar
                  ? 'Tipo 3 · Regular'
                  : 'Tipo 2 · Libre de Contexto'}
              </span>
              <span className="font-mono text-slate-500">
                Σ = {`{${activeGrammar.definitionJson.terminals.join(', ')}}`}
              </span>
              <button
                type="button"
                onClick={() => setShowProductions((prev) => !prev)}
                className="font-semibold text-indigo-600 hover:text-indigo-800"
              >
                {showProductions ? 'Ocultar reglas' : 'Ver producciones'}
              </button>
            </div>
          </div>
        )}

        {activeGrammar && showProductions && (
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs">
            <div className="flex flex-wrap gap-4 font-mono text-slate-700">
              <span>
                <strong>V</strong> ={' '}
                {`{${activeGrammar.definitionJson.nonTerminals.join(', ')}}`}
              </span>
              <span>
                <strong>Σ</strong> ={' '}
                {`{${activeGrammar.definitionJson.terminals.join(', ')}}`}
              </span>
              <span>
                <strong>S</strong> = {activeGrammar.definitionJson.startSymbol}
              </span>
            </div>
            <div className="mt-2 flex flex-wrap gap-2 font-mono text-slate-800">
              {activeGrammar.definitionJson.productions.map((prod, idx) => (
                <span
                  key={`${prod.left}-${idx}`}
                  className="rounded-md border border-slate-200 bg-white px-2 py-0.5"
                >
                  {formatProduction(prod)}
                </span>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Banner de veredicto determinista */}
      {simulation && !simulation.ok && (
        <div
          role="alert"
          className="rounded-2xl border border-rose-200 bg-rose-50 px-5 py-4 text-sm text-rose-800"
        >
          <strong>No se pudo simular:</strong> {simulation.error}
        </div>
      )}

      {simulation && simulation.ok && (
        <>
          <div
            role="status"
            className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl border px-5 py-3.5 ${
              simulation.result.accepted
                ? 'border-emerald-200 bg-emerald-50 text-emerald-950'
                : 'border-rose-200 bg-rose-50 text-rose-950'
            }`}
          >
            <div className="flex flex-wrap items-center gap-3">
              <span
                className={`rounded-full px-3 py-1 text-xs font-extrabold uppercase tracking-wide text-white ${
                  simulation.result.accepted ? 'bg-emerald-600' : 'bg-rose-600'
                }`}
              >
                {simulation.result.accepted ? '✓ Aceptada' : '✕ Rechazada'}
              </span>
              <div className="text-sm">
                <span className="font-semibold">
                  {HALT_REASON_LABELS[simulation.result.halt]}
                </span>
                <span className="mx-2 opacity-40">·</span>
                <span className="font-mono text-xs">
                  w = {inputValue === '' ? 'ε' : `"${inputValue}"`}
                </span>
                {simulation.result.failure && (
                  <p className="mt-0.5 text-xs opacity-90">
                    {simulation.result.failure.message}
                  </p>
                )}
              </div>
            </div>

            <span className="rounded-lg bg-white/80 px-2.5 py-1 text-xs font-semibold text-slate-700">
              {isAtFinalStep
                ? 'Paso final alcanzado'
                : `Viendo paso ${safeStepIndex} de ${maxStep}`}
            </span>
          </div>

          {/* Barra de controles de reproducción */}
          <PlaybackControls
            stepIndex={safeStepIndex}
            totalSteps={totalSteps}
            isPlaying={isPlaying}
            speed={speed}
            onStepChange={handleStepChange}
            onTogglePlay={handleTogglePlay}
            onReset={handleReset}
            onSpeedChange={setSpeed}
          />

          {/* Visualizador activo según motor */}
          {simulation.engine === 'DFA' && (
            <DfaFlowView
              dfa={simulation.dfa}
              graph={simulation.graph}
              result={simulation.result}
              stepIndex={safeStepIndex}
            />
          )}

          {simulation.engine === 'PDA' && (
            <PdaVisualizer
              pda={simulation.pda}
              usesCanonicalPda={simulation.usesCanonicalPda}
              result={simulation.result}
              stepIndex={safeStepIndex}
            />
          )}

          {simulation.engine === 'CYK' && activeGrammar && (
            <CykVisualizer
              result={simulation.result}
              startSymbol={activeGrammar.definitionJson.startSymbol}
              stepIndex={safeStepIndex}
            />
          )}

          {/* Panel de diagnóstico formal, pila residual, contraejemplo y corrección en 1 clic */}
          {diagnostic && activeGrammar && (
            <DiagnosticPanel
              diagnostic={diagnostic}
              grammar={activeGrammar.definitionJson}
              grammarId={activeGrammar.id}
              grammarTitle={activeGrammar.title}
              grammarDescription={activeGrammar.description}
              onTryCorrection={handleInputChange}
              onTryInput={handleInputChange}
            />
          )}

          {/* Tabla de configuraciones instantáneas sincronizada */}
          <TraceTable
            engine={simulation.engine}
            input={simulation.result.input}
            steps={simulation.result.steps}
            activeStepIndex={safeStepIndex}
            accepted={simulation.result.accepted}
            onSelectStep={handleStepChange}
          />
        </>
      )}
    </div>
  );
}
