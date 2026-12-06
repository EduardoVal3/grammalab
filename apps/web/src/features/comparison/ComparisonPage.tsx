import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
} from 'react';
import { Link } from 'react-router-dom';
import {
  L1_DFA,
  L1_TEMPLATE_ID,
  L2_TEMPLATE_ID,
  diagnoseCanonicalL1Sample,
  diagnoseCanonicalL2Sample,
  simulateCanonicalL1,
  simulateCanonicalL2,
} from '../home/canonicalModels';
import {
  DieCutSideNotches,
  PaperPlateTab,
} from '../../components/ui/PaperControls';
import {
  AlertPinIcon,
  ArrowRightIcon,
  CheckSealIcon,
  PauseStepIcon,
  PlayStepIcon,
  ResetCrankIcon,
} from '../../components/ui/PaperIcons';

interface ComparisonPreset {
  id: string;
  label: string;
  l1: string;
  l2: string;
  note: string;
}

const COMPARISON_PRESETS: ComparisonPreset[] = [
  {
    id: 'valid-canonical',
    label: 'Válidas · aab / (())',
    l1: 'aab',
    l2: '(())',
    note: 'Ambas cadenas pertenecen a su lenguaje: L₁ termina en q₂ y L₂ vacía la pila.',
  },
  {
    id: 'reject-contrast',
    label: 'Rechazo · aba / (()',
    l1: 'aba',
    l2: '(()',
    note: 'L₁ se detiene en q₁ (no aceptador); L₂ termina con un «(» pendiente en la pila.',
  },
  {
    id: 'underflow',
    label: 'Cierre extra · ab / ())',
    l1: 'ab',
    l2: '())',
    note: 'L₁ acepta; en L₂ el segundo «)» intenta desapilar cuando la pila ya está vacía.',
  },
  {
    id: 'deep-nesting',
    label: 'Anidamiento · baab / ((()))',
    l1: 'baab',
    l2: '((()))',
    note: 'L₁ mantiene siempre 3 estados fijos; L₂ apila tantos niveles como sea necesario.',
  },
  {
    id: 'empty',
    label: 'Cadena vacía · ε / ε',
    l1: '',
    l2: '',
    note: 'ε no termina en ab (rechazada en L₁), pero sí pertenece a L₂ con n = 0.',
  },
];

const SPEED_OPTIONS = [
  { label: '0.7×', ms: 1200 },
  { label: '1×', ms: 850 },
  { label: '1.8×', ms: 460 },
];

function formatStateSubscript(state: string): { base: string; sub: string } {
  const match = state.match(/^([a-zA-Z]+)(\d+)$/);
  if (!match) return { base: state, sub: '' };
  return { base: match[1], sub: match[2] };
}

function formatFormalText(text: string): string {
  return text
    .replace(/\bq0\b/g, 'q₀')
    .replace(/\bq1\b/g, 'q₁')
    .replace(/\bq2\b/g, 'q₂')
    .replace(/\[Z\]/g, '⊥');
}

function formatStackList(stack?: string[]): string {
  const symbols = (stack ?? []).filter((s) => s !== 'Z');
  if (symbols.length === 0) return '⊥';
  return symbols.join(' ');
}

function translateAction(op?: string): string {
  if (op === 'push') return 'apilar';
  if (op === 'pop') return 'desapilar';
  if (op === 'replace') return 'sustituir';
  return 'inicio';
}

export default function ComparisonPage() {
  const [l1Input, setL1Input] = useState('aab');
  const [l2Input, setL2Input] = useState('(())');
  const [syncMode, setSyncMode] = useState(true);
  const [syncStep, setSyncStep] = useState(2);
  const [l1Step, setL1Step] = useState(2);
  const [l2Step, setL2Step] = useState(2);
  const [isPlaying, setIsPlaying] = useState(false);
  const [speedMs, setSpeedMs] = useState(850);

  const railRef = useRef<HTMLDivElement | null>(null);
  const isDraggingRef = useRef(false);

  const l1Sim = useMemo(() => simulateCanonicalL1(l1Input), [l1Input]);
  const l2Sim = useMemo(() => simulateCanonicalL2(l2Input), [l2Input]);
  const l1Diag = useMemo(() => diagnoseCanonicalL1Sample(l1Input), [l1Input]);
  const l2Diag = useMemo(() => diagnoseCanonicalL2Sample(l2Input), [l2Input]);

  const l1Max = Math.max(0, l1Sim.steps.length - 1);
  const l2Max = Math.max(0, l2Sim.steps.length - 1);
  const syncMax = Math.max(1, l1Max, l2Max);

  const activeL1Index = syncMode ? Math.min(syncStep, l1Max) : Math.min(l1Step, l1Max);
  const activeL2Index = syncMode ? Math.min(syncStep, l2Max) : Math.min(l2Step, l2Max);

  const l1Current = l1Sim.steps[activeL1Index];
  const l2Current = l2Sim.steps[activeL2Index];

  const l1Finished = activeL1Index === l1Max;
  const l2Finished = activeL2Index === l2Max;

  const visibleStack = useMemo(() => {
    const raw = l2Current?.stack ?? [];
    return raw.filter((s) => s !== 'Z').reverse();
  }, [l2Current]);

  const maxStackDepth = useMemo(() => {
    let peak = 0;
    for (const s of l2Sim.steps) {
      const depth = (s.stack ?? []).filter((sym) => sym !== 'Z').length;
      if (depth > peak) peak = depth;
    }
    return peak;
  }, [l2Sim.steps]);

  const dfaStates = L1_DFA.states.slice(0, 3);
  const acceptingSet = useMemo(() => new Set(L1_DFA.accepting), []);

  useEffect(() => {
    const initial = Math.min(2, syncMax);
    setSyncStep(initial);
    setL1Step(Math.min(initial, l1Max));
    setL2Step(Math.min(initial, l2Max));
    setIsPlaying(false);
  }, [l1Input, l2Input, syncMax, l1Max, l2Max]);

  useEffect(() => {
    if (!isPlaying) return;
    const timer = window.setInterval(() => {
      setSyncStep((prev) => {
        if (prev >= syncMax) {
          setIsPlaying(false);
          return prev;
        }
        return prev + 1;
      });
    }, speedMs);
    return () => window.clearInterval(timer);
  }, [isPlaying, syncMax, speedMs]);

  const crankProgress = syncMax > 0 ? Math.min(1, syncStep / syncMax) : 0;
  const crankAngle = 15 + crankProgress * 150;

  function applyPreset(preset: ComparisonPreset) {
    setIsPlaying(false);
    setL1Input(preset.l1);
    setL2Input(preset.l2);
  }

  function updateStepFromClientX(clientX: number) {
    const rail = railRef.current;
    if (!rail) return;
    const rect = rail.getBoundingClientRect();
    if (rect.width <= 0) return;
    const ratio = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
    const next = Math.round(ratio * syncMax);
    setSyncStep(next);
    setL1Step(Math.min(next, l1Max));
    setL2Step(Math.min(next, l2Max));
  }

  function handlePointerDown(event: PointerEvent<HTMLDivElement>) {
    setIsPlaying(false);
    if (!syncMode) setSyncMode(true);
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
      setSyncStep((s) => Math.min(syncMax, s + 1));
    } else if (event.key === 'ArrowLeft' || event.key === 'ArrowDown') {
      event.preventDefault();
      setIsPlaying(false);
      setSyncStep((s) => Math.max(0, s - 1));
    } else if (event.key === 'Home') {
      event.preventDefault();
      setIsPlaying(false);
      setSyncStep(0);
    } else if (event.key === 'End') {
      event.preventDefault();
      setIsPlaying(false);
      setSyncStep(syncMax);
    }
  }

  const activePreset = COMPARISON_PRESETS.find(
    (p) => p.l1 === l1Input && p.l2 === l2Input,
  );

  const combinedRows = useMemo(() => {
    const count = Math.max(l1Sim.steps.length, l2Sim.steps.length);
    return Array.from({ length: count }, (_, idx) => ({
      step: idx,
      s1: l1Sim.steps[idx] ?? null,
      s2: l2Sim.steps[idx] ?? null,
    }));
  }, [l1Sim.steps, l2Sim.steps]);

  return (
    <main className="px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
      {/* Compact Operate Header + Mode Switch */}
      <div className="flex flex-col justify-between gap-4 border-b border-[var(--kraft-seam)]/55 pb-5 lg:flex-row lg:items-end">
        <div>
          <h1 className="type-display ink-pressed text-4xl text-[var(--ink-charcoal)] sm:text-5xl">
            Comparativa L₁ y L₂
          </h1>
          <p className="mt-2 max-w-[66ch] text-sm leading-relaxed text-[var(--ink-charcoal)] sm:text-base">
            Observa lado a lado cómo un autómata finito (<span className="type-mono font-semibold">O(1)</span> en estados) difiere de un autómata con pila (<span className="type-mono font-semibold">O(n)</span> en profundidad) paso a paso.
          </p>
        </div>

        <div
          className="inline-flex shrink-0 border border-[var(--kraft-seam)]/60 bg-[var(--pulp-shaded)] p-1 shadow-[var(--shadow-tab)]"
          role="group"
          aria-label="Modo de avance"
        >
          <button
            type="button"
            onClick={() => {
              setSyncMode(true);
              setSyncStep(Math.max(l1Step, l2Step));
            }}
            aria-pressed={syncMode}
            className={`cursor-pointer px-3.5 py-1.5 text-xs font-bold transition ${
              syncMode
                ? 'surface-crimson text-[var(--pulp-bright)]'
                : 'text-[var(--ink-charcoal)] hover:bg-[var(--pulp-bright)]'
            }`}
          >
            Avance sincronizado
          </button>
          <button
            type="button"
            onClick={() => {
              setIsPlaying(false);
              setSyncMode(false);
              setL1Step(Math.min(syncStep, l1Max));
              setL2Step(Math.min(syncStep, l2Max));
            }}
            aria-pressed={!syncMode}
            className={`cursor-pointer px-3.5 py-1.5 text-xs font-bold transition ${
              !syncMode
                ? 'surface-crimson text-[var(--pulp-bright)]'
                : 'text-[var(--ink-charcoal)] hover:bg-[var(--pulp-bright)]'
            }`}
          >
            Control independiente
          </button>
        </div>
      </div>

      {/* Preset Scenario Strip */}
      <div className="mt-5 flex flex-wrap items-center gap-2" role="group" aria-label="Escenarios comparativos">
        {COMPARISON_PRESETS.map((preset) => {
          const isCurrent = preset.l1 === l1Input && preset.l2 === l2Input;
          return (
            <button
              key={preset.id}
              type="button"
              onClick={() => applyPreset(preset)}
              className={`cursor-pointer rounded-[1px] border px-3 py-1.5 text-xs font-bold transition ${
                isCurrent
                  ? 'border-[var(--crimson-deep)] bg-[var(--crimson-fold)] text-[var(--pulp-bright)] shadow-[var(--shadow-crimson)]'
                  : 'border-[var(--kraft-seam)]/55 bg-[var(--pulp-base)] text-[var(--ink-charcoal)] shadow-[var(--shadow-tab)] hover:bg-[var(--pulp-bright)]'
              }`}
            >
              {preset.label}
            </button>
          );
        })}
      </div>

      {activePreset && (
        <p className="mt-3 text-sm font-medium text-[var(--ink-charcoal)]">
          {activePreset.note}
        </p>
      )}

      {/* Main Dual Relief Workbench */}
      <section aria-label="Mesa comparativa L1 y L2" className="mt-6 pt-3">
        <div className="relative z-10 grid grid-cols-1 gap-3 px-4 lg:grid-cols-2 lg:px-6">
          <div className="flex justify-center">
            <PaperPlateTab className="-mb-3.5">
              L₁ · Regular (AFD · 3 estados fijos)
            </PaperPlateTab>
          </div>
          <div className="hidden justify-center lg:flex">
            <PaperPlateTab className="-mb-3.5">
              L₂ · Libre de contexto (AP · Pila)
            </PaperPlateTab>
          </div>
        </div>

        <div className="surface-kraft-panel relative rounded-[1px]">
          <div className="grid grid-cols-1 divide-y divide-[var(--kraft-seam)]/55 lg:grid-cols-2 lg:divide-x lg:divide-y-0">
            {/* LEFT MACHINE: L1 AFD */}
            <div className="flex flex-col justify-between p-5 pt-7 sm:p-6 sm:pt-8">
              <div>
                {/* L1 String Input & Grammar Rule */}
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="surface-pulp-tab relative flex flex-1 min-w-[200px] items-center rounded-[1px] px-3.5 py-2 focus-within:ring-2 focus-within:ring-[var(--crimson-fold)]">
                    <DieCutSideNotches />
                    <label
                      htmlFor="cmp-l1-input"
                      className="mr-2 shrink-0 whitespace-nowrap text-xs font-bold text-[var(--ink-muted)]"
                    >
                      Cadena L₁:
                    </label>
                    <input
                      id="cmp-l1-input"
                      name="l1Input"
                      type="text"
                      value={l1Input}
                      onChange={(e) => setL1Input(e.target.value)}
                      placeholder="Ej. aab o aba"
                      spellCheck={false}
                      autoComplete="off"
                      className="type-mono w-full bg-transparent text-sm font-bold text-[var(--ink-charcoal)] outline-none placeholder:font-normal placeholder:text-[var(--ink-subtle)]"
                    />
                  </div>

                  <span
                    className={`inline-flex items-center gap-1 rounded-[1px] border px-2.5 py-1.5 text-xs font-bold ${
                      !l1Finished
                        ? 'border-[var(--kraft-seam)]/50 bg-[var(--pulp-shaded)] text-[var(--ink-charcoal)]'
                        : l1Sim.accepted
                          ? 'border-[var(--forest-accept)]/55 bg-[var(--forest-tint)] text-[var(--forest-accept)]'
                          : 'border-[var(--crimson-fold)]/60 bg-[var(--crimson-tint)] text-[var(--crimson-deep)]'
                    }`}
                  >
                    {l1Finished &&
                      (l1Sim.accepted ? (
                        <CheckSealIcon className="h-3.5 w-3.5" />
                      ) : (
                        <AlertPinIcon className="h-3.5 w-3.5" />
                      ))}
                    {!l1Finished
                      ? `Paso ${activeL1Index} / ${l1Max}`
                      : l1Sim.accepted
                        ? 'Aceptada'
                        : 'Rechazada'}
                  </span>
                </div>

                {/* Live Tape */}
                <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1" aria-label={`Cinta L1: ${l1Input || 'ε'}`}>
                    {(l1Sim.input.length > 0 ? l1Sim.input : ['ε']).map((char, idx) => {
                      const isCurrent =
                        l1Current && l1Current.position - 1 === idx && l1Current.symbol !== null;
                      const isConsumed = l1Current && idx < l1Current.position;
                      return (
                        <span
                          key={`${char}-${idx}`}
                          className={`type-mono inline-flex h-8 min-w-[2rem] items-center justify-center rounded-[1px] border px-1.5 text-sm font-bold transition-all duration-150 ${
                            isCurrent
                              ? 'surface-crimson -translate-y-0.5 scale-105'
                              : isConsumed
                                ? 'border-[var(--kraft-seam)]/45 bg-[var(--pulp-shaded)] text-[var(--ink-muted)]'
                                : 'surface-pulp-tab text-[var(--ink-charcoal)]'
                          }`}
                        >
                          {char}
                        </span>
                      );
                    })}
                  </div>
                  <span className="type-mono text-xs font-bold text-[var(--ink-charcoal)]">
                    Memoria: O(1) · 3 estados
                  </span>
                </div>

                {/* Cut-Paper 3-State AFD */}
                <div className="relative my-6 flex items-center justify-center pb-2 pt-9">
                  <div className="relative flex w-full max-w-[390px] items-center justify-between">
                    <div aria-hidden="true" className="mr-1.5 flex shrink-0 items-center">
                      <svg
                        viewBox="0 0 22 24"
                        className="h-6 w-5 drop-shadow-[3px_4px_4px_rgba(28,19,9,0.34)]"
                      >
                        <polygon
                          points="2,3 20,12 2,21"
                          fill="#f0ece3"
                          stroke="#6d583d"
                          strokeWidth="1.5"
                        />
                      </svg>
                    </div>

                    {dfaStates.map((stateId, index) => {
                      const isActive = l1Current?.state === stateId;
                      const isAccept = acceptingSet.has(stateId);
                      const { base, sub } = formatStateSubscript(stateId);
                      const isFirstLinkActive =
                        index === 0 &&
                        l1Current?.symbol === 'a' &&
                        l1Current?.state === dfaStates[1];
                      const isSecondLinkActive =
                        index === 1 &&
                        l1Current?.symbol === 'b' &&
                        l1Current?.state === dfaStates[2];
                      const isLoopActive =
                        isActive &&
                        ((index === 0 && l1Current?.symbol === 'b') ||
                          (index === 1 && l1Current?.symbol === 'a'));

                      return (
                        <div key={stateId} className="relative flex items-center">
                          {(index === 0 || index === 1) && (
                            <div
                              aria-hidden="true"
                              className="pointer-events-none absolute -top-12 left-1/2 -translate-x-1/2"
                            >
                              <svg
                                viewBox="0 0 64 48"
                                className="h-12 w-16 overflow-visible drop-shadow-[2px_4px_5px_rgba(28,19,9,0.34)]"
                              >
                                <path
                                  d="M 15 44 C 8 20, 56 20, 48 40 L 41 37 C 46 25, 18 25, 22 44 Z"
                                  fill={isLoopActive ? '#a52420' : '#f3efe6'}
                                  stroke={isLoopActive ? '#7c1815' : '#6c583e'}
                                  strokeWidth="1.3"
                                  strokeLinejoin="round"
                                />
                                <polygon
                                  points="38,34 49,44 53,31"
                                  fill={isLoopActive ? '#a52420' : '#f3efe6'}
                                  stroke={isLoopActive ? '#7c1815' : '#6c583e'}
                                  strokeWidth="1.2"
                                />
                                <text
                                  x="32"
                                  y="14"
                                  textAnchor="middle"
                                  className="type-mono fill-[var(--ink-charcoal)] text-xs font-bold"
                                >
                                  {index === 0 ? 'b' : 'a'}
                                </text>
                              </svg>
                            </div>
                          )}

                          <div
                            className={`relative flex h-[4.5rem] w-[4.5rem] shrink-0 items-center justify-center rounded-full transition-all duration-200 sm:h-[4.9rem] sm:w-[4.9rem] ${
                              isActive
                                ? 'surface-crimson -translate-y-1 scale-105 shadow-[7px_13px_22px_rgba(38,14,10,0.48)]'
                                : 'surface-pulp shadow-[5px_9px_16px_rgba(28,19,9,0.36)]'
                            }`}
                          >
                            {isAccept && (
                              <span
                                aria-hidden="true"
                                className={`pointer-events-none absolute inset-[5px] rounded-full border-2 ${
                                  isActive
                                    ? 'border-[var(--pulp-bright)]/90'
                                    : 'border-[var(--crimson-fold)]/75'
                                }`}
                              />
                            )}
                            <span
                              className={`type-mono text-2xl font-bold ${
                                isActive ? 'text-[var(--pulp-bright)]' : 'text-[var(--ink-charcoal)]'
                              }`}
                            >
                              {base}
                              {sub && <sub className="text-sm">{sub}</sub>}
                            </span>
                          </div>

                          {index < dfaStates.length - 1 && (
                            <div className="relative -mx-1.5 z-10 flex w-11 items-center sm:w-16">
                              <span className="type-mono pointer-events-none absolute -top-5 left-1/2 -translate-x-1/2 text-xs font-bold text-[var(--ink-charcoal)]">
                                {index === 0 ? 'a' : 'b'}
                              </span>
                              <div
                                className={`flex h-4 w-full items-center justify-between rounded-full border px-1.5 transition-colors duration-200 ${
                                  isFirstLinkActive || isSecondLinkActive
                                    ? 'border-[var(--crimson-deep)] bg-[var(--crimson-fold)] shadow-[2px_4px_8px_rgba(92,16,13,0.42)]'
                                    : 'border-[#6d593e] bg-[#cbb89b] shadow-[2px_4px_7px_rgba(28,19,9,0.34)]'
                                }`}
                              >
                                <span className="h-1.5 w-1.5 rounded-full bg-[var(--ink-charcoal)]/75" />
                                <span className="h-1.5 w-1.5 rounded-full bg-[var(--ink-charcoal)]/75" />
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* L1 Step Description, Independent Controls & Rejection Diagnostic */}
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--kraft-rule)] pt-3">
                  <p aria-live="polite" className="type-mono m-0 text-xs font-semibold text-[var(--ink-charcoal)]">
                    {formatFormalText(l1Current?.description || 'Estado inicial q₀.')}
                  </p>
                  {!syncMode && (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        disabled={activeL1Index <= 0}
                        onClick={() => setL1Step((s) => Math.max(0, s - 1))}
                        className="surface-pulp-tab cursor-pointer rounded-[1px] px-2.5 py-1 text-xs font-bold disabled:opacity-45"
                      >
                        Anterior
                      </button>
                      <button
                        type="button"
                        disabled={activeL1Index >= l1Max}
                        onClick={() => setL1Step((s) => Math.min(l1Max, s + 1))}
                        className="surface-pulp-tab cursor-pointer rounded-[1px] px-2.5 py-1 text-xs font-bold disabled:opacity-45"
                      >
                        Siguiente
                      </button>
                    </div>
                  )}
                </div>

                {l1Finished && !l1Sim.accepted && (
                  <div className="rounded-[1px] border border-[var(--crimson-fold)]/55 bg-[var(--pulp-bright)] px-3.5 py-2.5 text-xs text-[var(--ink-charcoal)] shadow-[var(--shadow-tab)]">
                    <p className="m-0 font-semibold text-[var(--crimson-deep)]">
                      {formatFormalText(l1Diag.summary)}
                    </p>
                    {l1Diag.minimalCorrection && (
                      <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                        <span>
                          Corrección mínima:{' '}
                          <strong className="type-mono text-[var(--forest-accept)]">
                            {l1Diag.minimalCorrection.text || 'ε'}
                          </strong>
                        </span>
                        <button
                          type="button"
                          onClick={() => setL1Input(l1Diag.minimalCorrection!.text)}
                          className="cursor-pointer font-bold text-[var(--crimson-deep)] underline hover:text-[var(--crimson-fold)]"
                        >
                          Probar corregida aquí
                        </button>
                      </div>
                    )}
                  </div>
                )}

                <div className="flex justify-end">
                  <Link
                    to={`/simulador?grammarId=${L1_TEMPLATE_ID}&input=${encodeURIComponent(l1Input)}&engine=DFA`}
                    className="inline-flex items-center gap-1 text-xs font-bold text-[var(--crimson-deep)] hover:underline"
                  >
                    <span>Abrir L₁ en el simulador</span>
                    <ArrowRightIcon className="h-3.5 w-3.5" />
                  </Link>
                </div>
              </div>
            </div>

            {/* RIGHT MACHINE: L2 PDA */}
            <div className="flex flex-col justify-between p-5 pt-5 sm:p-6 lg:pt-8">
              <div>
                <div className="mb-3 flex justify-center lg:hidden">
                  <PaperPlateTab>L₂ · Libre de contexto (AP · Pila)</PaperPlateTab>
                </div>

                {/* L2 String Input & Verdict */}
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="surface-pulp-tab relative flex flex-1 min-w-[200px] items-center rounded-[1px] px-3.5 py-2 focus-within:ring-2 focus-within:ring-[var(--crimson-fold)]">
                    <DieCutSideNotches />
                    <label
                      htmlFor="cmp-l2-input"
                      className="mr-2 shrink-0 whitespace-nowrap text-xs font-bold text-[var(--ink-muted)]"
                    >
                      Cadena L₂:
                    </label>
                    <input
                      id="cmp-l2-input"
                      name="l2Input"
                      type="text"
                      value={l2Input}
                      onChange={(e) => setL2Input(e.target.value)}
                      placeholder="Ej. (()) o (()"
                      spellCheck={false}
                      autoComplete="off"
                      className="type-mono w-full bg-transparent text-sm font-bold text-[var(--ink-charcoal)] outline-none placeholder:font-normal placeholder:text-[var(--ink-subtle)]"
                    />
                  </div>

                  <span
                    className={`inline-flex items-center gap-1 rounded-[1px] border px-2.5 py-1.5 text-xs font-bold ${
                      !l2Finished
                        ? 'border-[var(--kraft-seam)]/50 bg-[var(--pulp-shaded)] text-[var(--ink-charcoal)]'
                        : l2Sim.accepted
                          ? 'border-[var(--forest-accept)]/55 bg-[var(--forest-tint)] text-[var(--forest-accept)]'
                          : 'border-[var(--crimson-fold)]/60 bg-[var(--crimson-tint)] text-[var(--crimson-deep)]'
                    }`}
                  >
                    {l2Finished &&
                      (l2Sim.accepted ? (
                        <CheckSealIcon className="h-3.5 w-3.5" />
                      ) : (
                        <AlertPinIcon className="h-3.5 w-3.5" />
                      ))}
                    {!l2Finished
                      ? `Paso ${activeL2Index} / ${l2Max}`
                      : l2Sim.accepted
                        ? 'Aceptada'
                        : 'Rechazada'}
                  </span>
                </div>

                {/* Live L2 Tape */}
                <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1" aria-label={`Cinta L2: ${l2Input || 'ε'}`}>
                    {(l2Sim.input.length > 0 ? l2Sim.input : ['ε']).map((char, idx) => {
                      const isCurrent =
                        l2Current && l2Current.position - 1 === idx && l2Current.symbol !== null;
                      const isConsumed = l2Current && idx < l2Current.position;
                      return (
                        <span
                          key={`${char}-${idx}`}
                          className={`type-mono inline-flex h-8 min-w-[1.85rem] items-center justify-center rounded-[1px] border px-1.5 text-sm font-bold transition-all duration-150 ${
                            isCurrent
                              ? 'surface-crimson -translate-y-0.5 scale-105'
                              : isConsumed
                                ? 'border-[var(--kraft-seam)]/45 bg-[var(--pulp-shaded)] text-[var(--ink-muted)]'
                                : 'surface-pulp-tab text-[var(--ink-charcoal)]'
                          }`}
                        >
                          {char}
                        </span>
                      );
                    })}
                  </div>
                  <span className="type-mono text-xs font-bold text-[var(--ink-charcoal)]">
                    Memoria: O(n) · Máx. pila {maxStackDepth}
                  </span>
                </div>

                {/* Matte Concertina Stack Chute + Control State Readout */}
                <div className="my-5 flex flex-col items-center justify-center gap-5 sm:flex-row sm:items-end">
                  <div className="relative flex w-[166px] items-stretch">
                    <span
                      aria-hidden="true"
                      className="w-1.5 shrink-0 border border-r-0 border-[#725c40] bg-[#c7b394] shadow-[2px_3px_5px_rgba(28,19,9,0.28)]"
                    />
                    <div
                      aria-label={`Pila L2 con ${visibleStack.length} símbolos`}
                      className="bellows-chute relative flex h-[176px] flex-1 flex-col justify-end overflow-hidden px-2 pb-2 pt-3"
                    >
                      {visibleStack.length === 0 ? (
                        <div className="flex h-full flex-col items-center justify-center text-center">
                          <div className="rounded-[1px] border border-[var(--kraft-seam)]/60 bg-[var(--pulp-base)]/95 px-3 py-1.5 shadow-[var(--shadow-tab)]">
                            <span className="type-mono block text-lg font-bold text-[var(--ink-charcoal)]">
                              ⊥
                            </span>
                            <span className="mt-0.5 block text-xs font-semibold text-[var(--ink-charcoal)]">
                              Pila vacía
                            </span>
                          </div>
                        </div>
                      ) : (
                        <div className="flex w-full flex-col gap-0.5">
                          {visibleStack.slice(0, 5).map((sym, idx) => {
                            const isTop = idx === 0;
                            const highlightCrimson =
                              isTop &&
                              (l2Current?.stackOperation === 'push' ||
                                (!l2Sim.accepted && l2Finished));
                            return (
                              <div
                                key={`${sym}-${visibleStack.length - idx}`}
                                className={`bellows-pleat animate-pleat-enter w-full ${
                                  highlightCrimson ? 'bellows-pleat-active' : ''
                                }`}
                              >
                                <div className="bellows-pleat-upper flex h-7 items-center justify-center">
                                  <span className="type-mono text-sm font-bold leading-none">
                                    {sym}
                                  </span>
                                </div>
                                <div
                                  aria-hidden="true"
                                  className="bellows-pleat-lower h-2.5 w-full"
                                />
                              </div>
                            );
                          })}
                          {visibleStack.length > 5 && (
                            <div className="type-mono rounded-[1px] bg-[var(--pulp-base)]/90 py-0.5 text-center text-xs font-bold text-[var(--ink-charcoal)]">
                              +{visibleStack.length - 5} debajo
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                    <span
                      aria-hidden="true"
                      className="w-1.5 shrink-0 border border-l-0 border-[#725c40] bg-[#b8a281] shadow-[3px_4px_6px_rgba(28,19,9,0.34)]"
                    />
                  </div>

                  {/* Clean Pulp Control Readout */}
                  <div className="surface-pulp w-full max-w-[210px] rounded-[1px] p-3.5 text-xs">
                    <dl className="m-0 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <dt className="font-semibold text-[var(--ink-muted)]">Estado</dt>
                        <dd className="type-mono m-0 font-bold text-[var(--ink-charcoal)]">
                          {formatFormalText(l2Current?.state ?? 'q₀')}
                        </dd>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <dt className="font-semibold text-[var(--ink-muted)]">Acción</dt>
                        <dd className="type-mono m-0 font-bold text-[var(--crimson-deep)]">
                          {translateAction(l2Current?.stackOperation)}
                        </dd>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <dt className="font-semibold text-[var(--ink-muted)]">Profundidad</dt>
                        <dd className="type-mono m-0 font-bold text-[var(--ink-charcoal)]">
                          {visibleStack.length}
                        </dd>
                      </div>
                      <div className="flex items-center justify-between gap-2 border-t border-[var(--kraft-rule)] pt-2">
                        <dt className="font-semibold text-[var(--ink-muted)]">Gramática</dt>
                        <dd className="type-mono m-0 font-bold text-[var(--ink-charcoal)]">
                          S → (S) | ε
                        </dd>
                      </div>
                    </dl>
                  </div>
                </div>
              </div>

              {/* L2 Step Description, Independent Controls & Rejection Diagnostic */}
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--kraft-rule)] pt-3">
                  <p aria-live="polite" className="type-mono m-0 text-xs font-semibold text-[var(--ink-charcoal)]">
                    {formatFormalText(l2Current?.description || 'Pila inicial lista.')}
                  </p>
                  {!syncMode && (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        disabled={activeL2Index <= 0}
                        onClick={() => setL2Step((s) => Math.max(0, s - 1))}
                        className="surface-pulp-tab cursor-pointer rounded-[1px] px-2.5 py-1 text-xs font-bold disabled:opacity-45"
                      >
                        Anterior
                      </button>
                      <button
                        type="button"
                        disabled={activeL2Index >= l2Max}
                        onClick={() => setL2Step((s) => Math.min(l2Max, s + 1))}
                        className="surface-pulp-tab cursor-pointer rounded-[1px] px-2.5 py-1 text-xs font-bold disabled:opacity-45"
                      >
                        Siguiente
                      </button>
                    </div>
                  )}
                </div>

                {l2Finished && !l2Sim.accepted && (
                  <div className="rounded-[1px] border border-[var(--crimson-fold)]/55 bg-[var(--pulp-bright)] px-3.5 py-2.5 text-xs text-[var(--ink-charcoal)] shadow-[var(--shadow-tab)]">
                    <p className="m-0 font-semibold text-[var(--crimson-deep)]">
                      {l2Diag.residualStack && l2Diag.residualStack.length > 0
                        ? `Quedaron ${l2Diag.residualStack.length} símbolo(s) sin cerrar en la pila: ${l2Diag.residualStack.join(' ')}`
                        : formatFormalText(l2Diag.summary)}
                    </p>
                    {l2Diag.minimalCorrection && (
                      <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                        <span>
                          Corrección mínima:{' '}
                          <strong className="type-mono text-[var(--forest-accept)]">
                            {l2Diag.minimalCorrection.text || 'ε'}
                          </strong>
                        </span>
                        <button
                          type="button"
                          onClick={() => setL2Input(l2Diag.minimalCorrection!.text)}
                          className="cursor-pointer font-bold text-[var(--crimson-deep)] underline hover:text-[var(--crimson-fold)]"
                        >
                          Probar corregida aquí
                        </button>
                      </div>
                    )}
                  </div>
                )}

                <div className="flex justify-end">
                  <Link
                    to={`/simulador?grammarId=${L2_TEMPLATE_ID}&input=${encodeURIComponent(l2Input)}&engine=PDA`}
                    className="inline-flex items-center gap-1 text-xs font-bold text-[var(--crimson-deep)] hover:underline"
                  >
                    <span>Abrir L₂ en el simulador</span>
                    <ArrowRightIcon className="h-3.5 w-3.5" />
                  </Link>
                </div>
              </div>
            </div>
          </div>

          {/* Overhanging Synchronized Rotary Crank Plinth */}
          {syncMode && (
            <div className="relative -mx-1.5 border-2 border-[#7b6446] bg-[#bca583] bg-[url('/textures/kraft-board.png')] px-5 py-4 shadow-[var(--shadow-plinth)] sm:px-6">
              <div className="flex flex-col gap-3.5 md:flex-row md:items-center md:justify-between">
                <div className="flex flex-1 items-center px-2">
                  <div
                    ref={railRef}
                    role="slider"
                    tabIndex={0}
                    aria-label="Manivela sincronizada de la comparativa L1 y L2"
                    aria-valuemin={0}
                    aria-valuemax={syncMax}
                    aria-valuenow={syncStep}
                    aria-valuetext={`Paso ${syncStep} de ${syncMax}`}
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
                      if (syncStep >= syncMax) setSyncStep(0);
                      setIsPlaying((p) => !p);
                    }}
                    aria-label={isPlaying ? 'Pausar reproducción' : 'Reproducir comparación'}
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
                    disabled={syncStep <= 0}
                    onClick={() => {
                      setIsPlaying(false);
                      setSyncStep((s) => Math.max(0, s - 1));
                    }}
                    className="cursor-pointer rounded-[1px] px-2 py-1 text-xs font-bold text-[var(--ink-charcoal)] hover:bg-[var(--pulp-shaded)] disabled:opacity-45"
                  >
                    Anterior
                  </button>

                  <span className="type-mono px-1.5 text-xs font-bold text-[var(--ink-charcoal)]">
                    Paso {syncStep} / {syncMax}
                  </span>

                  <button
                    type="button"
                    onClick={() => {
                      setIsPlaying(false);
                      setSyncStep((s) => (s >= syncMax ? 0 : s + 1));
                    }}
                    className="cursor-pointer rounded-[1px] px-2 py-1 text-xs font-bold text-[var(--crimson-deep)] hover:bg-[var(--pulp-shaded)]"
                  >
                    {syncStep >= syncMax ? 'Reiniciar' : 'Siguiente'}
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
                      setSyncStep(0);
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

      {/* Synchronized Comparative Configuration Ledger (Bright Pulp for projector legibility) */}
      <section className="mt-8">
        <div className="ledger-ruled relative rounded-[1px] p-5 sm:p-6">
          <span aria-hidden="true" className="slot-notch-top" />
          <div className="flex flex-wrap items-baseline justify-between gap-2 border-b-2 border-[var(--ink-charcoal)]/80 pb-3">
            <h2 className="type-display text-2xl text-[var(--ink-charcoal)] sm:text-3xl">
              Tabla comparativa de pasos
            </h2>
            <span className="text-xs font-semibold text-[var(--ink-muted)]">
              Haz clic en cualquier fila para saltar a ese paso
            </span>
          </div>

          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[620px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[var(--kraft-seam)]/55 text-[var(--ink-muted)]">
                  <th className="py-2 pr-3 font-bold">Paso</th>
                  <th className="py-2 pr-3 font-bold">L₁ · Símbolo</th>
                  <th className="py-2 pr-3 font-bold">L₁ · Estado</th>
                  <th className="py-2 pr-3 font-bold">L₂ · Símbolo</th>
                  <th className="py-2 pr-3 font-bold">L₂ · Estado</th>
                  <th className="py-2 pr-3 font-bold">L₂ · Pila</th>
                  <th className="py-2 font-bold">Acción en pila</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--kraft-rule)]">
                {combinedRows.map((row) => {
                  const isCurrentRow = syncMode
                    ? row.step === syncStep
                    : row.step === activeL1Index || row.step === activeL2Index;
                  return (
                    <tr
                      key={row.step}
                      tabIndex={0}
                      aria-current={isCurrentRow ? 'step' : undefined}
                      onClick={() => {
                        setIsPlaying(false);
                        setSyncStep(Math.min(row.step, syncMax));
                        setL1Step(Math.min(row.step, l1Max));
                        setL2Step(Math.min(row.step, l2Max));
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setIsPlaying(false);
                          setSyncStep(Math.min(row.step, syncMax));
                          setL1Step(Math.min(row.step, l1Max));
                          setL2Step(Math.min(row.step, l2Max));
                        }
                      }}
                      className={`cursor-pointer transition-colors focus-visible:outline-2 focus-visible:outline-[var(--crimson-fold)] ${
                        isCurrentRow
                          ? 'bg-[var(--crimson-tint)]/70 font-bold text-[var(--ink-charcoal)]'
                          : 'hover:bg-[var(--pulp-shaded)]/65'
                      }`}
                    >
                      <td className="type-mono py-2.5 pr-3 font-bold">{row.step}</td>
                      <td className="type-mono py-2.5 pr-3">
                        {row.s1 ? row.s1.symbol ?? '—' : '·'}
                      </td>
                      <td className="type-mono py-2.5 pr-3">
                        {row.s1 ? formatFormalText(row.s1.state) : '·'}
                      </td>
                      <td className="type-mono py-2.5 pr-3">
                        {row.s2 ? row.s2.symbol ?? '—' : '·'}
                      </td>
                      <td className="type-mono py-2.5 pr-3">
                        {row.s2 ? formatFormalText(row.s2.state) : '·'}
                      </td>
                      <td className="type-mono py-2.5 pr-3">
                        {row.s2 ? formatStackList(row.s2.stack) : '·'}
                      </td>
                      <td className="py-2.5 font-semibold text-[var(--ink-muted)]">
                        {row.s2 ? translateAction(row.s2.stackOperation) : '·'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </section>
    </main>
  );
}
