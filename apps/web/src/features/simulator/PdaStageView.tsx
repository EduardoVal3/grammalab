import { useMemo } from 'react';
import type { PDA, SimulationResult } from '@grammalab/formal-engine';
import { AlertPinIcon, CheckSealIcon } from '../../components/ui/PaperIcons';
import {
  formatFormalNotation,
  formatStateLabel,
  stripBottomSentinel,
  translateStackAction,
} from './simulatorEngine';

interface PdaStageViewProps {
  pda: PDA;
  simulation: SimulationResult;
  stepIndex: number;
}

export default function PdaStageView({
  pda,
  simulation,
  stepIndex,
}: PdaStageViewProps) {
  const currentStep = simulation.steps[stepIndex];
  const isFinished = stepIndex === simulation.steps.length - 1;

  const visibleStack = useMemo(() => {
    const clean = stripBottomSentinel(currentStep?.stack);
    return [...clean].reverse();
  }, [currentStep]);

  const displayedPleats = visibleStack.slice(0, 7);
  const hiddenCount = Math.max(0, visibleStack.length - displayedPleats.length);

  return (
    <div className="flex flex-col">
      {/* Live Input Tape + Verdict */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--kraft-seam)]/45 px-5 py-3.5 sm:px-6">
        <div
          className="flex flex-wrap items-center gap-1"
          aria-label={`Cinta de entrada PDA: ${simulation.input.join('') || 'ε'}`}
        >
          {(simulation.input.length > 0 ? simulation.input : ['ε']).map((sym, idx) => {
            const isCurrent =
              currentStep && currentStep.position - 1 === idx && currentStep.symbol !== null;
            const isConsumed = currentStep && idx < currentStep.position;
            return (
              <span
                key={`${sym}-${idx}`}
                className={`type-mono inline-flex h-8 min-w-[2rem] items-center justify-center rounded-[1px] border px-1.5 text-sm font-bold transition-all duration-150 ${
                  isCurrent
                    ? 'surface-crimson -translate-y-0.5 scale-105'
                    : isConsumed
                      ? 'border-[var(--kraft-seam)]/45 bg-[var(--pulp-shaded)] text-[var(--ink-muted)]'
                      : 'surface-pulp-tab text-[var(--ink-charcoal)]'
                }`}
              >
                {sym}
              </span>
            );
          })}
        </div>

        <span
          className={`inline-flex items-center gap-1.5 rounded-[1px] border px-2.5 py-1 text-xs font-bold ${
            !isFinished
              ? 'border-[var(--kraft-seam)]/50 bg-[var(--pulp-bright)] text-[var(--ink-charcoal)]'
              : simulation.accepted
                ? 'border-[var(--forest-accept)]/55 bg-[var(--forest-tint)] text-[var(--forest-accept)]'
                : 'border-[var(--crimson-fold)]/60 bg-[var(--crimson-tint)] text-[var(--crimson-deep)]'
          }`}
        >
          {isFinished &&
            (simulation.accepted ? (
              <CheckSealIcon className="h-3.5 w-3.5" />
            ) : (
              <AlertPinIcon className="h-3.5 w-3.5" />
            ))}
          {!isFinished
            ? `Paso ${stepIndex} / ${simulation.steps.length - 1}`
            : simulation.accepted
              ? 'Aceptada'
              : 'Rechazada'}
        </span>
      </div>

      {/* Main PDA Workbench: 3D Matte Concertina Stack + Bright Pulp Control Readout */}
      <div className="grid grid-cols-1 gap-6 px-5 py-6 sm:grid-cols-[200px_minmax(0,1fr)] sm:items-start sm:px-6">
        {/* Matte 3D Folded-Paper Stack Chute */}
        <div className="flex flex-col items-center">
          <div className="relative flex w-full max-w-[186px] items-stretch">
            <span
              aria-hidden="true"
              className="w-2 shrink-0 border border-r-0 border-[#725c40] bg-[#c7b394] shadow-[2px_3px_5px_rgba(28,19,9,0.28)]"
            />
            <div
              aria-label={`Pila con ${visibleStack.length} símbolos`}
              className="bellows-chute relative flex h-[250px] flex-1 flex-col justify-end overflow-hidden px-2.5 pb-2 pt-3"
            >
              {visibleStack.length === 0 ? (
                <div className="flex h-full flex-col items-center justify-center text-center">
                  <div className="rounded-[1px] border border-[var(--kraft-seam)]/60 bg-[var(--pulp-base)]/95 px-3 py-1.5 shadow-[var(--shadow-tab)]">
                    <span className="type-mono block text-xl font-bold text-[var(--ink-charcoal)]">
                      ⊥
                    </span>
                    <span className="mt-1 block text-xs font-semibold text-[var(--ink-charcoal)]">
                      Pila vacía
                    </span>
                  </div>
                </div>
              ) : (
                <div className="flex w-full flex-col gap-0.5">
                  {displayedPleats.map((sym, idx) => {
                    const isTop = idx === 0;
                    const highlightCrimson =
                      isTop &&
                      (currentStep?.stackOperation === 'push' ||
                        currentStep?.stackOperation === 'replace' ||
                        (!simulation.accepted && isFinished));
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
                          className="bellows-pleat-lower h-2 w-full"
                        />
                      </div>
                    );
                  })}
                  {hiddenCount > 0 && (
                    <div className="type-mono py-0.5 text-center text-xs font-bold text-[var(--ink-charcoal)]">
                      +{hiddenCount} debajo
                    </div>
                  )}
                </div>
              )}
            </div>
            <span
              aria-hidden="true"
              className="w-2 shrink-0 border border-l-0 border-[#725c40] bg-[#b8a281] shadow-[3px_4px_6px_rgba(28,19,9,0.34)]"
            />
          </div>

          <span className="type-mono mt-2.5 text-xs font-bold text-[var(--ink-charcoal)]">
            Tope arriba · Fondo ⊥
          </span>
        </div>

        {/* Control Unit Readout & Collapsible Transitions */}
        <div className="space-y-4">
          <div className="surface-pulp rounded-[1px] p-4 sm:p-5">
            <h2 className="text-sm font-bold text-[var(--ink-charcoal)]">
              Unidad de control y pila
            </h2>

            <dl className="mt-3 mb-0 grid grid-cols-2 gap-x-4 gap-y-2.5 text-xs">
              <div>
                <dt className="font-semibold text-[var(--ink-muted)]">Estado actual</dt>
                <dd className="type-mono mt-0.5 ml-0 text-sm font-bold text-[var(--ink-charcoal)]">
                  {formatStateLabel(currentStep?.state ?? pda.start)}
                </dd>
              </div>
              <div>
                <dt className="font-semibold text-[var(--ink-muted)]">Acción en pila</dt>
                <dd className="type-mono mt-0.5 ml-0 text-sm font-bold text-[var(--crimson-deep)]">
                  {translateStackAction(currentStep?.stackOperation)}
                </dd>
              </div>
              <div>
                <dt className="font-semibold text-[var(--ink-muted)]">Símbolo leído</dt>
                <dd className="type-mono mt-0.5 ml-0 text-sm font-bold text-[var(--ink-charcoal)]">
                  {currentStep?.symbol ?? 'ε'}
                </dd>
              </div>
              <div>
                <dt className="font-semibold text-[var(--ink-muted)]">Profundidad</dt>
                <dd className="type-mono mt-0.5 ml-0 text-sm font-bold text-[var(--ink-charcoal)]">
                  {visibleStack.length} {visibleStack.length === 1 ? 'símbolo' : 'símbolos'}
                </dd>
              </div>
            </dl>

            <div className="mt-3.5 border-t border-[var(--kraft-rule)] pt-3">
              <p
                aria-live="polite"
                className="type-mono m-0 text-xs font-semibold leading-relaxed text-[var(--ink-charcoal)]"
              >
                {formatFormalNotation(
                  currentStep?.description || 'Configuración inicial del autómata con pila.',
                )}
              </p>
            </div>
          </div>

          <details className="surface-pulp rounded-[1px] px-4 py-3 text-xs">
            <summary className="cursor-pointer font-bold text-[var(--ink-charcoal)]">
              Transiciones del autómata con pila ({pda.transitions.length})
            </summary>
            <div className="mt-3 max-h-[180px] overflow-y-auto border-t border-[var(--kraft-rule)] pt-2">
              <ul className="m-0 space-y-1.5 pl-0 list-none">
                {pda.transitions.map((t, idx) => {
                  const pushLabel =
                    t.push.length === 0
                      ? 'ε'
                      : t.push
                          .map((s) => (s === 'Z' ? '⊥' : s))
                          .join(' ');
                  const popLabel = t.pop === null ? 'ε' : t.pop === 'Z' ? '⊥' : t.pop;
                  return (
                    <li
                      key={idx}
                      className="type-mono text-xs text-[var(--ink-muted)]"
                    >
                      δ({formatStateLabel(t.from)}, {t.input ?? 'ε'}, {popLabel}) → (
                      {formatStateLabel(t.to)}, {pushLabel})
                    </li>
                  );
                })}
              </ul>
            </div>
          </details>
        </div>
      </div>
    </div>
  );
}
