import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
} from 'react';
import {
  L1_DFA,
  simulateCanonicalL1,
  simulateCanonicalL2,
} from './canonicalModels';
import {
  DieCutSideNotches,
  PaperPlateTab,
} from '../../components/ui/PaperControls';
import {
  AlertPinIcon,
  CheckSealIcon,
  PauseStepIcon,
  PlayStepIcon,
  ResetCrankIcon,
} from '../../components/ui/PaperIcons';

interface PaperAutomatonStageProps {
  l1Input: string;
  l2Input: string;
  focusModel: 'L1' | 'L2';
}

function formatStateSubscript(state: string): { base: string; sub: string } {
  const match = state.match(/^([a-zA-Z]+)(\d+)$/);
  if (!match) return { base: state, sub: '' };
  return { base: match[1], sub: match[2] };
}

function formatFormalText(text: string): string {
  return text
    .replace(/\bq0\b/g, 'q₀')
    .replace(/\bq1\b/g, 'q₁')
    .replace(/\bq2\b/g, 'q₂');
}

export default function PaperAutomatonStage({
  l1Input,
  l2Input,
  focusModel,
}: PaperAutomatonStageProps) {
  const l1Sim = useMemo(() => simulateCanonicalL1(l1Input), [l1Input]);
  const l2Sim = useMemo(() => simulateCanonicalL2(l2Input), [l2Input]);

  const maxStep = Math.max(
    1,
    l1Sim.steps.length - 1,
    l2Sim.steps.length - 1,
  );

  const [currentStep, setCurrentStep] = useState<number>(() =>
    Math.min(maxStep, Math.max(2, l1Sim.steps.length - 1)),
  );
  const [isPlaying, setIsPlaying] = useState(false);
  const railRef = useRef<HTMLDivElement | null>(null);
  const isDraggingRef = useRef(false);

  useEffect(() => {
    const targetStep =
      focusModel === 'L2'
        ? Math.min(maxStep, Math.max(2, Math.floor((l2Sim.steps.length - 1) / 2)))
        : l1Sim.steps.length - 1;
    setCurrentStep(Math.min(maxStep, Math.max(0, targetStep)));
    setIsPlaying(false);
  }, [l1Input, l2Input, focusModel, l1Sim.steps.length, l2Sim.steps.length, maxStep]);

  useEffect(() => {
    if (!isPlaying) return;
    const timer = window.setInterval(() => {
      setCurrentStep((prev) => {
        if (prev >= maxStep) {
          setIsPlaying(false);
          return prev;
        }
        return prev + 1;
      });
    }, 900);
    return () => window.clearInterval(timer);
  }, [isPlaying, maxStep]);

  const l1StepIndex = Math.min(currentStep, l1Sim.steps.length - 1);
  const l2StepIndex = Math.min(currentStep, l2Sim.steps.length - 1);
  const l1Current = l1Sim.steps[l1StepIndex];
  const l2Current = l2Sim.steps[l2StepIndex];

  const l1Finished = l1StepIndex === l1Sim.steps.length - 1;
  const l2Finished = l2StepIndex === l2Sim.steps.length - 1;

  const visibleStack = useMemo(() => {
    const raw = l2Current?.stack ?? [];
    const withoutBottom = raw.filter((sym) => sym !== 'Z');
    return [...withoutBottom].reverse();
  }, [l2Current]);

  const crankProgress = maxStep > 0 ? currentStep / maxStep : 0;
  // Compact sweep kept safely inside the overhanging crank plinth bounds at every step
  const crankAngle = 15 + crankProgress * 150;

  const dfaStates = L1_DFA.states.slice(0, 3);
  const acceptingSet = useMemo(() => new Set(L1_DFA.accepting), []);

  function updateStepFromClientX(clientX: number) {
    const rail = railRef.current;
    if (!rail) return;
    const rect = rail.getBoundingClientRect();
    if (rect.width <= 0) return;
    const ratio = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
    const next = Math.round(ratio * maxStep);
    setCurrentStep(next);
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
      setCurrentStep((s) => Math.min(maxStep, s + 1));
    } else if (event.key === 'ArrowLeft' || event.key === 'ArrowDown') {
      event.preventDefault();
      setIsPlaying(false);
      setCurrentStep((s) => Math.max(0, s - 1));
    } else if (event.key === 'Home') {
      event.preventDefault();
      setIsPlaying(false);
      setCurrentStep(0);
    } else if (event.key === 'End') {
      event.preventDefault();
      setIsPlaying(false);
      setCurrentStep(maxStep);
    }
  }

  function handleAdvanceButton() {
    setIsPlaying(false);
    setCurrentStep((prev) => (prev >= maxStep ? 0 : prev + 1));
  }

  const stepStops = useMemo(() => {
    const total = Math.min(maxStep, 6);
    return Array.from({ length: total }, (_, i) => i + 1);
  }, [maxStep]);

  const stackActionLabel =
    l2Current?.stackOperation === 'push'
      ? 'apilar'
      : l2Current?.stackOperation === 'pop'
        ? 'desapilar'
        : 'inicio';

  return (
    <section
      aria-label="Demostración interactiva de autómata finito y autómata con pila"
      className="relative pt-4"
    >
      {/* Die-Cut Plate Tabs Seated Over the Shadowbox */}
      <div className="relative z-10 grid grid-cols-1 gap-3 px-4 sm:grid-cols-[1.52fr_1fr] sm:px-6">
        <div className="flex justify-center">
          <PaperPlateTab className="-mb-3.5">L₁ · AFD (Tipo 3)</PaperPlateTab>
        </div>
        <div className="hidden justify-center sm:flex">
          <PaperPlateTab className="-mb-3.5">L₂ · AP (Pila)</PaperPlateTab>
        </div>
      </div>

      {/* Main Cardstock Relief Shadowbox */}
      <div className="surface-kraft-panel relative rounded-[1px]">
        <div className="grid grid-cols-1 divide-y divide-[var(--kraft-seam)]/55 sm:grid-cols-[1.52fr_1fr] sm:divide-x sm:divide-y-0">
          {/* Left Bay: L1 AFD Cut-Paper Linkage */}
          <div className="relative flex flex-col justify-between px-5 pb-5 pt-7 sm:px-6">
            {/* Live L1 Tape + Verdict */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div
                className="flex flex-wrap items-center gap-1"
                aria-label={`Cinta de entrada L1: ${l1Input || 'ε'}`}
              >
                {(l1Sim.input.length > 0 ? l1Sim.input : ['ε']).map((char, idx) => {
                  const isCurrent =
                    l1Current && l1Current.position - 1 === idx && l1Current.symbol !== null;
                  const isConsumed = l1Current && idx < l1Current.position;
                  return (
                    <span
                      key={`${char}-${idx}`}
                      className={`type-mono inline-flex h-8 min-w-[2rem] items-center justify-center rounded-[1px] border px-1.5 text-base font-bold transition-all duration-200 ${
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

              <span
                className={`inline-flex items-center gap-1 rounded-[1px] border px-2.5 py-1 text-xs font-bold ${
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
                  ? `Paso ${l1StepIndex} / ${l1Sim.steps.length - 1}`
                  : l1Sim.accepted
                    ? 'Aceptada'
                    : 'Rechazada'}
              </span>
            </div>

            {/* Cut-Paper 3-State Linkage Diagram */}
            <div className="relative my-5 flex items-center justify-center pb-2 pt-8">
              <div className="relative flex w-full max-w-[366px] items-center justify-between">
                {/* Start Cut-Paper Triangle Pointer */}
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
                      {/* Solid Cut-Paper Self-Loop Tab on q0 (b) and q1 (a) */}
                      {(index === 0 || index === 1) && (
                        <div
                          aria-hidden="true"
                          className="pointer-events-none absolute -top-12 left-1/2 -translate-x-1/2"
                        >
                          <svg
                            viewBox="0 0 64 48"
                            className="h-12 w-16 overflow-visible drop-shadow-[2px_4px_5px_rgba(28,19,9,0.34)]"
                          >
                            {/* Cut-paper ribbon arc */}
                            <path
                              d="M 15 44 C 8 20, 56 20, 48 40 L 41 37 C 46 25, 18 25, 22 44 Z"
                              fill={isLoopActive ? '#a52420' : '#f3efe6'}
                              stroke={isLoopActive ? '#7c1815' : '#6c583e'}
                              strokeWidth="1.3"
                              strokeLinejoin="round"
                            />
                            {/* Solid cut-paper arrowhead */}
                            <polygon
                              points="38,34 49,44 53,31"
                              fill={isLoopActive ? '#a52420' : '#f3efe6'}
                              stroke={isLoopActive ? '#7c1815' : '#6c583e'}
                              strokeWidth="1.2"
                              strokeLinejoin="miter"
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

                      {/* Physical Cut-Paper State Disc with Crisp Directional Shadow */}
                      <div
                        className={`relative flex h-[4.5rem] w-[4.5rem] shrink-0 items-center justify-center rounded-full transition-all duration-300 sm:h-[4.9rem] sm:w-[4.9rem] ${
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
                          className={`type-mono text-2xl font-bold tracking-tight ${
                            isActive
                              ? 'text-[var(--pulp-bright)]'
                              : 'text-[var(--ink-charcoal)]'
                          }`}
                        >
                          {base}
                          {sub && <sub className="text-sm">{sub}</sub>}
                        </span>
                      </div>

                      {/* Vertically Centered Riveted Kraft Linkage Bar */}
                      {index < dfaStates.length - 1 && (
                        <div className="relative -mx-1.5 z-10 flex w-11 items-center sm:w-14">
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

            <p
              aria-live="polite"
              className="type-mono m-0 truncate text-xs font-semibold text-[var(--ink-charcoal)]"
            >
              {formatFormalText(
                l1Current?.description || 'Estado inicial q₀ listo para leer.',
              )}
            </p>
          </div>

          {/* Right Bay: L2 AP (Pila) Matte Folded Concertina Bellows */}
          <div className="relative flex flex-col justify-between px-5 pb-5 pt-5 sm:px-5 sm:pt-7">
            <div className="mb-3 flex justify-center sm:hidden">
              <PaperPlateTab>L₂ · AP (Pila)</PaperPlateTab>
            </div>

            {/* Live L2 Tape */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div
                className="flex flex-wrap items-center gap-1"
                aria-label={`Cinta de entrada L2: ${l2Input || 'ε'}`}
              >
                {(l2Sim.input.length > 0 ? l2Sim.input : ['ε']).map((char, idx) => {
                  const isCurrent =
                    l2Current && l2Current.position - 1 === idx && l2Current.symbol !== null;
                  const isConsumed = l2Current && idx < l2Current.position;
                  return (
                    <span
                      key={`${char}-${idx}`}
                      className={`type-mono inline-flex h-8 min-w-[1.6rem] items-center justify-center rounded-[1px] border px-1 text-sm font-bold transition-all duration-200 ${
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

              <span
                className={`inline-flex items-center gap-1 rounded-[1px] border px-2 py-0.5 text-xs font-bold ${
                  !l2Finished
                    ? 'border-[var(--kraft-seam)]/50 bg-[var(--pulp-shaded)] text-[var(--ink-charcoal)]'
                    : l2Sim.accepted
                      ? 'border-[var(--forest-accept)]/55 bg-[var(--forest-tint)] text-[var(--forest-accept)]'
                      : 'border-[var(--crimson-fold)]/60 bg-[var(--crimson-tint)] text-[var(--crimson-deep)]'
                }`}
              >
                {!l2Finished
                  ? `Paso ${l2StepIndex} / ${l2Sim.steps.length - 1}`
                  : l2Sim.accepted
                    ? 'Vaciada'
                    : 'Pendiente'}
              </span>
            </div>

            {/* Protruding Kraft Chute Walls + Matte Concertina Stack */}
            <div className="mt-4 flex flex-1 flex-col items-center justify-end">
              <div className="relative flex w-full max-w-[158px] items-stretch">
                {/* Left & Right Cardstock Chute Guides */}
                <span
                  aria-hidden="true"
                  className="w-1.5 shrink-0 border border-r-0 border-[#725c40] bg-[#c7b394] shadow-[2px_3px_5px_rgba(28,19,9,0.28)]"
                />
                <div
                  aria-label={`Pila actual con ${visibleStack.length} símbolos`}
                  className="bellows-chute relative flex h-[156px] flex-1 flex-col justify-end overflow-hidden px-2 pb-2 pt-3"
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

              <span className="type-mono mt-2.5 text-xs font-semibold text-[var(--ink-charcoal)]">
                Profundidad: {visibleStack.length} · Acción: {stackActionLabel}
              </span>
            </div>
          </div>
        </div>

        {/* Overhanging 3D Cardstock Crank Plinth */}
        <div className="relative -mx-1.5 border-2 border-[#7b6446] bg-[#bca583] bg-[url('/textures/kraft-board.png')] px-5 py-4 shadow-[var(--shadow-plinth)] sm:px-6">
          <div className="flex flex-col gap-3.5 sm:flex-row sm:items-center sm:justify-between">
            {/* Pure Carved Cardboard Groove + Rotary Crank Handle (no red slider fill) */}
            <div className="flex flex-1 items-center px-2">
              <div
                ref={railRef}
                role="slider"
                tabIndex={0}
                aria-label="Manivela sincronizada de pasos de simulación"
                aria-valuemin={0}
                aria-valuemax={maxStep}
                aria-valuenow={currentStep}
                aria-valuetext={`Paso ${currentStep} de ${maxStep}`}
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                onPointerCancel={handlePointerUp}
                onLostPointerCapture={handlePointerUp}
                onKeyDown={handleSliderKeyDown}
                className="relative flex h-12 flex-1 cursor-grab select-none items-center touch-none active:cursor-grabbing"
              >
                {/* Carved Cardboard Slot */}
                <div className="h-2.5 w-full rounded-full bg-[#2b2218] shadow-[inset_0_2px_6px_rgba(0,0,0,0.82),0_1px_0_rgba(255,248,232,0.55)]" />

                {/* Crimson Rotary Crank Hub & Arm (safely inside shelf bounds) */}
                <div
                  className="pointer-events-none absolute top-1/2 -translate-x-1/2 -translate-y-1/2 transition-[left] duration-200"
                  style={{ left: `${crankProgress * 100}%` }}
                >
                  <div className="relative flex h-9 w-9 items-center justify-center rounded-full border border-[var(--crimson-deep)] bg-[var(--crimson-fold)] shadow-[4px_6px_12px_rgba(28,19,9,0.48),inset_0_1px_1px_rgba(255,210,205,0.42)]">
                    <span className="h-3 w-3 rounded-full border border-[#6e583c] bg-[#dfd3be] shadow-[inset_0_1px_2px_rgba(0,0,0,0.42)]" />
                    <div
                      className="absolute left-1/2 top-1/2 h-2 w-5 origin-[0%_50%] -translate-y-1/2 transition-transform duration-300 ease-out"
                      style={{ transform: `translateY(-50%) rotate(${crankAngle}deg)` }}
                    >
                      <span className="block h-full w-full rounded-r-full border border-[#725b3f] bg-[#dfd0b6] shadow-[1px_2px_4px_rgba(28,19,9,0.4)]" />
                      <span className="absolute -right-1.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 rounded-full border border-[var(--crimson-deep)] bg-[var(--crimson-bright)] shadow-[1px_2px_4px_rgba(28,19,9,0.48)]" />
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Die-Cut Slotted Paper Step Controls */}
            <div className="surface-pulp-tab relative flex shrink-0 flex-wrap items-center justify-center gap-1 rounded-[1px] px-3 py-1.5 sm:justify-start">
              <DieCutSideNotches />

              <button
                type="button"
                onClick={() => {
                  if (currentStep >= maxStep) setCurrentStep(0);
                  setIsPlaying((p) => !p);
                }}
                aria-label={isPlaying ? 'Pausar reproducción' : 'Reproducir pasos automáticamente'}
                className="cursor-pointer rounded-[1px] p-1.5 text-[var(--ink-charcoal)] hover:bg-[var(--pulp-shaded)]"
              >
                {isPlaying ? (
                  <PauseStepIcon className="h-3.5 w-3.5 text-[var(--crimson-fold)]" />
                ) : (
                  <PlayStepIcon className="h-3.5 w-3.5" />
                )}
              </button>

              <span className="type-mono px-1 text-xs font-bold text-[var(--ink-charcoal)]">
                Paso
              </span>

              <div className="flex items-center gap-0.5">
                {stepStops.map((stepNum) => {
                  const active = currentStep === stepNum;
                  return (
                    <button
                      key={stepNum}
                      type="button"
                      onClick={() => {
                        setIsPlaying(false);
                        setCurrentStep(stepNum);
                      }}
                      aria-label={`Ir al paso ${stepNum}`}
                      className={`type-mono min-h-[28px] min-w-[22px] cursor-pointer rounded-[1px] px-1 py-0.5 text-xs font-bold transition sm:min-w-[26px] sm:px-1.5 ${
                        active
                          ? 'bg-[var(--crimson-fold)] text-[var(--pulp-bright)]'
                          : 'text-[var(--ink-charcoal)] hover:bg-[var(--pulp-shaded)]'
                      }`}
                    >
                      {stepNum}
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={handleAdvanceButton}
                className="ml-1 cursor-pointer border-l border-[var(--kraft-rule)] pl-2 pr-1 text-xs font-bold text-[var(--crimson-deep)] hover:text-[var(--crimson-fold)]"
              >
                {currentStep >= maxStep ? 'Reiniciar' : 'Avanzar'}
              </button>

              <button
                type="button"
                onClick={() => {
                  setIsPlaying(false);
                  setCurrentStep(0);
                }}
                aria-label="Volver al paso inicial"
                className="cursor-pointer rounded-[1px] p-1 text-[var(--ink-muted)] hover:bg-[var(--pulp-shaded)] hover:text-[var(--ink-charcoal)]"
              >
                <ResetCrankIcon className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
