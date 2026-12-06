import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
} from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import type { SimulationEngine } from '@grammalab/formal-engine';
import {
  DieCutSideNotches,
  PaperPlateTab,
} from '../../components/ui/PaperControls';
import {
  PauseStepIcon,
  PlayStepIcon,
  ResetCrankIcon,
} from '../../components/ui/PaperIcons';
import DiagnosticSheet from '../diagnostics/DiagnosticSheet';
import {
  OFFICIAL_GRAMMAR_RECORDS,
  fetchGrammars,
  type GrammarRecord,
  type StoredGrammarDefinition,
} from '../grammars/grammarService';
import CykStageView from './CykStageView';
import DfaGraphCanvas from './DfaGraphCanvas';
import PdaStageView from './PdaStageView';
import {
  formatFormalNotation,
  formatStateLabel,
  getSampleStringsForGrammar,
  resolveSupportedEngines,
  runLocalSimulation,
  stripBottomSentinel,
  translateStackAction,
  type SimulatorLocationState,
} from './simulatorEngine';

type InspectorTab = 'diagnostic' | 'trace';

const SPEED_OPTIONS = [
  { label: '0.7×', ms: 1200 },
  { label: '1×', ms: 850 },
  { label: '1.8×', ms: 460 },
];

const ENGINE_LABELS: Record<SimulationEngine, string> = {
  DFA: 'AFD',
  PDA: 'PDA',
  CYK: 'CYK',
};

function parseEngineParam(raw: string | null): SimulationEngine | null {
  if (raw === 'DFA' || raw === 'PDA' || raw === 'CYK') return raw;
  return null;
}

export default function SimulatorPage() {
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const locState = (location.state ?? null) as SimulatorLocationState | null;

  const [grammars, setGrammars] = useState<GrammarRecord[]>(OFFICIAL_GRAMMAR_RECORDS);
  const [customDefinition, setCustomDefinition] = useState<{
    title: string;
    description: string;
    definition: StoredGrammarDefinition;
  } | null>(() =>
    locState?.grammar && !locState.grammarId
      ? {
          title: locState.title || 'Gramática del constructor',
          description: locState.description ?? '',
          definition: locState.grammar,
        }
      : null,
  );

  const initialGrammarId =
    locState?.grammarId || searchParams.get('grammarId') || OFFICIAL_GRAMMAR_RECORDS[0].id;

  const [selectedGrammarId, setSelectedGrammarId] = useState<string>(initialGrammarId);
  const [requestedEngine, setRequestedEngine] = useState<SimulationEngine>(
    locState?.engine || parseEngineParam(searchParams.get('engine')) || 'DFA',
  );
  const [inputText, setInputText] = useState<string>(() => {
    if (typeof locState?.input === 'string') return locState.input;
    const fromQuery = searchParams.get('input');
    if (fromQuery !== null) return fromQuery;
    if (locState?.grammar && !locState.grammarId) {
      const generated = getSampleStringsForGrammar(null, locState.grammar);
      return generated[0] ?? '';
    }
    return initialGrammarId === 'a0000000-0000-4000-8000-000000000002' ? '(())' : 'aab';
  });

  const [stepIndex, setStepIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [speedMs, setSpeedMs] = useState(850);
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>('diagnostic');

  const railRef = useRef<HTMLDivElement | null>(null);
  const isDraggingRef = useRef(false);

  // Hydrate full grammar catalog from API (templates + public + user's own)
  useEffect(() => {
    let cancelled = false;
    fetchGrammars()
      .then((list) => {
        if (!cancelled && list.length > 0) setGrammars(list);
      })
      .catch(() => {
        // Keep canonical official templates available offline
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const selectedRecord = useMemo(
    () =>
      customDefinition
        ? null
        : grammars.find((g) => g.id === selectedGrammarId) ?? OFFICIAL_GRAMMAR_RECORDS[0],
    [customDefinition, grammars, selectedGrammarId],
  );

  const activeDefinition: StoredGrammarDefinition = useMemo(
    () =>
      customDefinition?.definition ??
      selectedRecord?.definitionJson ??
      OFFICIAL_GRAMMAR_RECORDS[0].definitionJson,
    [customDefinition, selectedRecord],
  );

  const activeTitle =
    customDefinition?.title ?? selectedRecord?.title ?? OFFICIAL_GRAMMAR_RECORDS[0].title;

  const simResult = useMemo(() => {
    try {
      return {
        bundle: runLocalSimulation(activeDefinition, inputText, requestedEngine),
        error: null as string | null,
      };
    } catch (err) {
      return {
        bundle: null,
        error:
          err instanceof Error
            ? err.message
            : 'No fue posible ejecutar la simulación con esta gramática.',
      };
    }
  }, [activeDefinition, inputText, requestedEngine]);

  const bundle = simResult.bundle;
  const supportedEngines = useMemo(
    () => (bundle ? resolveSupportedEngines(bundle.validation) : []),
    [bundle],
  );
  const maxStep = Math.max(0, (bundle?.simulation.steps.length ?? 1) - 1);

  // Start at final step on input/grammar change so verdict and active state show immediately
  useEffect(() => {
    setStepIndex(maxStep);
    setIsPlaying(false);
  }, [selectedGrammarId, customDefinition, inputText, bundle?.engine, maxStep]);

  useEffect(() => {
    if (!isPlaying) return;
    const timer = window.setInterval(() => {
      setStepIndex((prev) => {
        if (prev >= maxStep) {
          setIsPlaying(false);
          return prev;
        }
        return prev + 1;
      });
    }, speedMs);
    return () => window.clearInterval(timer);
  }, [isPlaying, maxStep, speedMs]);

  const sampleInputs = useMemo(
    () => getSampleStringsForGrammar(selectedRecord, activeDefinition),
    [selectedRecord, activeDefinition],
  );

  function handleGrammarSelectChange(nextId: string) {
    setCustomDefinition(null);
    setSelectedGrammarId(nextId);
    const nextRecord = grammars.find((g) => g.id === nextId) ?? null;
    if (nextRecord) {
      const nextEngine: SimulationEngine = nextRecord.type === 'REGULAR' ? 'DFA' : 'PDA';
      setRequestedEngine(nextEngine);
      const samples = getSampleStringsForGrammar(nextRecord, nextRecord.definitionJson);
      setInputText(samples[0] ?? '');
    }
  }

  function updateStepFromClientX(clientX: number) {
    const rail = railRef.current;
    if (!rail || maxStep <= 0) return;
    const rect = rail.getBoundingClientRect();
    if (rect.width <= 0) return;
    const ratio = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
    setStepIndex(Math.round(ratio * maxStep));
  }

  function handlePointerDown(event: PointerEvent<HTMLDivElement>) {
    setIsPlaying(false);
    isDraggingRef.current = true;
    event.currentTarget.setPointerCapture(event.pointerId);
    updateStepFromClientX(event.clientX);
  }

  function handlePointerMove(event: PointerEvent<HTMLDivElement>) {
    if (!isDraggingRef.current) return;
    updateStepFromClientX(event.clientX);
  }

  function handlePointerUp(event: PointerEvent<HTMLDivElement>) {
    if (!isDraggingRef.current) return;
    isDraggingRef.current = false;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  }

  function handleSliderKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === 'ArrowRight' || event.key === 'ArrowUp') {
      event.preventDefault();
      setIsPlaying(false);
      setStepIndex((s) => Math.min(maxStep, s + 1));
    } else if (event.key === 'ArrowLeft' || event.key === 'ArrowDown') {
      event.preventDefault();
      setIsPlaying(false);
      setStepIndex((s) => Math.max(0, s - 1));
    } else if (event.key === 'Home') {
      event.preventDefault();
      setIsPlaying(false);
      setStepIndex(0);
    } else if (event.key === 'End') {
      event.preventDefault();
      setIsPlaying(false);
      setStepIndex(maxStep);
    }
  }

  const crankProgress = maxStep > 0 ? stepIndex / maxStep : 0;
  const crankAngle = 15 + crankProgress * 150;
  const showCrankTransport = Boolean(bundle && bundle.engine !== 'CYK');

  return (
    <main className="px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
      {/* Compact Operate Header & Controls */}
      <div className="flex flex-col justify-between gap-4 border-b border-[var(--kraft-seam)]/55 pb-5 lg:flex-row lg:items-end">
        <div>
          <h1 className="type-display ink-pressed text-4xl text-[var(--ink-charcoal)] sm:text-5xl">
            Simulador paso a paso
          </h1>
          <p className="mt-2 max-w-[66ch] text-pretty text-sm leading-relaxed text-[var(--ink-charcoal)] sm:text-base">
            Ejecuta cualquier gramática sobre su autómata correspondiente (AFD, PDA o árbol CYK),
            inspecciona cada transición y revisa el diagnóstico exacto ante cualquier rechazo.
          </p>
        </div>

        {/* Engine Mode Switch */}
        <div className="flex flex-col items-start gap-1.5 lg:items-end">
          <div
            className="inline-flex shrink-0 border border-[var(--kraft-seam)]/60 bg-[var(--pulp-shaded)] p-1 shadow-[var(--shadow-tab)]"
            role="group"
            aria-label="Reconocedor activo"
          >
            {(['DFA', 'PDA', 'CYK'] as const).map((eng) => {
              const allowed = supportedEngines.includes(eng);
              const active = bundle?.engine === eng;
              return (
                <button
                  key={eng}
                  type="button"
                  disabled={!allowed}
                  title={
                    allowed
                      ? `Simular con ${ENGINE_LABELS[eng]}`
                      : 'Disponible solo para gramáticas regulares (Tipo 3)'
                  }
                  onClick={() => setRequestedEngine(eng)}
                  aria-pressed={active}
                  className={`cursor-pointer px-3.5 py-1.5 text-xs font-bold transition disabled:cursor-not-allowed disabled:opacity-45 ${
                    active
                      ? 'surface-crimson text-[var(--pulp-bright)]'
                      : 'text-[var(--ink-charcoal)] hover:bg-[var(--pulp-bright)]'
                  }`}
                >
                  {ENGINE_LABELS[eng]}
                </button>
              );
            })}
          </div>
          {bundle && !supportedEngines.includes('DFA') && (
            <span className="text-xs font-semibold text-[var(--ink-muted)]">
              AFD disponible solo para gramáticas regulares (Tipo 3)
            </span>
          )}
        </div>
      </div>

      {/* Grammar Selector + Slotted String Input Bar */}
      <div className="mt-5 grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] lg:items-start">
        <div>
          <label
            htmlFor="sim-grammar-select"
            className="block text-xs font-bold text-[var(--ink-charcoal)]"
          >
            Gramática activa
          </label>
          <div className="mt-1.5 flex items-center gap-2">
            <select
              id="sim-grammar-select"
              name="grammarId"
              value={customDefinition ? '__custom__' : selectedGrammarId}
              onChange={(e) => {
                if (e.target.value !== '__custom__') {
                  handleGrammarSelectChange(e.target.value);
                }
              }}
              className="w-full rounded-[1px] border border-[var(--kraft-seam)]/60 bg-[var(--pulp-bright)] px-3.5 py-2.5 text-sm font-semibold text-[var(--ink-charcoal)] shadow-[var(--shadow-tab)]"
            >
              {customDefinition && (
                <option value="__custom__">{customDefinition.title} (borrador)</option>
              )}
              {grammars.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.title} ({g.type === 'REGULAR' ? 'Tipo 3' : 'Tipo 2'})
                </option>
              ))}
            </select>
            <Link
              to={
                customDefinition
                  ? '/constructor'
                  : `/constructor?grammarId=${encodeURIComponent(selectedRecord?.id ?? selectedGrammarId)}`
              }
              state={
                customDefinition
                  ? {
                      draft: {
                        title: customDefinition.title,
                        description: customDefinition.description,
                        grammar: customDefinition.definition,
                      },
                    }
                  : { grammarId: selectedRecord?.id ?? selectedGrammarId }
              }
              className="surface-pulp-tab shrink-0 rounded-[1px] px-3 py-2.5 text-xs font-bold text-[var(--ink-charcoal)] hover:bg-[var(--pulp-bright)]"
            >
              Editar
            </Link>
          </div>
        </div>

        <div>
          <label
            htmlFor="sim-string-input"
            className="block text-xs font-bold text-[var(--ink-charcoal)]"
          >
            Cadena de prueba (deja vacío para evaluar ε)
          </label>
          <div className="surface-pulp-tab relative mt-1.5 flex items-center rounded-[1px] px-4 py-2 focus-within:ring-2 focus-within:ring-[var(--crimson-fold)]">
            <DieCutSideNotches />
            <span className="mr-2 shrink-0 text-xs font-bold text-[var(--ink-muted)]">
              Cadena:
            </span>
            <input
              id="sim-string-input"
              name="inputString"
              type="text"
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              placeholder="Escribe una cadena o deja vacío para ε"
              spellCheck={false}
              autoComplete="off"
              className="type-mono w-full bg-transparent text-sm font-bold text-[var(--ink-charcoal)] outline-none placeholder:font-normal placeholder:text-[var(--ink-subtle)]"
            />
          </div>

          <div
            className="mt-2 flex flex-wrap items-center gap-1.5"
            role="group"
            aria-label="Cadenas de ejemplo para esta gramática"
          >
            {sampleInputs.map((sample) => {
              const label = sample === '' ? 'ε' : sample;
              const isSelected = inputText === sample;
              return (
                <button
                  key={label}
                  type="button"
                  onClick={() => setInputText(sample)}
                  className={`type-mono cursor-pointer rounded-[1px] border px-2.5 py-1 text-xs font-bold transition ${
                    isSelected
                      ? 'border-[var(--crimson-deep)] bg-[var(--crimson-fold)] text-[var(--pulp-bright)]'
                      : 'border-[var(--kraft-seam)]/55 bg-[var(--pulp-base)] text-[var(--ink-charcoal)] hover:bg-[var(--pulp-bright)]'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Main Two-Column Simulator Workbench (DESIGN.md: 1.45fr / 0.85fr) */}
      {simResult.error || !bundle ? (
        <div
          role="alert"
          className="surface-pulp mt-6 rounded-[1px] border-[var(--crimson-fold)]/60 p-6 text-sm font-semibold text-[var(--crimson-deep)]"
        >
          {simResult.error || 'No se pudo inicializar el simulador.'}
        </div>
      ) : (
        <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1.45fr)_minmax(320px,0.85fr)] lg:items-start">
          {/* Left Primary Visualizer Canvas */}
          <section aria-label="Visualizador del autómata" className="relative pt-3">
            <div className="relative z-10 flex justify-center px-4">
              <PaperPlateTab className="-mb-3.5">
                {activeTitle} · {ENGINE_LABELS[bundle.engine]}
              </PaperPlateTab>
            </div>

            <div className="surface-kraft-panel relative rounded-[1px] pt-3">
              {bundle.engine === 'DFA' && bundle.graph && (
                <DfaGraphCanvas
                  graph={bundle.graph}
                  simulation={bundle.simulation}
                  stepIndex={stepIndex}
                />
              )}

              {bundle.engine === 'PDA' && bundle.pda && (
                <PdaStageView
                  pda={bundle.pda}
                  simulation={bundle.simulation}
                  stepIndex={stepIndex}
                />
              )}

              {bundle.engine === 'CYK' && bundle.cyk && (
                <CykStageView
                  cyk={bundle.cyk}
                  cnf={bundle.cnf}
                  startSymbol={activeDefinition.startSymbol}
                />
              )}

              {/* Overhanging 3D Cardstock Crank Plinth (DFA & PDA step transport) */}
              {showCrankTransport && (
                <div className="relative -mx-1.5 border-2 border-[#7b6446] bg-[#bca583] bg-[url('/textures/kraft-board.png')] px-5 py-4 shadow-[var(--shadow-plinth)] sm:px-6">
                  <div className="flex flex-col gap-3.5 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex flex-1 items-center px-2">
                      <div
                        ref={railRef}
                        role="slider"
                        tabIndex={0}
                        aria-label="Manivela de pasos del simulador"
                        aria-valuemin={0}
                        aria-valuemax={maxStep}
                        aria-valuenow={stepIndex}
                        aria-valuetext={`Paso ${stepIndex} de ${maxStep}`}
                        onPointerDown={handlePointerDown}
                        onPointerMove={handlePointerMove}
                        onPointerUp={handlePointerUp}
                        onPointerCancel={handlePointerUp}
                        onLostPointerCapture={handlePointerUp}
                        onKeyDown={handleSliderKeyDown}
                        className="relative flex h-12 flex-1 cursor-grab select-none items-center touch-none active:cursor-grabbing"
                      >
                        <div className="h-2.5 w-full rounded-full bg-[#2b2218] shadow-[inset_0_2px_6px_rgba(0,0,0,0.82),0_1px_0_rgba(255,248,232,0.55)]" />
                        <div
                          className="pointer-events-none absolute top-1/2 -translate-x-1/2 -translate-y-1/2 transition-[left] duration-150"
                          style={{ left: `${crankProgress * 100}%` }}
                        >
                          <div className="relative flex h-9 w-9 items-center justify-center rounded-full border border-[var(--crimson-deep)] bg-[var(--crimson-fold)] shadow-[4px_6px_12px_rgba(28,19,9,0.48),inset_0_1px_1px_rgba(255,210,205,0.42)]">
                            <span className="h-3 w-3 rounded-full border border-[#6e583c] bg-[#dfd3be]" />
                            <div
                              className="absolute left-1/2 top-1/2 h-2 w-5 origin-[0%_50%] -translate-y-1/2 transition-transform duration-200 ease-out"
                              style={{ transform: `translateY(-50%) rotate(${crankAngle}deg)` }}
                            >
                              <span className="block h-full w-full rounded-r-full border border-[#725b3f] bg-[#dfd0b6]" />
                              <span className="absolute -right-1.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 rounded-full border border-[var(--crimson-deep)] bg-[var(--crimson-bright)]" />
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="surface-pulp-tab relative flex flex-wrap items-center gap-1.5 rounded-[1px] px-3 py-1.5">
                      <DieCutSideNotches />
                      <button
                        type="button"
                        onClick={() => {
                          if (stepIndex >= maxStep) setStepIndex(0);
                          setIsPlaying((p) => !p);
                        }}
                        aria-label={isPlaying ? 'Pausar simulación' : 'Reproducir simulación'}
                        className="cursor-pointer rounded-[1px] p-1.5 text-[var(--ink-charcoal)] hover:bg-[var(--pulp-shaded)]"
                      >
                        {isPlaying ? (
                          <PauseStepIcon className="h-3.5 w-3.5 text-[var(--crimson-fold)]" />
                        ) : (
                          <PlayStepIcon className="h-3.5 w-3.5" />
                        )}
                      </button>

                      <button
                        type="button"
                        disabled={stepIndex <= 0}
                        onClick={() => {
                          setIsPlaying(false);
                          setStepIndex((s) => Math.max(0, s - 1));
                        }}
                        className="cursor-pointer rounded-[1px] px-2 py-1 text-xs font-bold text-[var(--ink-charcoal)] hover:bg-[var(--pulp-shaded)] disabled:opacity-45"
                      >
                        Anterior
                      </button>

                      <span className="type-mono px-1 text-xs font-bold text-[var(--ink-charcoal)]">
                        Paso {stepIndex} / {maxStep}
                      </span>

                      <button
                        type="button"
                        onClick={() => {
                          setIsPlaying(false);
                          setStepIndex((s) => (s >= maxStep ? 0 : s + 1));
                        }}
                        className="cursor-pointer rounded-[1px] px-2 py-1 text-xs font-bold text-[var(--crimson-deep)] hover:bg-[var(--pulp-shaded)]"
                      >
                        {stepIndex >= maxStep ? 'Reiniciar' : 'Siguiente'}
                      </button>

                      <div className="ml-1 flex items-center gap-0.5 border-l border-[var(--kraft-rule)] pl-2">
                        {SPEED_OPTIONS.map((opt) => (
                          <button
                            key={opt.label}
                            type="button"
                            onClick={() => setSpeedMs(opt.ms)}
                            aria-label={`Velocidad ${opt.label}`}
                            className={`type-mono min-h-[28px] min-w-[32px] cursor-pointer rounded-[1px] px-1.5 py-0.5 text-xs font-bold ${
                              speedMs === opt.ms
                                ? 'bg-[var(--ink-charcoal)] text-[var(--pulp-bright)]'
                                : 'text-[var(--ink-muted)] hover:bg-[var(--pulp-shaded)]'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          setIsPlaying(false);
                          setStepIndex(0);
                        }}
                        aria-label="Reiniciar al paso 0"
                        className="cursor-pointer rounded-[1px] p-1 text-[var(--ink-muted)] hover:bg-[var(--pulp-shaded)] hover:text-[var(--ink-charcoal)]"
                      >
                        <ResetCrankIcon className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </section>

          {/* Right Single Tabbed Pulp Sheet: Diagnostic | Instantaneous Trace Table */}
          <aside
            aria-label="Panel de diagnóstico y traza"
            className="surface-pulp relative mt-3 rounded-[1px] p-5 sm:p-6"
          >
            <span aria-hidden="true" className="slot-notch-top" />

            <div
              className="grid grid-cols-2 border border-[var(--kraft-rule)] bg-[var(--pulp-shaded)] p-0.5 text-xs"
              role="tablist"
              aria-label="Pestañas del inspector formal"
            >
              <button
                type="button"
                role="tab"
                aria-selected={inspectorTab === 'diagnostic'}
                onClick={() => setInspectorTab('diagnostic')}
                className={`cursor-pointer py-1.5 font-bold transition ${
                  inspectorTab === 'diagnostic'
                    ? 'bg-[var(--pulp-bright)] text-[var(--ink-charcoal)] shadow-[0_1px_2px_rgba(30,21,10,0.18)]'
                    : 'text-[var(--ink-muted)] hover:text-[var(--ink-charcoal)]'
                }`}
              >
                Diagnóstico formal
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={inspectorTab === 'trace'}
                onClick={() => setInspectorTab('trace')}
                className={`cursor-pointer py-1.5 font-bold transition ${
                  inspectorTab === 'trace'
                    ? 'bg-[var(--pulp-bright)] text-[var(--ink-charcoal)] shadow-[0_1px_2px_rgba(30,21,10,0.18)]'
                    : 'text-[var(--ink-muted)] hover:text-[var(--ink-charcoal)]'
                }`}
              >
                Tabla de trazas ({bundle.simulation.steps.length})
              </button>
            </div>

            <div className="mt-4" role="tabpanel" aria-live="polite">
              {inspectorTab === 'diagnostic' ? (
                <DiagnosticSheet
                  diagnostic={bundle.diagnostic}
                  onApplyInput={(nextInput) => setInputText(nextInput)}
                />
              ) : (
                <div className="max-h-[470px] overflow-auto">
                  <table className="w-full border-collapse text-left text-xs">
                    <thead>
                      <tr className="border-b border-[var(--kraft-seam)]/55 text-[var(--ink-muted)]">
                        <th className="py-2 pr-2 font-bold">Paso</th>
                        <th className="py-2 pr-2 font-bold">Estado</th>
                        <th className="py-2 pr-2 font-bold">Símbolo</th>
                        {bundle.engine === 'PDA' && (
                          <th className="py-2 pr-2 font-bold">Pila</th>
                        )}
                        <th className="py-2 font-bold">Detalle</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--kraft-rule)]">
                      {bundle.simulation.steps.map((step, idx) => {
                        const isActive = idx === stepIndex;
                        const stackClean = stripBottomSentinel(step.stack);
                        return (
                          <tr
                            key={step.step}
                            tabIndex={0}
                            aria-current={isActive ? 'step' : undefined}
                            onClick={() => {
                              setIsPlaying(false);
                              setStepIndex(idx);
                            }}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                setIsPlaying(false);
                                setStepIndex(idx);
                              }
                            }}
                            className={`cursor-pointer transition-colors focus-visible:outline-2 focus-visible:outline-[var(--crimson-fold)] ${
                              isActive
                                ? 'bg-[var(--crimson-tint)]/75 font-bold text-[var(--ink-charcoal)]'
                                : 'hover:bg-[var(--pulp-shaded)]/70'
                            }`}
                          >
                            <td className="type-mono py-2 pr-2 font-bold">{step.step}</td>
                            <td className="type-mono py-2 pr-2">
                              {formatStateLabel(step.state)}
                            </td>
                            <td className="type-mono py-2 pr-2">{step.symbol ?? '—'}</td>
                            {bundle.engine === 'PDA' && (
                              <td className="type-mono py-2 pr-2">
                                {stackClean.length > 0 ? stackClean.join(' ') : '⊥'}
                              </td>
                            )}
                            <td className="py-2 text-[var(--ink-muted)]">
                              {bundle.engine === 'PDA'
                                ? translateStackAction(step.stackOperation)
                                : formatFormalNotation(step.transition ?? step.description)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </aside>
        </div>
      )}
    </main>
  );
}
