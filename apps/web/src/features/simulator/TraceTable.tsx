import { useEffect, useRef } from 'react';
import type { SimulationEngine, SimulationStep } from '@grammalab/formal-engine';
import { STACK_OPERATION_META } from './simulatorEngine';

interface TraceTableProps {
  engine: SimulationEngine;
  input: string[];
  steps: SimulationStep[];
  activeStepIndex: number;
  accepted: boolean;
  onSelectStep: (stepIndex: number) => void;
}

function formatInputProgress(input: string[], position: number, engine: SimulationEngine) {
  if (input.length === 0) {
    return <span className="text-slate-400">ε</span>;
  }
  if (engine === 'CYK') {
    const label = input.join('');
    return (
      <span className="text-slate-700">
        {label}{' '}
        <span className="text-[11px] text-slate-400">
          (subcadenas ≤ {position})
        </span>
      </span>
    );
  }
  const consumed = input.slice(0, position).join('');
  const remaining = input.slice(position).join('');
  return (
    <span className="font-mono">
      <span className="text-slate-400">{consumed}</span>
      <span className="mx-0.5 font-bold text-indigo-500">·</span>
      <span className="font-semibold text-slate-900">{remaining || 'ε'}</span>
    </span>
  );
}

export default function TraceTable({
  engine,
  input,
  steps,
  activeStepIndex,
  accepted,
  onSelectStep,
}: TraceTableProps) {
  const activeRowRef = useRef<HTMLTableRowElement | null>(null);
  const showStack = engine === 'PDA';

  useEffect(() => {
    activeRowRef.current?.scrollIntoView({
      block: 'nearest',
      behavior: 'smooth',
    });
  }, [activeStepIndex]);

  return (
    <section className="rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-5 py-3.5">
        <div>
          <h3 className="text-sm font-bold text-slate-900">
            Tabla de configuraciones instantáneas (traza)
          </h3>
          <p className="text-xs text-slate-500">
            Haz clic en cualquier fila para saltar a ese paso exacto.
          </p>
        </div>
        <span className="rounded-full bg-slate-100 px-2.5 py-0.5 font-mono text-xs font-semibold text-slate-600">
          {steps.length} configuración(es)
        </span>
      </div>

      <div className="max-h-80 overflow-auto">
        <table className="w-full border-collapse text-left text-xs">
          <thead className="sticky top-0 z-10 bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
            <tr className="border-b border-slate-200">
              <th className="px-4 py-2.5">#</th>
              <th className="px-4 py-2.5">Estado</th>
              <th className="px-4 py-2.5">Entrada</th>
              <th className="px-4 py-2.5">Símbolo</th>
              {showStack && <th className="px-4 py-2.5">Pila (fondo → tope)</th>}
              {showStack && <th className="px-4 py-2.5">Op.</th>}
              <th className="px-4 py-2.5">Transición</th>
              <th className="px-4 py-2.5">Descripción</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {steps.map((step, idx) => {
              const isActive = idx === activeStepIndex;
              const isFinal = idx === steps.length - 1;
              const opMeta = step.stackOperation
                ? STACK_OPERATION_META[step.stackOperation]
                : null;

              let rowClass =
                'cursor-pointer transition hover:bg-slate-50 text-slate-700';
              if (isActive) {
                rowClass = isFinal
                  ? accepted
                    ? 'cursor-pointer bg-emerald-50 text-emerald-950 font-medium'
                    : 'cursor-pointer bg-rose-50 text-rose-950 font-medium'
                  : 'cursor-pointer bg-indigo-50 text-indigo-950 font-medium';
              }

              return (
                <tr
                  key={`${step.step}-${idx}`}
                  ref={isActive ? activeRowRef : null}
                  onClick={() => onSelectStep(idx)}
                  aria-current={isActive ? 'step' : undefined}
                  className={rowClass}
                >
                  <td className="whitespace-nowrap px-4 py-2.5 font-mono font-semibold">
                    {isActive && (
                      <span
                        className={`mr-1.5 inline-block h-2 w-2 rounded-full ${
                          isFinal
                            ? accepted
                              ? 'bg-emerald-500'
                              : 'bg-rose-500'
                            : 'bg-indigo-600'
                        }`}
                      />
                    )}
                    {step.step}
                  </td>
                  <td className="whitespace-nowrap px-4 py-2.5 font-mono font-bold">
                    {step.state}
                  </td>
                  <td className="whitespace-nowrap px-4 py-2.5">
                    {formatInputProgress(input, step.position, engine)}
                  </td>
                  <td className="whitespace-nowrap px-4 py-2.5 font-mono">
                    {step.symbol !== null ? (
                      <span className="rounded bg-slate-100 px-1.5 py-0.5 font-semibold text-slate-800">
                        {step.symbol}
                      </span>
                    ) : (
                      <span className="text-slate-400">
                        {step.step === 0 ? '—' : 'ε'}
                      </span>
                    )}
                  </td>
                  {showStack && (
                    <td className="whitespace-nowrap px-4 py-2.5 font-mono">
                      {step.stack && step.stack.length > 0 ? (
                        <span>
                          [{step.stack.join(' ')}]
                        </span>
                      ) : (
                        <span className="text-slate-400">[vacía]</span>
                      )}
                    </td>
                  )}
                  {showStack && (
                    <td className="whitespace-nowrap px-4 py-2.5">
                      {opMeta ? (
                        <span
                          className={`inline-block rounded-full border px-2 py-0.5 text-[10px] font-semibold ${opMeta.badgeClass}`}
                        >
                          {opMeta.shortLabel}
                        </span>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                  )}
                  <td className="whitespace-nowrap px-4 py-2.5 font-mono text-[11px] text-slate-600">
                    {step.transition ?? '—'}
                  </td>
                  <td className="min-w-[220px] px-4 py-2.5 leading-relaxed">
                    {step.description}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
