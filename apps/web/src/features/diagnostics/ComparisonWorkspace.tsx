import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import DfaFlowView from '../simulator/DfaFlowView';
import PdaVisualizer from '../simulator/PdaVisualizer';
import { HALT_REASON_LABELS } from '../simulator/simulatorEngine';
import DiagnosticPanel from './DiagnosticPanel';
import {
  CANONICAL_L1_RECORD,
  CANONICAL_L2_RECORD,
  buildComparisonSnapshot,
  buildCorrectionSimulatorState,
  formatDisplayInput,
} from './diagnosticHelpers';

interface ComparisonPreset {
  id: string;
  label: string;
  description: string;
  l1: string;
  l2: string;
}

const COMPARISON_PRESETS: ComparisonPreset[] = [
  {
    id: 'valid',
    label: 'Aceptadas: aab vs (())',
    description: 'Ambos modelos aceptan: q2 en AFD y pila vacía en PDA.',
    l1: 'aab',
    l2: '(())',
  },
  {
    id: 'reject-end',
    label: 'Rechazo al final: aba vs (()',
    description: 'AFD queda en estado no aceptador q1; PDA deja "(" residual en pila.',
    l1: 'aba',
    l2: '(()',
  },
  {
    id: 'underflow',
    label: 'Error de cierre: abb vs ())',
    description: 'AFD regresa a q0; PDA detecta subdesbordamiento en índice 2.',
    l1: 'abb',
    l2: '())',
  },
  {
    id: 'scaling',
    label: 'Memoria vs longitud: aaaaab vs (((())))',
    description: 'El AFD sigue usando 3 estados fijos; la pila del PDA crece hasta 4.',
    l1: 'aaaaab',
    l2: '(((())))',
  },
];

const L1_CHIPS = [
  { label: 'aab', value: 'aab', valid: true },
  { label: 'aba', value: 'aba', valid: false },
  { label: 'ab', value: 'ab', valid: true },
  { label: 'aaaaab', value: 'aaaaab', valid: true },
  { label: 'ε', value: '', valid: false },
];

const L2_CHIPS = [
  { label: '(())', value: '(())', valid: true },
  { label: '(((())))', value: '(((())))', valid: true },
  { label: '(()', value: '(()', valid: false },
  { label: '())', value: '())', valid: false },
  { label: '()()', value: '()()', valid: false },
  { label: 'ε', value: '', valid: true },
];

export default function ComparisonWorkspace() {
  const navigate = useNavigate();

  const [l1Input, setL1Input] = useState('aba');
  const [l2Input, setL2Input] = useState('(()');

  const [l1Step, setL1Step] = useState(0);
  const [l2Step, setL2Step] = useState(0);
  const [isPlayingBoth, setIsPlayingBoth] = useState(false);

  const snapshot = useMemo(
    () => buildComparisonSnapshot(l1Input, l2Input),
    [l1Input, l2Input]
  );

  const l1MaxStep = snapshot.l1.simulation.ok
    ? Math.max(0, snapshot.l1.simulation.result.steps.length - 1)
    : 0;
  const l2MaxStep = snapshot.l2.simulation.ok
    ? Math.max(0, snapshot.l2.simulation.result.steps.length - 1)
    : 0;

  const safeL1Step = Math.min(l1Step, l1MaxStep);
  const safeL2Step = Math.min(l2Step, l2MaxStep);

  useEffect(() => {
    if (!isPlayingBoth) return;

    const timer = window.setInterval(() => {
      let nextDone = true;
      setL1Step((prev) => {
        if (prev < l1MaxStep) {
          nextDone = false;
          return prev + 1;
        }
        return prev;
      });
      setL2Step((prev) => {
        if (prev < l2MaxStep) {
          nextDone = false;
          return prev + 1;
        }
        return prev;
      });
      if (nextDone) {
        setIsPlayingBoth(false);
      }
    }, 780);

    return () => window.clearInterval(timer);
  }, [isPlayingBoth, l1MaxStep, l2MaxStep]);

  const l1CurrentStep =
    snapshot.l1.simulation.ok
      ? snapshot.l1.simulation.result.steps[safeL1Step]
      : undefined;
  const l2CurrentStep =
    snapshot.l2.simulation.ok
      ? snapshot.l2.simulation.result.steps[safeL2Step]
      : undefined;

  const l2InitialStack =
    snapshot.l2.simulation.ok && snapshot.l2.simulation.engine === 'PDA'
      ? snapshot.l2.simulation.pda.initialStack
      : 'Z';

  const l2CurrentStackDepth = l2CurrentStep?.stack
    ? Math.max(
        0,
        l2CurrentStep.stack[0] === l2InitialStack
          ? l2CurrentStep.stack.length - 1
          : l2CurrentStep.stack.length
      )
    : 0;

  function applyPreset(preset: ComparisonPreset) {
    setIsPlayingBoth(false);
    setL1Input(preset.l1);
    setL2Input(preset.l2);
    setL1Step(0);
    setL2Step(0);
  }

  function handleChangeL1(value: string) {
    setIsPlayingBoth(false);
    setL1Input(value);
    setL1Step(0);
  }

  function handleChangeL2(value: string) {
    setIsPlayingBoth(false);
    setL2Input(value);
    setL2Step(0);
  }

  function handleTogglePlayBoth() {
    if (isPlayingBoth) {
      setIsPlayingBoth(false);
      return;
    }
    if (safeL1Step >= l1MaxStep && safeL2Step >= l2MaxStep) {
      setL1Step(0);
      setL2Step(0);
    }
    setIsPlayingBoth(true);
  }

  function handleStepBoth(delta: number) {
    setIsPlayingBoth(false);
    setL1Step((prev) => Math.max(0, Math.min(l1MaxStep, prev + delta)));
    setL2Step((prev) => Math.max(0, Math.min(l2MaxStep, prev + delta)));
  }

  function handleResetBoth() {
    setIsPlayingBoth(false);
    setL1Step(0);
    setL2Step(0);
  }

  function handleJumpFinalBoth() {
    setIsPlayingBoth(false);
    setL1Step(l1MaxStep);
    setL2Step(l2MaxStep);
  }

  function openInFullSimulator(target: 'L1' | 'L2') {
    const record = target === 'L1' ? CANONICAL_L1_RECORD : CANONICAL_L2_RECORD;
    const input = target === 'L1' ? l1Input : l2Input;
    const engine = target === 'L1' ? 'DFA' : 'PDA';

    navigate('/simulador', {
      state: buildCorrectionSimulatorState({
        grammarId: record.id,
        grammar: record.definitionJson,
        title: record.title,
        description: record.description,
        input,
        engine,
      }),
    });
  }

  return (
    <div className="space-y-6">
      {/* Encabezado didáctico */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <span className="text-xs font-semibold uppercase tracking-widest text-indigo-600">
            Jerarquía de Chomsky · Caso Canónico Interactivo
          </span>
          <h1 className="mt-1 text-2xl font-bold text-slate-900 sm:text-3xl">
            Comparativa: L₁ (Regular · AFD) vs. L₂ (Libre de Contexto · PDA)
          </h1>
          <p className="mt-1 max-w-3xl text-sm text-slate-500">
            Ejecuta ambos modelos lado a lado para contrastar{' '}
            <strong className="text-slate-700">memoria finita fija (estados)</strong>{' '}
            frente a{' '}
            <strong className="text-slate-700">memoria dinámica de pila (LIFO)</strong>.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            to="/simulador"
            className="rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-2xs transition hover:bg-slate-50"
          >
            Simulador completo →
          </Link>
          <Link
            to="/ejercicios"
            className="rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white shadow-2xs transition hover:bg-indigo-700"
          >
            Practicar ejercicios →
          </Link>
        </div>
      </div>

      {/* Escenarios guiados y barra de control sincronizado */}
      <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-bold text-slate-900">
              Escenarios comparativos y control sincronizado
            </h2>
            <p className="text-xs text-slate-500">
              Elige un par de cadenas o avanza ambos autómatas al mismo ritmo.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={handleResetBoth}
              className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100"
            >
              ↺ Reiniciar ambos
            </button>
            <button
              type="button"
              onClick={() => handleStepBoth(-1)}
              disabled={safeL1Step === 0 && safeL2Step === 0}
              className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-45"
            >
              ← Anterior
            </button>
            <button
              type="button"
              onClick={handleTogglePlayBoth}
              className={`rounded-lg px-4 py-1.5 text-xs font-semibold text-white transition ${
                isPlayingBoth
                  ? 'bg-amber-600 hover:bg-amber-700'
                  : 'bg-indigo-600 hover:bg-indigo-700'
              }`}
            >
              {isPlayingBoth ? '⏸ Pausar ambos' : '▶ Reproducir ambos'}
            </button>
            <button
              type="button"
              onClick={() => handleStepBoth(1)}
              disabled={safeL1Step >= l1MaxStep && safeL2Step >= l2MaxStep}
              className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-45"
            >
              Siguiente →
            </button>
            <button
              type="button"
              onClick={handleJumpFinalBoth}
              disabled={safeL1Step >= l1MaxStep && safeL2Step >= l2MaxStep}
              className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-600 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-45"
            >
              Final ⇥
            </button>
          </div>
        </div>

        <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
          {COMPARISON_PRESETS.map((preset) => {
            const isSelected = l1Input === preset.l1 && l2Input === preset.l2;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => applyPreset(preset)}
                className={`rounded-xl border p-3 text-left transition ${
                  isSelected
                    ? 'border-indigo-500 bg-indigo-50/70 ring-2 ring-indigo-100'
                    : 'border-slate-200 bg-slate-50/60 hover:border-indigo-300 hover:bg-white'
                }`}
              >
                <div className="font-mono text-xs font-bold text-slate-900">
                  {preset.label}
                </div>
                <p className="mt-1 text-[11px] leading-snug text-slate-600">
                  {preset.description}
                </p>
              </button>
            );
          })}
        </div>
      </section>

      {/* Panel de contraste de memoria en tiempo real */}
      <section className="grid gap-4 md:grid-cols-2">
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/50 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="rounded-full bg-emerald-600 px-2.5 py-0.5 text-[11px] font-bold text-white">
              Tipo 3 · Memoria finita O(1)
            </span>
            <span className="font-mono text-xs font-semibold text-emerald-900">
              Estados totales: {snapshot.l1.fixedStatesCount} (constante)
            </span>
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-3 text-xs">
            <span className="rounded-lg border border-emerald-200 bg-white px-2.5 py-1 font-mono font-bold text-emerald-900">
              Estado actual: {l1CurrentStep?.state ?? 'q0'}
            </span>
            <span className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 font-mono text-slate-600">
              Pila auxiliar: Ninguna (0)
            </span>
          </div>
          <p className="mt-2.5 text-xs leading-relaxed text-emerald-950/90">
            El AFD de <strong>L₁</strong> solo necesita recordar el sufijo
            reciente (<code className="font-mono">""</code>,{' '}
            <code className="font-mono">"a"</code> o{' '}
            <code className="font-mono">"ab"</code>). Incluso si la cadena tiene
            10,000 símbolos, siempre usa exactamente 3 estados.
          </p>
        </div>

        <div className="rounded-2xl border border-indigo-200 bg-indigo-50/50 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="rounded-full bg-indigo-600 px-2.5 py-0.5 text-[11px] font-bold text-white">
              Tipo 2 · Memoria de pila LIFO O(n)
            </span>
            <span className="font-mono text-xs font-semibold text-indigo-900">
              Pila actual: {l2CurrentStackDepth} · Pico: {snapshot.l2.maxStackDepth}
            </span>
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-3 text-xs">
            <span className="rounded-lg border border-indigo-200 bg-white px-2.5 py-1 font-mono font-bold text-indigo-900">
              Estado control: {l2CurrentStep?.state ?? 'q0'}
            </span>
            <div className="flex flex-1 items-center gap-1.5">
              <span className="text-[11px] font-semibold text-indigo-800">
                Profundidad:
              </span>
              <div className="flex flex-1 items-center gap-1">
                {Array.from({
                  length: Math.max(4, snapshot.l2.maxStackDepth),
                }).map((_, idx) => (
                  <span
                    key={idx}
                    className={`h-2.5 flex-1 rounded-full transition-all ${
                      idx < l2CurrentStackDepth
                        ? 'bg-indigo-600'
                        : idx < snapshot.l2.maxStackDepth
                          ? 'bg-indigo-200'
                          : 'bg-white border border-indigo-200'
                    }`}
                  />
                ))}
              </div>
            </div>
          </div>
          <p className="mt-2.5 text-xs leading-relaxed text-indigo-950/90">
            Para validar{' '}
            <code className="font-mono">{'{ (^n )^n | n ≥ 0 }'}</code> es
            necesario contar cuántos <code className="font-mono">(</code> siguen
            abiertos. Ningún AFD de estados finitos puede contar anidamientos
            arbitrarios; el PDA apila cada apertura y la desapila al cerrar.
          </p>
        </div>
      </section>

      {/* Modelos interactivos lado a lado */}
      <div className="grid gap-6 xl:grid-cols-2">
        {/* COLUMNA IZQUIERDA: L1 (AFD) */}
        <article className="flex flex-col space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-3.5">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800">
                  L₁ · Tipo 3 (Regular)
                </span>
                <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-semibold text-slate-600">
                  AFD · 3 estados
                </span>
              </div>
              <h2 className="mt-1.5 text-lg font-bold text-slate-900">
                Cadenas sobre {'{a, b}'} terminadas en «ab»
              </h2>
              <p className="mt-0.5 font-mono text-xs text-slate-500">
                S → aS | bS | aA · A → bB · B → ε
              </p>
            </div>

            <button
              type="button"
              onClick={() => openInFullSimulator('L1')}
              className="rounded-lg border border-indigo-200 bg-indigo-50/70 px-3 py-1.5 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-100"
            >
              Abrir en Simulador →
            </button>
          </div>

          {/* Entrada interactiva L1 */}
          <div className="space-y-2.5">
            <div className="flex items-center gap-2">
              <label htmlFor="cmp-l1-input" className="sr-only">
                Cadena de prueba para L1
              </label>
              <input
                id="cmp-l1-input"
                type="text"
                value={l1Input}
                onChange={(e) => handleChangeL1(e.target.value)}
                placeholder="Cadena sobre {a, b}, ej. aab o aba"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-sm text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
              />
              {snapshot.l1.simulation.ok && (
                <span
                  className={`shrink-0 rounded-full px-3 py-1 text-xs font-extrabold uppercase text-white ${
                    snapshot.l1.simulation.result.accepted
                      ? 'bg-emerald-600'
                      : 'bg-rose-600'
                  }`}
                >
                  {snapshot.l1.simulation.result.accepted ? '✓ Aceptada' : '✕ Rechazada'}
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                {L1_CHIPS.map((chip) => (
                  <button
                    key={chip.label}
                    type="button"
                    onClick={() => handleChangeL1(chip.value)}
                    className={`rounded-full border px-2.5 py-0.5 font-mono text-xs font-semibold transition ${
                      l1Input === chip.value
                        ? 'border-indigo-500 bg-indigo-600 text-white'
                        : chip.valid
                          ? 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                          : 'border-rose-200 bg-rose-50 text-rose-800 hover:bg-rose-100'
                    }`}
                  >
                    {chip.label} {chip.valid ? '✓' : '✕'}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-1 text-xs">
                <button
                  type="button"
                  onClick={() => {
                    setIsPlayingBoth(false);
                    setL1Step((p) => Math.max(0, p - 1));
                  }}
                  disabled={safeL1Step === 0}
                  aria-label="Paso anterior de L1"
                  className="rounded-md border border-slate-200 px-2 py-1 font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-40"
                >
                  ←
                </button>
                <span className="rounded-md bg-slate-100 px-2 py-1 font-mono text-[11px] font-semibold text-slate-700">
                  {safeL1Step}/{l1MaxStep}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setIsPlayingBoth(false);
                    setL1Step((p) => Math.min(l1MaxStep, p + 1));
                  }}
                  disabled={safeL1Step >= l1MaxStep}
                  aria-label="Paso siguiente de L1"
                  className="rounded-md border border-slate-200 px-2 py-1 font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-40"
                >
                  →
                </button>
              </div>
            </div>
          </div>

          {/* Visualizador AFD */}
          {snapshot.l1.simulation.ok && snapshot.l1.simulation.engine === 'DFA' && (
            <DfaFlowView
              dfa={snapshot.l1.simulation.dfa}
              graph={snapshot.l1.simulation.graph}
              result={snapshot.l1.simulation.result}
              stepIndex={safeL1Step}
              compact
            />
          )}

          {/* Diagnóstico formal de L1 */}
          {snapshot.l1.diagnostic && (
            <DiagnosticPanel
              diagnostic={snapshot.l1.diagnostic}
              grammar={CANONICAL_L1_RECORD.definitionJson}
              grammarId={CANONICAL_L1_RECORD.id}
              grammarTitle={CANONICAL_L1_RECORD.title}
              grammarDescription={CANONICAL_L1_RECORD.description}
              onTryInput={handleChangeL1}
              compact
              showOpenInSimulator
              title={`L₁ · ${HALT_REASON_LABELS[snapshot.l1.diagnostic.halt]}`}
            />
          )}
        </article>

        {/* COLUMNA DERECHA: L2 (PDA) */}
        <article className="flex flex-col space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-3.5">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full bg-indigo-100 px-2.5 py-0.5 text-[11px] font-bold text-indigo-800">
                  L₂ · Tipo 2 (Libre de Contexto)
                </span>
                <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-semibold text-slate-600">
                  PDA · Pila LIFO
                </span>
              </div>
              <h2 className="mt-1.5 text-lg font-bold text-slate-900">
                Paréntesis balanceados {'{ (^n )^n | n ≥ 0 }'}
              </h2>
              <p className="mt-0.5 font-mono text-xs text-slate-500">
                S → (S) | ε · Apila "(" en q₀ y desapila ")" en q₁
              </p>
            </div>

            <button
              type="button"
              onClick={() => openInFullSimulator('L2')}
              className="rounded-lg border border-indigo-200 bg-indigo-50/70 px-3 py-1.5 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-100"
            >
              Abrir en Simulador →
            </button>
          </div>

          {/* Entrada interactiva L2 */}
          <div className="space-y-2.5">
            <div className="flex items-center gap-2">
              <label htmlFor="cmp-l2-input" className="sr-only">
                Cadena de prueba para L2
              </label>
              <input
                id="cmp-l2-input"
                type="text"
                value={l2Input}
                onChange={(e) => handleChangeL2(e.target.value)}
                placeholder="Cadena sobre {(, )}, ej. (()) o (()"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-sm text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
              />
              {snapshot.l2.simulation.ok && (
                <span
                  className={`shrink-0 rounded-full px-3 py-1 text-xs font-extrabold uppercase text-white ${
                    snapshot.l2.simulation.result.accepted
                      ? 'bg-emerald-600'
                      : 'bg-rose-600'
                  }`}
                >
                  {snapshot.l2.simulation.result.accepted ? '✓ Aceptada' : '✕ Rechazada'}
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                {L2_CHIPS.map((chip) => (
                  <button
                    key={chip.label}
                    type="button"
                    onClick={() => handleChangeL2(chip.value)}
                    className={`rounded-full border px-2.5 py-0.5 font-mono text-xs font-semibold transition ${
                      l2Input === chip.value
                        ? 'border-indigo-500 bg-indigo-600 text-white'
                        : chip.valid
                          ? 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                          : 'border-rose-200 bg-rose-50 text-rose-800 hover:bg-rose-100'
                    }`}
                  >
                    {chip.label} {chip.valid ? '✓' : '✕'}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-1 text-xs">
                <button
                  type="button"
                  onClick={() => {
                    setIsPlayingBoth(false);
                    setL2Step((p) => Math.max(0, p - 1));
                  }}
                  disabled={safeL2Step === 0}
                  aria-label="Paso anterior de L2"
                  className="rounded-md border border-slate-200 px-2 py-1 font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-40"
                >
                  ←
                </button>
                <span className="rounded-md bg-slate-100 px-2 py-1 font-mono text-[11px] font-semibold text-slate-700">
                  {safeL2Step}/{l2MaxStep}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setIsPlayingBoth(false);
                    setL2Step((p) => Math.min(l2MaxStep, p + 1));
                  }}
                  disabled={safeL2Step >= l2MaxStep}
                  aria-label="Paso siguiente de L2"
                  className="rounded-md border border-slate-200 px-2 py-1 font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-40"
                >
                  →
                </button>
              </div>
            </div>
          </div>

          {/* Visualizador PDA */}
          {snapshot.l2.simulation.ok && snapshot.l2.simulation.engine === 'PDA' && (
            <PdaVisualizer
              pda={snapshot.l2.simulation.pda}
              usesCanonicalPda={snapshot.l2.simulation.usesCanonicalPda}
              result={snapshot.l2.simulation.result}
              stepIndex={safeL2Step}
              compact
            />
          )}

          {/* Diagnóstico formal de L2 */}
          {snapshot.l2.diagnostic && (
            <DiagnosticPanel
              diagnostic={snapshot.l2.diagnostic}
              grammar={CANONICAL_L2_RECORD.definitionJson}
              grammarId={CANONICAL_L2_RECORD.id}
              grammarTitle={CANONICAL_L2_RECORD.title}
              grammarDescription={CANONICAL_L2_RECORD.description}
              onTryInput={handleChangeL2}
              compact
              showOpenInSimulator
              title={`L₂ · ${HALT_REASON_LABELS[snapshot.l2.diagnostic.halt]}`}
            />
          )}
        </article>
      </div>

      {/* Tabla comparativa teórica */}
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="border-b border-slate-200 bg-slate-50 px-5 py-3.5">
          <h2 className="text-sm font-bold text-slate-900">
            Resumen estructural: ¿por qué L₁ es Regular y L₂ es Libre de Contexto?
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-xs">
            <thead className="border-b border-slate-200 bg-white text-[11px] uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-5 py-3 font-bold">Dimensión</th>
                <th className="px-5 py-3 font-bold text-emerald-700">
                  L₁ — Termina en «ab» (Tipo 3)
                </th>
                <th className="px-5 py-3 font-bold text-indigo-700">
                  L₂ — {'{ (^n )^n | n ≥ 0 }'} (Tipo 2)
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700">
              <tr>
                <td className="px-5 py-3 font-semibold text-slate-900">
                  Forma de producciones
                </td>
                <td className="px-5 py-3">
                  Lineal derecha (<code className="font-mono">A → aB | ε</code>).
                  Nunca anida símbolos a ambos lados de un no terminal.
                </td>
                <td className="px-5 py-3">
                  Auto-incrustación (<code className="font-mono">S → (S)</code>):
                  un no terminal rodeado por dos terminales rompe regularidad.
                </td>
              </tr>
              <tr>
                <td className="px-5 py-3 font-semibold text-slate-900">
                  Modelo de cómputo mínimo
                </td>
                <td className="px-5 py-3">
                  <strong>AFD</strong> de 3 estados (q₀, q₁, q₂).
                </td>
                <td className="px-5 py-3">
                  <strong>PDA</strong> (o analizador <strong>CYK</strong> en FNC).
                </td>
              </tr>
              <tr>
                <td className="px-5 py-3 font-semibold text-slate-900">
                  Memoria durante la ejecución
                </td>
                <td className="px-5 py-3">
                  Finita y constante (<strong>O(1)</strong>): solo recuerda el
                  estado actual ({l1CurrentStep?.state ?? 'q0'}).
                </td>
                <td className="px-5 py-3">
                  Pila LIFO dinámica (<strong>O(n)</strong>): con{' '}
                  <code className="font-mono">
                    {formatDisplayInput(l2Input)}
                  </code>{' '}
                  alcanza profundidad máxima {snapshot.l2.maxStackDepth}.
                </td>
              </tr>
              <tr>
                <td className="px-5 py-3 font-semibold text-slate-900">
                  Diagnóstico típico de fallo
                </td>
                <td className="px-5 py-3">
                  <code className="font-mono">aba</code> termina en estado no
                  aceptador <code className="font-mono">q1</code> (falta{' '}
                  <code className="font-mono">b</code> o sobra la última{' '}
                  <code className="font-mono">a</code>).
                </td>
                <td className="px-5 py-3">
                  <code className="font-mono">(()</code> deja{' '}
                  <code className="font-mono">(</code> residual en la pila;{' '}
                  <code className="font-mono">())</code> provoca
                  subdesbordamiento al cerrar sin apertura.
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
