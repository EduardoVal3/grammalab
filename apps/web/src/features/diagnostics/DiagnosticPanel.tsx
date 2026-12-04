import { useNavigate } from 'react-router-dom';
import type { DiagnosticResult } from '@grammalab/formal-engine';
import type { StoredGrammarDefinition } from '../grammars/types';
import { HALT_REASON_LABELS } from '../simulator/simulatorEngine';
import {
  buildCorrectionSimulatorState,
  formatDisplayInput,
  getFailureHighlightInfo,
} from './diagnosticHelpers';

export interface DiagnosticPanelProps {
  diagnostic: DiagnosticResult;
  grammar?: StoredGrammarDefinition;
  grammarId?: string;
  grammarTitle?: string;
  grammarDescription?: string | null;
  /** Si se provee (ej. dentro del Simulador), carga la cadena corregida directamente sin salir de la vista. */
  onTryCorrection?: (correctedInput: string) => void;
  /** Si se provee, permite cargar también el contraejemplo/testigo en la vista actual. */
  onTryInput?: (input: string) => void;
  /** Muestra un enlace adicional "Abrir en Simulador" con la cadena actual o corregida. */
  showOpenInSimulator?: boolean;
  /** Diseño compacto pensado para tarjetas comparativas o retroalimentación de ejercicios. */
  compact?: boolean;
  title?: string;
}

const ENGINE_LABELS = {
  DFA: 'AFD',
  PDA: 'PDA',
  CYK: 'CYK',
} as const;

export default function DiagnosticPanel({
  diagnostic,
  grammar,
  grammarId,
  grammarTitle,
  grammarDescription,
  onTryCorrection,
  onTryInput,
  showOpenInSimulator = false,
  compact = false,
  title,
}: DiagnosticPanelProps) {
  const navigate = useNavigate();
  const highlight = getFailureHighlightInfo(diagnostic);

  const filteredDetails = diagnostic.details.filter(
    (detail) =>
      !diagnostic.minimalCorrection ||
      detail !== diagnostic.minimalCorrection.explanation
  );

  const hasResidualStack =
    Array.isArray(diagnostic.residualStack) &&
    diagnostic.residualStack.length > 0;

  function openInSimulator(input: string) {
    const state = buildCorrectionSimulatorState({
      grammarId,
      grammar,
      title: grammarTitle,
      description: grammarDescription,
      input,
      engine: diagnostic.engine,
    });
    navigate('/simulador', { state });
  }

  function handleTryCorrection() {
    if (!diagnostic.minimalCorrection) return;
    const corrected = diagnostic.minimalCorrection.text;
    if (onTryCorrection) {
      onTryCorrection(corrected);
      return;
    }
    openInSimulator(corrected);
  }

  function handleTryCounterexample() {
    if (!diagnostic.counterexample) return;
    const witness = diagnostic.counterexample.text;
    if (onTryInput) {
      onTryInput(witness);
      return;
    }
    openInSimulator(witness);
  }

  const containerTone = diagnostic.accepted
    ? 'border-emerald-200 bg-white'
    : 'border-rose-200 bg-white';

  const headerTone = diagnostic.accepted
    ? 'border-emerald-100 bg-emerald-50/70'
    : 'border-rose-100 bg-rose-50/70';

  return (
    <section
      aria-label={title ?? 'Panel de diagnóstico formal'}
      className={`overflow-hidden rounded-2xl border shadow-sm ${containerTone}`}
    >
      {/* Encabezado */}
      <div
        className={`flex flex-wrap items-center justify-between gap-2 border-b px-4 py-3 ${headerTone}`}
      >
        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`rounded-full px-2.5 py-0.5 text-[11px] font-extrabold uppercase tracking-wide text-white ${
              diagnostic.accepted ? 'bg-emerald-600' : 'bg-rose-600'
            }`}
          >
            {diagnostic.accepted ? '✓ Diagnóstico válido' : '✕ Diagnóstico de rechazo'}
          </span>
          <h3 className="text-sm font-bold text-slate-900">
            {title ?? HALT_REASON_LABELS[diagnostic.halt]}
          </h3>
          <span className="rounded-md border border-slate-200 bg-white px-2 py-0.5 font-mono text-[11px] font-semibold text-slate-600">
            {ENGINE_LABELS[diagnostic.engine]}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!diagnostic.accepted && (
            <span className="rounded-full border border-rose-200 bg-white px-2.5 py-0.5 font-mono text-[11px] font-semibold text-rose-700">
              {highlight.positionLabel}
            </span>
          )}
          {showOpenInSimulator && (grammar || grammarId) && (
            <button
              type="button"
              onClick={() => openInSimulator(diagnostic.inputText)}
              className="rounded-lg border border-indigo-200 bg-white px-2.5 py-1 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-50"
            >
              Ver en Simulador →
            </button>
          )}
        </div>
      </div>

      <div className={`space-y-4 ${compact ? 'p-4' : 'p-5'}`}>
        {/* Resumen determinista y chips de causa exacta */}
        <div className="space-y-2.5">
          <p className="text-sm font-medium leading-relaxed text-slate-800">
            {diagnostic.summary}
          </p>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            {diagnostic.failureState && (
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 font-mono font-semibold text-rose-800">
                <span className="font-sans text-[11px] font-medium text-rose-600">
                  Estado de fallo:
                </span>
                {diagnostic.failureState}
              </span>
            )}

            {diagnostic.halt === 'NO_TRANSITION' && diagnostic.failureSymbol && (
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1 font-mono font-semibold text-amber-900">
                <span className="font-sans text-[11px] font-medium text-amber-700">
                  Transición faltante:
                </span>
                δ({diagnostic.failureState ?? '?'}, {diagnostic.failureSymbol}) = ∅
              </span>
            )}

            {diagnostic.halt === 'INVALID_SYMBOL' && diagnostic.failureSymbol && (
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 font-mono font-semibold text-rose-800">
                Símbolo «{diagnostic.failureSymbol}» ∉ Σ
              </span>
            )}

            {diagnostic.halt === 'STACK_UNDERFLOW' && (
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 font-semibold text-rose-800">
                Subdesbordamiento de pila (cierre sin apertura previa)
              </span>
            )}
          </div>
        </div>

        {/* Visualizador de índice y carácter exacto del fallo en la cadena */}
        {!diagnostic.accepted && (
          <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3.5">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold uppercase tracking-wide text-slate-500">
                Inspección exacta de la cadena
              </span>
              <span className="font-mono text-[11px] text-slate-500">
                w = {diagnostic.inputText === '' ? 'ε' : `"${diagnostic.inputText}"`}
              </span>
            </div>

            <div className="flex flex-wrap items-end gap-1.5">
              {diagnostic.input.length === 0 ? (
                <div className="flex flex-col items-center">
                  <span className="mb-1 rounded bg-rose-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
                    ✕ fallo
                  </span>
                  <div className="flex h-10 min-w-12 items-center justify-center rounded-lg border-2 border-rose-500 bg-rose-50 px-3 font-mono text-sm font-bold text-rose-800 ring-2 ring-rose-200">
                    ε
                  </div>
                  <span className="mt-1 font-mono text-[10px] text-slate-400">
                    vacía
                  </span>
                </div>
              ) : (
                <>
                  {diagnostic.input.map((sym, idx) => {
                    const isFailed =
                      highlight.kind === 'symbol' && highlight.failedIndex === idx;
                    const isBeforeFail =
                      highlight.kind === 'symbol' &&
                      highlight.failedIndex !== null &&
                      idx < highlight.failedIndex;
                    const isWholeFail = highlight.kind === 'whole';

                    let cellClass = 'border-slate-300 bg-white text-slate-800';
                    if (isFailed) {
                      cellClass =
                        'border-rose-500 bg-rose-600 text-white ring-4 ring-rose-200 scale-105';
                    } else if (isWholeFail) {
                      cellClass =
                        'border-rose-300 bg-rose-50 text-rose-900';
                    } else if (isBeforeFail) {
                      cellClass =
                        'border-emerald-200 bg-emerald-50/70 text-emerald-900';
                    }

                    return (
                      <div
                        key={`${sym}-${idx}`}
                        className="flex flex-col items-center"
                      >
                        <div className="mb-1 flex h-4 items-center">
                          {isFailed && (
                            <span className="rounded bg-rose-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
                              ✕ aquí
                            </span>
                          )}
                        </div>
                        <div
                          className={`flex h-10 min-w-10 items-center justify-center rounded-lg border-2 px-2.5 font-mono text-sm font-bold transition-all ${cellClass}`}
                        >
                          {sym}
                        </div>
                        <span
                          className={`mt-1 font-mono text-[10px] ${
                            isFailed
                              ? 'font-bold text-rose-700'
                              : 'text-slate-400'
                          }`}
                        >
                          [{idx}]
                        </span>
                      </div>
                    );
                  })}

                  {/* Marcador de fin de entrada cuando el error ocurre al terminar la cinta */}
                  <div className="flex flex-col items-center">
                    <div className="mb-1 flex h-4 items-center">
                      {highlight.kind === 'eof' && (
                        <span className="rounded bg-rose-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
                          ✕ fin
                        </span>
                      )}
                    </div>
                    <div
                      className={`flex h-10 min-w-10 items-center justify-center rounded-lg border-2 border-dashed px-2.5 font-mono text-sm font-bold ${
                        highlight.kind === 'eof'
                          ? 'border-rose-500 bg-rose-50 text-rose-800 ring-4 ring-rose-200'
                          : 'border-slate-300 bg-white text-slate-400'
                      }`}
                      title="Fin de entrada"
                    >
                      ⊣
                    </div>
                    <span
                      className={`mt-1 font-mono text-[10px] ${
                        highlight.kind === 'eof'
                          ? 'font-bold text-rose-700'
                          : 'text-slate-400'
                      }`}
                    >
                      [{diagnostic.input.length}]
                    </span>
                  </div>
                </>
              )}
            </div>
          </div>
        )}

        {/* Pila residual del PDA (cuando quedaron símbolos sin desapilar) */}
        {hasResidualStack && diagnostic.residualStack && (
          <div className="rounded-xl border border-amber-200 bg-amber-50/80 p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold uppercase tracking-wide text-amber-900">
                Pila residual sin cerrar ({diagnostic.residualStack.length} símbolo
                {diagnostic.residualStack.length === 1 ? '' : 's'})
              </span>
              <span className="font-mono text-[11px] font-semibold text-amber-800">
                Fondo → Tope
              </span>
            </div>
            <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
              <span className="rounded-md border border-slate-300 bg-slate-200/80 px-2 py-1 font-mono text-xs font-bold text-slate-600">
                Z (fondo)
              </span>
              {diagnostic.residualStack.map((sym, idx) => (
                <span
                  key={`${sym}-${idx}`}
                  className="rounded-md border-2 border-amber-400 bg-white px-2.5 py-1 font-mono text-xs font-bold text-amber-900 shadow-2xs"
                >
                  {sym}
                </span>
              ))}
              <span className="ml-1 text-xs font-medium text-amber-900">
                ← pendiente(s) de desapilar
              </span>
            </div>
          </div>
        )}

        {/* Detalles pedagógicos del motor */}
        {filteredDetails.length > 0 && (
          <ul className="space-y-1 text-xs leading-relaxed text-slate-600">
            {filteredDetails.map((detail, idx) => (
              <li key={`${detail}-${idx}`} className="flex items-start gap-2">
                <span
                  className={`mt-1 h-1.5 w-1.5 shrink-0 rounded-full ${
                    diagnostic.accepted ? 'bg-emerald-500' : 'bg-rose-500'
                  }`}
                />
                <span>{detail}</span>
              </li>
            ))}
          </ul>
        )}

        {/* Tarjetas de acción: Corrección mínima sugerida + Contraejemplo / Testigo */}
        {(diagnostic.minimalCorrection || diagnostic.counterexample) && (
          <div
            className={`grid gap-3 ${
              diagnostic.minimalCorrection &&
              diagnostic.counterexample &&
              !compact
                ? 'md:grid-cols-2'
                : 'grid-cols-1'
            }`}
          >
            {diagnostic.minimalCorrection && (
              <div className="flex flex-col justify-between gap-3 rounded-xl border border-indigo-200 bg-indigo-50/70 p-3.5">
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] font-bold uppercase tracking-wide text-indigo-800">
                      Corrección mínima sugerida
                    </span>
                    <span className="rounded-full bg-white px-2 py-0.5 font-mono text-[11px] font-semibold text-indigo-700">
                      {diagnostic.minimalCorrection.distance === 1
                        ? '1 cambio'
                        : `${diagnostic.minimalCorrection.distance} cambios`}
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs text-slate-500 line-through">
                      {formatDisplayInput(diagnostic.inputText)}
                    </span>
                    <span className="text-xs font-bold text-indigo-600">→</span>
                    <code className="rounded-lg border border-indigo-300 bg-white px-2.5 py-0.5 font-mono text-sm font-bold text-emerald-700">
                      {formatDisplayInput(diagnostic.minimalCorrection.text)}
                    </code>
                  </div>

                  <p className="text-xs leading-relaxed text-slate-700">
                    {diagnostic.minimalCorrection.explanation}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleTryCorrection}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white shadow-2xs transition hover:bg-indigo-700"
                  >
                    Probar cadena corregida
                  </button>
                  {onTryCorrection && showOpenInSimulator && (grammar || grammarId) && (
                    <button
                      type="button"
                      onClick={() =>
                        openInSimulator(diagnostic.minimalCorrection!.text)
                      }
                      className="rounded-lg border border-indigo-200 bg-white px-3 py-2 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-50"
                    >
                      Abrir en Simulador →
                    </button>
                  )}
                </div>
              </div>
            )}

            {diagnostic.counterexample && (
              <div className="flex flex-col justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] font-bold uppercase tracking-wide text-slate-600">
                      {diagnostic.counterexample.accepted
                        ? 'Testigo válido en L(G)'
                        : 'Contraejemplo fuera de L(G)'}
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 font-mono text-[11px] font-semibold ${
                        diagnostic.counterexample.accepted
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-rose-100 text-rose-800'
                      }`}
                    >
                      {diagnostic.counterexample.accepted ? '∈ L(G)' : '∉ L(G)'}
                    </span>
                  </div>

                  <div>
                    <code className="rounded-lg border border-slate-300 bg-white px-2.5 py-0.5 font-mono text-sm font-bold text-slate-900">
                      {formatDisplayInput(diagnostic.counterexample.text)}
                    </code>
                  </div>

                  <p className="text-xs leading-relaxed text-slate-600">
                    {diagnostic.counterexample.reason}
                  </p>
                </div>

                <div>
                  <button
                    type="button"
                    onClick={handleTryCounterexample}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100"
                  >
                    {diagnostic.counterexample.accepted
                      ? 'Probar testigo válido'
                      : 'Probar contraejemplo'}
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
