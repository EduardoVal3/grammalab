import type { DiagnosticResult } from '@grammalab/formal-engine';
import {
  AlertPinIcon,
  ArrowRightIcon,
  CheckSealIcon,
} from '../../components/ui/PaperIcons';
import {
  formatFormalNotation,
  formatStateLabel,
} from '../simulator/simulatorEngine';

interface DiagnosticSheetProps {
  diagnostic: DiagnosticResult;
  onApplyInput?: (nextInput: string) => void;
  onOpenInSimulator?: (nextInput: string) => void;
  compact?: boolean;
}

const HALT_LABELS: Record<DiagnosticResult['halt'], string> = {
  ACCEPTED: 'Cadena aceptada',
  INVALID_SYMBOL: 'Símbolo fuera del alfabeto',
  NO_TRANSITION: 'Sin transición disponible',
  NON_ACCEPTING_STATE: 'Estado final no aceptador',
  STACK_UNDERFLOW: 'Cierre sin apertura en la pila',
  STACK_NOT_EMPTY: 'Símbolos sin cerrar en la pila',
  NOT_DERIVABLE: 'No derivable por la gramática',
  MAX_STEPS: 'Límite de pasos alcanzado',
};

export default function DiagnosticSheet({
  diagnostic,
  onApplyInput,
  onOpenInSimulator,
  compact = false,
}: DiagnosticSheetProps) {
  const symbols = diagnostic.input;
  const failIdx = diagnostic.failureIndex;
  const residual = diagnostic.residualStack ?? [];
  const failedAtEnd = !diagnostic.accepted && failIdx !== null && failIdx >= symbols.length;

  return (
    <div className={compact ? 'space-y-3' : 'space-y-4'}>
      {/* Verdict Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--kraft-rule)] pb-3">
        <span
          className={`inline-flex items-center gap-1.5 rounded-[1px] border px-2.5 py-1 text-xs font-bold ${
            diagnostic.accepted
              ? 'border-[var(--forest-accept)]/55 bg-[var(--forest-tint)] text-[var(--forest-accept)]'
              : 'border-[var(--crimson-fold)]/60 bg-[var(--crimson-tint)] text-[var(--crimson-deep)]'
          }`}
        >
          {diagnostic.accepted ? (
            <CheckSealIcon className="h-3.5 w-3.5" />
          ) : (
            <AlertPinIcon className="h-3.5 w-3.5" />
          )}
          <span>{HALT_LABELS[diagnostic.halt]}</span>
        </span>

        {diagnostic.failureState && !diagnostic.accepted && (
          <span className="type-mono text-xs font-bold text-[var(--ink-muted)]">
            Estado: {formatStateLabel(diagnostic.failureState)}
          </span>
        )}
      </div>

      {/* Exact Input Failure Ribbon */}
      <div>
        <span className="block text-xs font-bold text-[var(--ink-muted)]">
          {diagnostic.accepted ? 'Cadena evaluada' : 'Punto exacto del fallo'}
        </span>
        <div
          className="mt-2 flex flex-wrap items-center gap-1"
          aria-label={`Cadena evaluada: ${diagnostic.inputText || 'ε'}`}
        >
          {symbols.length === 0 ? (
            <span
              className={`type-mono inline-flex h-8 min-w-[2.25rem] items-center justify-center rounded-[1px] border px-2 text-sm font-bold ${
                diagnostic.accepted
                  ? 'border-[var(--forest-accept)]/50 bg-[var(--forest-tint)] text-[var(--forest-accept)]'
                  : 'border-[var(--crimson-fold)] bg-[var(--crimson-fold)] text-[var(--pulp-bright)]'
              }`}
            >
              ε
            </span>
          ) : (
            symbols.map((sym, idx) => {
              const isFault = !diagnostic.accepted && failIdx === idx;
              return (
                <div key={`${sym}-${idx}`} className="flex flex-col items-center">
                  <span
                    className={`type-mono inline-flex h-8 min-w-[2rem] items-center justify-center rounded-[1px] border px-1.5 text-sm font-bold ${
                      isFault
                        ? 'border-[var(--crimson-deep)] bg-[var(--crimson-fold)] text-[var(--pulp-bright)] shadow-[var(--shadow-crimson)]'
                        : diagnostic.accepted
                          ? 'border-[var(--forest-accept)]/45 bg-[var(--forest-tint)]/75 text-[var(--forest-accept)]'
                          : 'border-[var(--kraft-seam)]/45 bg-[var(--pulp-bright)] text-[var(--ink-charcoal)]'
                    }`}
                  >
                    {sym}
                  </span>
                  <span className="type-mono mt-0.5 text-xs text-[var(--ink-muted)]">
                    {idx}
                  </span>
                </div>
              );
            })
          )}

          {failedAtEnd && (
            <div className="flex flex-col items-center">
              <span
                title="Fin de entrada"
                className="type-mono inline-flex h-8 min-w-[2rem] items-center justify-center rounded-[1px] border border-[var(--crimson-deep)] bg-[var(--crimson-fold)] px-1.5 text-sm font-bold text-[var(--pulp-bright)] shadow-[var(--shadow-crimson)]"
              >
                ⊣
              </span>
              <span className="type-mono mt-0.5 text-xs font-bold text-[var(--crimson-deep)]">
                fin
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Clear Natural Spanish Summary */}
      <p className="m-0 text-sm font-medium leading-relaxed text-[var(--ink-charcoal)]">
        {residual.length > 0 && diagnostic.halt === 'STACK_NOT_EMPTY'
          ? `Al terminar de leer la cadena quedaron ${residual.length} símbolo${
              residual.length === 1 ? '' : 's'
            } sin cerrar en la pila.`
          : formatFormalNotation(diagnostic.summary)}
      </p>

      {/* Residual PDA Stack Chips */}
      {residual.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 border-t border-[var(--kraft-rule)] pt-3">
          <span className="text-xs font-bold text-[var(--ink-muted)]">
            Pila residual:
          </span>
          {residual.map((sym, idx) => (
            <span
              key={`${sym}-${idx}`}
              className="type-mono inline-flex h-7 min-w-[1.75rem] items-center justify-center rounded-[1px] border border-[var(--crimson-fold)]/55 bg-[var(--crimson-tint)] px-2 text-xs font-bold text-[var(--crimson-deep)]"
            >
              {sym}
            </span>
          ))}
        </div>
      )}

      {/* Additional Pedagogical Details */}
      {!compact && diagnostic.details.length > 0 && (
        <ul className="m-0 space-y-1.5 border-t border-[var(--kraft-rule)] pl-4 pt-3 text-xs leading-relaxed text-[var(--ink-muted)] list-disc">
          {diagnostic.details.map((detail, idx) => (
            <li key={idx}>{formatFormalNotation(detail)}</li>
          ))}
        </ul>
      )}

      {/* Minimal Valid Correction Action */}
      {!diagnostic.accepted && diagnostic.minimalCorrection && (
        <div className="rounded-[1px] border border-[var(--forest-accept)]/50 bg-[var(--forest-tint)] p-3.5 text-xs text-[var(--forest-accept)]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className="block font-bold">Corrección mínima válida</span>
              <p className="mt-1 mb-0 text-[var(--ink-charcoal)]">
                <strong className="type-mono text-sm text-[var(--forest-accept)]">
                  {diagnostic.minimalCorrection.text || 'ε'}
                </strong>{' '}
                · {diagnostic.minimalCorrection.explanation}
              </p>
            </div>
            {(onApplyInput || onOpenInSimulator) && (
              <button
                type="button"
                onClick={() => {
                  const corrected = diagnostic.minimalCorrection!.text;
                  if (onApplyInput) onApplyInput(corrected);
                  else if (onOpenInSimulator) onOpenInSimulator(corrected);
                }}
                className="surface-crimson inline-flex cursor-pointer items-center gap-1.5 rounded-[1px] px-3 py-1.5 text-xs font-bold hover:brightness-105"
              >
                <span>Probar cadena corregida</span>
                <ArrowRightIcon className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>
      )}

      {/* Contrasting Witness / Counterexample */}
      {diagnostic.counterexample && (
        <div className="border-t border-[var(--kraft-rule)] pt-3 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-bold text-[var(--ink-charcoal)]">
              {diagnostic.counterexample.accepted
                ? 'Ejemplo válido del lenguaje'
                : 'Contraejemplo fuera del lenguaje'}
            </span>
            {onApplyInput && (
              <button
                type="button"
                onClick={() => onApplyInput(diagnostic.counterexample!.text)}
                className="cursor-pointer font-bold text-[var(--crimson-deep)] underline hover:text-[var(--crimson-fold)]"
              >
                Probar «{diagnostic.counterexample.text || 'ε'}»
              </button>
            )}
          </div>
          <p className="mt-1 mb-0 leading-relaxed text-[var(--ink-muted)]">
            <span className="type-mono font-bold text-[var(--ink-charcoal)]">
              {diagnostic.counterexample.text || 'ε'}
            </span>{' '}
            — {formatFormalNotation(diagnostic.counterexample.reason)}
          </p>
        </div>
      )}
    </div>
  );
}
