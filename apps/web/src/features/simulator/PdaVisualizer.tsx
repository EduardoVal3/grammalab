import { useState } from 'react';
import type { PDA, SimulationResult } from '@grammalab/formal-engine';
import { computeStackDiff, STACK_OPERATION_META } from './simulatorEngine';

interface PdaVisualizerProps {
  pda: PDA;
  usesCanonicalPda: boolean;
  result: SimulationResult;
  stepIndex: number;
  compact?: boolean;
}

export default function PdaVisualizer({
  pda,
  usesCanonicalPda,
  result,
  stepIndex,
  compact = false,
}: PdaVisualizerProps) {
  const [showRules, setShowRules] = useState(false);

  const currentStep = result.steps[stepIndex] ?? result.steps[0];
  const prevStep = stepIndex > 0 ? result.steps[stepIndex - 1] : undefined;
  const isFinalStep = stepIndex === result.steps.length - 1;

  const stack = currentStep?.stack ?? [pda.initialStack];
  const stackDiff = computeStackDiff(
    prevStep?.stack,
    stack,
    currentStep?.stackOperation
  );

  const isAcceptingState = pda.accepting.includes(currentStep?.state ?? '');
  const opMeta = currentStep?.stackOperation
    ? STACK_OPERATION_META[currentStep.stackOperation]
    : null;

  const headPosition = currentStep?.position ?? 0;
  const justReadIndex =
    currentStep && currentStep.symbol !== null ? currentStep.position - 1 : -1;
  const failIndex =
    isFinalStep && !result.accepted && result.failure
      ? result.failure.position
      : -1;

  const isStackNotEmptyFailure =
    isFinalStep && !result.accepted && result.halt === 'STACK_NOT_EMPTY';
  const isStackUnderflowFailure =
    isFinalStep && !result.accepted && result.halt === 'STACK_UNDERFLOW';

  // Renderizamos del tope (último índice) al fondo (índice 0).
  const stackTopToBottom = stack
    .map((symbol, index) => ({ symbol, index }))
    .reverse();

  return (
    <div className="space-y-4">
      {/* Cinta de entrada con cabezal móvil */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-slate-900">
              Cinta de entrada y cabezal móvil
            </h3>
            <p className="text-xs text-slate-500">
              Posición del cabezal:{' '}
              <code className="font-mono font-semibold text-indigo-700">
                {headPosition}
              </code>{' '}
              de {result.input.length} símbolo(s)
              {currentStep?.symbol === null && currentStep.step > 0 && (
                <span className="ml-2 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
                  Movimiento ε (el cabezal no avanza)
                </span>
              )}
            </p>
          </div>
          <span
            className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
              usesCanonicalPda
                ? 'border-indigo-200 bg-indigo-50 text-indigo-800'
                : 'border-slate-200 bg-slate-100 text-slate-700'
            }`}
          >
            {usesCanonicalPda
              ? 'PDA canónico (pdaConfig)'
              : 'PDA descendente (GLC → PDA)'}
          </span>
        </div>

        <div className="mt-4 overflow-x-auto pb-2">
          <div className="inline-flex items-end gap-2">
            {result.input.length === 0 ? (
              <div className="flex flex-col items-center">
                <span className="mb-1 rounded bg-indigo-600 px-2 py-0.5 text-[10px] font-bold text-white">
                  ▼ Cabezal
                </span>
                <div className="flex h-12 min-w-16 items-center justify-center rounded-xl border-2 border-indigo-400 bg-indigo-50 px-3 font-mono text-sm font-bold text-indigo-800">
                  ε
                </div>
                <span className="mt-1 font-mono text-[10px] text-slate-400">
                  vacía
                </span>
              </div>
            ) : (
              <>
                {result.input.map((sym, idx) => {
                  const isUnderHead = headPosition === idx;
                  const isJustRead = justReadIndex === idx;
                  const isFailed = failIndex === idx;
                  const isConsumed = idx < headPosition;

                  let cellClass = 'border-slate-300 bg-white text-slate-900';
                  if (isFailed) {
                    cellClass =
                      'border-rose-500 bg-rose-50 text-rose-800 ring-2 ring-rose-200';
                  } else if (isJustRead) {
                    cellClass =
                      'border-indigo-500 bg-indigo-600 text-white shadow-sm';
                  } else if (isUnderHead) {
                    cellClass =
                      'border-indigo-400 bg-indigo-50 text-indigo-900 ring-2 ring-indigo-100';
                  } else if (isConsumed) {
                    cellClass = 'border-slate-200 bg-slate-100 text-slate-400';
                  }

                  return (
                    <div
                      key={`${sym}-${idx}`}
                      className="flex flex-col items-center"
                    >
                      <div className="mb-1 flex h-5 items-center justify-center">
                        {isUnderHead ? (
                          <span className="rounded bg-indigo-600 px-1.5 py-0.5 text-[10px] font-bold text-white shadow-xs">
                            ▼
                          </span>
                        ) : isJustRead ? (
                          <span className="text-[10px] font-semibold text-indigo-600">
                            leído
                          </span>
                        ) : null}
                      </div>
                      <div
                        className={`flex h-12 min-w-12 items-center justify-center rounded-xl border-2 px-3 font-mono text-base font-bold transition-all duration-200 ${cellClass}`}
                      >
                        {sym}
                      </div>
                      <span className="mt-1 font-mono text-[10px] text-slate-400">
                        [{idx}]
                      </span>
                    </div>
                  );
                })}

                {/* Marcador de fin de cinta */}
                <div className="flex flex-col items-center">
                  <div className="mb-1 flex h-5 items-center justify-center">
                    {headPosition >= result.input.length && (
                      <span
                        className={`rounded px-1.5 py-0.5 text-[10px] font-bold text-white shadow-xs ${
                          isFinalStep
                            ? result.accepted
                              ? 'bg-emerald-600'
                              : 'bg-rose-600'
                            : 'bg-indigo-600'
                        }`}
                      >
                        ▼ Fin
                      </span>
                    )}
                  </div>
                  <div
                    className={`flex h-12 min-w-12 items-center justify-center rounded-xl border-2 border-dashed px-3 font-mono text-base font-bold transition-all ${
                      headPosition >= result.input.length
                        ? 'border-indigo-400 bg-indigo-50/70 text-indigo-700'
                        : 'border-slate-300 bg-slate-50 text-slate-400'
                    }`}
                    title="Fin de cinta"
                  >
                    ⊣
                  </div>
                  <span className="mt-1 font-mono text-[10px] text-slate-400">
                    fin
                  </span>
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Unidad de control + Pila vertical animada */}
      <div
        className={`grid gap-4 ${
          compact ? 'grid-cols-1 sm:grid-cols-[minmax(0,1fr)_220px]' : 'lg:grid-cols-[minmax(0,1fr)_320px]'
        }`}
      >
        {/* Unidad de control */}
        <div className="flex flex-col justify-between space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-slate-900">
                Estado de control del PDA
              </h3>
              <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-medium text-slate-600">
                Criterio:{' '}
                {pda.acceptBy === 'EMPTY_STACK' ? 'Pila vacía' : 'Estado final'}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-5 rounded-xl border border-slate-200 bg-slate-50/80 p-4">
              {/* Círculo de estado actual */}
              <div
                className={`relative flex h-20 w-20 shrink-0 items-center justify-center rounded-full border-2 font-mono text-lg font-bold transition-all duration-200 ${
                  isFinalStep
                    ? result.accepted
                      ? 'border-emerald-600 bg-emerald-600 text-white ring-4 ring-emerald-200'
                      : 'border-rose-600 bg-rose-600 text-white ring-4 ring-rose-200'
                    : 'border-indigo-600 bg-indigo-600 text-white ring-4 ring-indigo-100'
                }`}
              >
                {isAcceptingState && (
                  <span className="pointer-events-none absolute inset-1.5 rounded-full border-2 border-white/80" />
                )}
                <span>{currentStep?.state ?? pda.start}</span>
              </div>

              <div className="min-w-0 flex-1 space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-semibold text-slate-500">
                    Operación de pila:
                  </span>
                  {opMeta ? (
                    <span
                      className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${opMeta.badgeClass}`}
                    >
                      {opMeta.label}
                    </span>
                  ) : (
                    <span className="rounded-full border border-slate-200 bg-white px-2.5 py-0.5 text-xs font-medium text-slate-500">
                      Configuración inicial
                    </span>
                  )}
                </div>

                <div>
                  <span className="text-xs font-semibold text-slate-500">
                    Transición aplicada:{' '}
                  </span>
                  <code className="rounded bg-white px-2 py-0.5 font-mono text-xs font-semibold text-slate-800 shadow-2xs">
                    {currentStep?.transition ?? 'Inicio (sin transición aún)'}
                  </code>
                </div>

                <p className="text-xs leading-relaxed text-slate-700">
                  {currentStep?.description}
                </p>
              </div>
            </div>

            {/* Estados del autómata */}
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="font-semibold text-slate-500">Estados Q:</span>
              {pda.states.map((st) => {
                const isCurr = st === currentStep?.state;
                const isAcc = pda.accepting.includes(st);
                return (
                  <span
                    key={st}
                    className={`rounded-lg border px-2.5 py-1 font-mono font-semibold transition ${
                      isCurr
                        ? 'border-indigo-600 bg-indigo-600 text-white'
                        : isAcc
                          ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                          : 'border-slate-200 bg-slate-50 text-slate-600'
                    }`}
                  >
                    {st}
                    {st === pda.start ? ' (ini)' : ''}
                    {isAcc ? ' ◎' : ''}
                  </span>
                );
              })}
            </div>
          </div>

          {/* Tabla colapsable de reglas δ del PDA */}
          <div className="border-t border-slate-200 pt-3">
            <button
              type="button"
              onClick={() => setShowRules((prev) => !prev)}
              className="text-xs font-semibold text-indigo-600 hover:text-indigo-800"
            >
              {showRules
                ? `▾ Ocultar transiciones del PDA (${pda.transitions.length})`
                : `▸ Ver transiciones del PDA (${pda.transitions.length})`}
            </button>

            {showRules && (
              <div className="mt-2.5 max-h-44 space-y-1 overflow-y-auto rounded-xl border border-slate-200 bg-slate-50 p-2.5 font-mono text-[11px]">
                {pda.transitions.map((t, idx) => {
                  const pushStr =
                    t.push.length === 0 ? 'ε' : [...t.push].reverse().join('');
                  const ruleText = `δ(${t.from}, ${t.input ?? 'ε'}, ${t.pop ?? 'ε'}) = (${t.to}, ${pushStr})`;
                  const isRuleActive = currentStep?.transition === ruleText;
                  return (
                    <div
                      key={`${ruleText}-${idx}`}
                      className={`rounded-md px-2 py-1 ${
                        isRuleActive
                          ? 'bg-indigo-600 font-semibold text-white'
                          : 'text-slate-700'
                      }`}
                    >
                      {ruleText}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Pila vertical animada */}
        <div className="flex flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Pila (LIFO)</h3>
              <p className="text-xs text-slate-500">
                Fondo: <code className="font-mono">{pda.initialStack}</code> ·
                Altura: <strong className="text-slate-700">{stack.length}</strong>
              </p>
            </div>
            <span className="rounded-full bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-semibold text-slate-600">
              Tope ↑
            </span>
          </div>

          {isStackUnderflowFailure && (
            <div className="mt-3 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
              <strong>Subdesbordamiento:</strong> se intentó desapilar pero solo
              queda el fondo <code className="font-mono">{pda.initialStack}</code>.
            </div>
          )}

          {isStackNotEmptyFailure && (
            <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
              <strong>Pila residual:</strong> quedaron símbolos sin cerrar al
              finalizar la entrada.
            </div>
          )}

          {/* Elemento saliente animado en pop/replace */}
          <div className="mt-3 flex min-h-8 items-center justify-center">
            {stackDiff.poppedSymbols.length > 0 ? (
              <div
                key={`pop-${stepIndex}`}
                className="animate-pda-pop inline-flex items-center gap-1.5 rounded-lg border border-dashed border-rose-400 bg-rose-50 px-3 py-1 font-mono text-xs font-bold text-rose-700"
              >
                <span>↑ POP:</span>
                <span>{[...stackDiff.poppedSymbols].reverse().join(' ')}</span>
              </div>
            ) : currentStep?.stackOperation === 'push' ? (
              <div
                key={`push-hint-${stepIndex}`}
                className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700"
              >
                ↓ PUSH en el tope
              </div>
            ) : currentStep?.stackOperation === 'noop' ? (
              <div className="text-[11px] text-slate-400">
                Sin cambios en la pila (noop)
              </div>
            ) : null}
          </div>

          {/* Contenedor vertical abierto por arriba */}
          <div className="mt-1 flex min-h-[210px] flex-1 flex-col justify-end rounded-b-xl border border-t-0 border-slate-300 bg-slate-50/90 p-3">
            {stackTopToBottom.length === 0 ? (
              <div className="py-8 text-center font-mono text-xs text-slate-400">
                [ Pila vacía ]
              </div>
            ) : (
              <div className="space-y-1.5">
                {stackTopToBottom.map(({ symbol, index }) => {
                  const isTop = index === stack.length - 1;
                  const isBottom =
                    index === 0 && symbol === pda.initialStack;
                  const isNewlyPushed = stackDiff.pushedIndices.has(index);
                  const isResidualError = isStackNotEmptyFailure && !isBottom;

                  let itemClass =
                    'border-slate-300 bg-white text-slate-800';
                  let animClass = '';

                  if (isResidualError) {
                    itemClass =
                      'border-amber-400 bg-amber-50 text-amber-900 ring-1 ring-amber-200';
                  } else if (isNewlyPushed && stackDiff.operation === 'push') {
                    itemClass =
                      'border-emerald-500 bg-emerald-50 text-emerald-900 shadow-xs';
                    animClass = 'animate-pda-push';
                  } else if (
                    isNewlyPushed &&
                    stackDiff.operation === 'replace'
                  ) {
                    itemClass =
                      'border-amber-500 bg-amber-50 text-amber-900 shadow-xs';
                    animClass = 'animate-pda-replace';
                  } else if (isBottom) {
                    itemClass =
                      'border-slate-300 bg-slate-200/80 text-slate-700';
                  }

                  return (
                    <div
                      key={`${stepIndex}-${index}-${symbol}`}
                      className={`flex items-center justify-between rounded-lg border-2 px-3 py-2 font-mono text-sm font-bold transition-all ${itemClass} ${animClass}`}
                    >
                      <span>{symbol}</span>
                      <div className="flex items-center gap-1.5 font-sans text-[10px] font-semibold uppercase tracking-wide">
                        {isTop && (
                          <span className="rounded bg-indigo-100 px-1.5 py-0.5 text-indigo-700">
                            Tope
                          </span>
                        )}
                        {isBottom && (
                          <span className="rounded bg-slate-300/70 px-1.5 py-0.5 text-slate-700">
                            Fondo
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
