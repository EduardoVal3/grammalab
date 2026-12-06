import { useMemo, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  L1_TEMPLATE_ID,
  L2_TEMPLATE_ID,
  OFFICIAL_TEMPLATES,
  diagnoseCanonicalL2Sample,
} from '../features/home/canonicalModels';
import PaperAutomatonStage from '../features/home/PaperAutomatonStage';
import {
  DieCutSideNotches,
  PaperButton,
  PaperLinkButton,
} from '../components/ui/PaperControls';
import {
  AlertPinIcon,
  ArrowRightIcon,
  CheckSealIcon,
} from '../components/ui/PaperIcons';

const PRESET_EXAMPLES = [
  { label: 'aab', target: 'L1' as const, hint: 'Aceptada en L₁' },
  { label: 'aba', target: 'L1' as const, hint: 'Rechazada en L₁' },
  { label: '((()))', target: 'L2' as const, hint: 'Aceptada en L₂' },
  { label: '(()', target: 'L2' as const, hint: 'Pila pendiente en L₂' },
];

const SOCRATIC_LEVELS = [
  {
    level: 'Nivel 1 · Conceptual',
    text: 'Observa qué exige el equilibrio en L₂: cada símbolo «(» que apilas debe encontrar su cierre correspondiente antes de terminar la cadena.',
  },
  {
    level: 'Nivel 2 · Regla y pila',
    text: 'Al terminar de leer «(()», la cinta llegó a su fin pero todavía permanece un símbolo «(» sin desapilar en la pila.',
  },
  {
    level: 'Nivel 3 · Corrección guiada',
    text: 'Añade un paréntesis de cierre «)» al final para vaciar la pila y obtener «(())», o elimina la apertura sobrante para formar «()».',
  },
];

export default function HomePage() {
  const navigate = useNavigate();
  const [inputText, setInputText] = useState('aab');
  const [l1Input, setL1Input] = useState('aab');
  const [l2Input, setL2Input] = useState('((()))');
  const [focusModel, setFocusModel] = useState<'L1' | 'L2'>('L1');
  const [activeHintIndex, setActiveHintIndex] = useState(0);

  const l2Diagnostic = useMemo(() => diagnoseCanonicalL2Sample('(()'), []);
  const residualSymbols = l2Diagnostic.residualStack ?? [];

  function applyInputToStage(rawValue: string) {
    setInputText(rawValue);
    const cleaned = rawValue.trim();
    if (cleaned.includes('(') || cleaned.includes(')')) {
      setL2Input(cleaned);
      setFocusModel('L2');
    } else if (cleaned.length > 0) {
      setL1Input(cleaned);
      setFocusModel('L1');
    } else if (focusModel === 'L2') {
      setL2Input('');
    } else {
      setL1Input('');
    }
  }

  function loadStringExample(value: string, target: 'L1' | 'L2', scrollTop = false) {
    setInputText(value);
    if (target === 'L2') {
      setL2Input(value);
      setFocusModel('L2');
    } else {
      setL1Input(value);
      setFocusModel('L1');
    }
    if (scrollTop) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }

  function handleLaunchSimulator(event: FormEvent) {
    event.preventDefault();
    const cleaned = inputText.trim();
    const isParens = cleaned.includes('(') || cleaned.includes(')') || (cleaned.length === 0 && focusModel === 'L2');
    const params = new URLSearchParams({
      grammarId: isParens ? L2_TEMPLATE_ID : L1_TEMPLATE_ID,
      input: cleaned,
      engine: isParens ? 'PDA' : 'DFA',
    });
    navigate(`/simulador?${params.toString()}`);
  }

  return (
    <main>
      {/* Interactive Workbench Band */}
      <section className="px-4 pb-12 pt-6 sm:px-6 sm:pb-14 sm:pt-9 lg:px-8 lg:pt-11">
        <div className="grid grid-cols-1 items-center gap-8 lg:grid-cols-[minmax(0,0.88fr)_minmax(0,1.12fr)] lg:gap-10">
          <div className="flex flex-col items-start">
            <h1 className="type-display ink-pressed text-5xl text-[var(--ink-charcoal)] sm:text-6xl lg:text-[4.75rem]">
              <span className="block">Acciona la gramática.</span>
              <span className="block text-[var(--crimson-fold)]">
                Observa cada transición.
              </span>
            </h1>

            <p className="mt-4 max-w-[46ch] text-base leading-relaxed text-[var(--ink-charcoal)] sm:text-lg">
              Diseña gramáticas formales{' '}
              <span className="type-mono font-semibold">G = (V, Σ, P, S)</span> y
              compara paso a paso cómo un autómata finito y uno con pila deciden
              cada cadena.
            </p>

            {/* Die-Cut Slotted String Input + Riveted Actions */}
            <form
              onSubmit={handleLaunchSimulator}
              className="mt-6 w-full max-w-[460px]"
            >
              <label htmlFor="home-string-input" className="sr-only">
                Cadena de entrada para probar en vivo
              </label>
              <div className="surface-pulp-tab relative flex items-center rounded-[1px] px-4 py-2.5 focus-within:ring-2 focus-within:ring-[var(--crimson-fold)]">
                <DieCutSideNotches />
                <span className="mr-2 text-sm font-bold text-[var(--ink-muted)]">
                  Cadena:
                </span>
                <input
                  id="home-string-input"
                  name="inputString"
                  type="text"
                  value={inputText}
                  onChange={(e) => applyInputToStage(e.target.value)}
                  placeholder="aab, (()) o vacío para ε"
                  spellCheck={false}
                  autoComplete="off"
                  className="type-mono w-full bg-transparent text-base font-bold text-[var(--ink-charcoal)] outline-none placeholder:font-normal placeholder:text-[var(--ink-subtle)]"
                />
                <span className="type-mono ml-2 shrink-0 rounded-[1px] border border-[var(--kraft-seam)]/45 bg-[var(--pulp-shaded)] px-1.5 py-0.5 text-xs font-bold text-[var(--ink-charcoal)]">
                  {focusModel === 'L2' ? 'L₂ · AP' : 'L₁ · AFD'}
                </span>
              </div>

              <div
                className="mt-3 flex flex-wrap items-center gap-1.5"
                role="group"
                aria-label="Cadenas de prueba rápidas"
              >
                {PRESET_EXAMPLES.map((preset) => {
                  const isSelected = inputText.trim() === preset.label;
                  return (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => loadStringExample(preset.label, preset.target)}
                      title={preset.hint}
                      className={`type-mono min-h-[28px] cursor-pointer rounded-[1px] border px-2.5 py-1 text-xs font-bold transition ${
                        isSelected
                          ? 'border-[var(--crimson-deep)] bg-[var(--crimson-fold)] text-[var(--pulp-bright)]'
                          : 'border-[var(--kraft-seam)]/60 bg-[var(--pulp-base)] text-[var(--ink-charcoal)] hover:bg-[var(--pulp-bright)]'
                      }`}
                    >
                      {preset.label}
                    </button>
                  );
                })}
                <span className="ml-1 text-xs font-semibold text-[var(--ink-charcoal)]">
                  Prueba aquí o arrastra la manivela
                </span>
              </div>

              <div className="mt-5 flex flex-wrap items-center gap-3">
                <PaperButton type="submit" variant="primary" withRivet>
                  Probar simulador
                </PaperButton>
                <PaperLinkButton to="/comparativa" variant="secondary">
                  Comparar L₁ y L₂
                </PaperLinkButton>
              </div>
            </form>
          </div>

          <PaperAutomatonStage
            l1Input={l1Input}
            l2Input={l2Input}
            focusModel={focusModel}
          />
        </div>
      </section>

      {/* Editorial Contrast + Official Grammar Ledger */}
      <section className="board-seam-top bg-[var(--kraft-deep)]/22 px-4 py-12 sm:px-6 sm:py-16 lg:px-8">
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-[1.2fr_1fr] lg:items-start">
          <article className="surface-pulp relative rounded-[1px] p-6 sm:p-8">
            <span aria-hidden="true" className="slot-notch-top" />
            <h2 className="type-display text-3xl text-[var(--ink-charcoal)] sm:text-4xl">
              Por qué un autómata finito no puede contar
            </h2>

            <p className="mt-3 max-w-[62ch] text-base leading-relaxed text-[var(--ink-muted)]">
              La frontera entre los lenguajes regulares y los libres de contexto se
              entiende al contrastar dos máquinas sobre la misma mesa: una recuerda
              solo en qué estado se encuentra; la otra conserva una pila para cada
              símbolo pendiente por cerrar.
            </p>

            <div className="mt-6 grid grid-cols-1 gap-5 border-t border-[var(--kraft-rule)] pt-6 sm:grid-cols-2">
              <div>
                <h3 className="text-base font-bold text-[var(--ink-charcoal)]">
                  Memoria finita · L₁ (Tipo 3)
                </h3>
                <p className="mt-1.5 text-sm leading-relaxed text-[var(--ink-muted)]">
                  Basta con tres estados (<span className="type-mono font-semibold">q₀, q₁, q₂</span>)
                  para verificar si una cadena sobre <span className="type-mono">{'{a, b}'}</span> termina
                  en <span className="type-mono font-semibold">ab</span>. Nunca necesita memoria adicional.
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => loadStringExample('aab', 'L1', true)}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-[1px] border border-[var(--forest-accept)]/50 bg-[var(--forest-tint)] px-2.5 py-1 text-xs font-bold text-[var(--forest-accept)] hover:brightness-95"
                  >
                    <CheckSealIcon className="h-3.5 w-3.5" />
                    <span className="type-mono">aab</span> aceptada
                  </button>
                  <button
                    type="button"
                    onClick={() => loadStringExample('aba', 'L1', true)}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-[1px] border border-[var(--crimson-fold)]/50 bg-[var(--crimson-tint)] px-2.5 py-1 text-xs font-bold text-[var(--crimson-deep)] hover:brightness-95"
                  >
                    <AlertPinIcon className="h-3.5 w-3.5" />
                    <span className="type-mono">aba</span> rechazada en q₁
                  </button>
                </div>
              </div>

              <div>
                <h3 className="text-base font-bold text-[var(--ink-charcoal)]">
                  Memoria en pila · L₂ (Tipo 2)
                </h3>
                <p className="mt-1.5 text-sm leading-relaxed text-[var(--ink-muted)]">
                  Para balancear <span className="type-mono font-semibold">{'{ (ⁿ )ⁿ | n ≥ 0 }'}</span>,
                  el autómata apila cada <span className="type-mono">(</span> y desapila cada{' '}
                  <span className="type-mono">)</span>. Ningún número fijo de estados alcanza para
                  cualquier <span className="type-mono">n</span>.
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => loadStringExample('(())', 'L2', true)}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-[1px] border border-[var(--forest-accept)]/50 bg-[var(--forest-tint)] px-2.5 py-1 text-xs font-bold text-[var(--forest-accept)] hover:brightness-95"
                  >
                    <CheckSealIcon className="h-3.5 w-3.5" />
                    <span className="type-mono">(())</span> vacía la pila
                  </button>
                  <button
                    type="button"
                    onClick={() => loadStringExample('(()', 'L2', true)}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-[1px] border border-[var(--crimson-fold)]/50 bg-[var(--crimson-tint)] px-2.5 py-1 text-xs font-bold text-[var(--crimson-deep)] hover:brightness-95"
                  >
                    <AlertPinIcon className="h-3.5 w-3.5" />
                    <span className="type-mono">(()</span> deja «(» sin cerrar
                  </button>
                </div>
              </div>
            </div>

            <div className="mt-7 flex flex-wrap items-center gap-4 border-t border-[var(--kraft-rule)] pt-5">
              <PaperLinkButton to="/comparativa" variant="ink">
                Abrir comparativa completa
              </PaperLinkButton>
              <Link
                to="/constructor"
                className="inline-flex items-center gap-1.5 text-sm font-bold text-[var(--crimson-deep)] hover:underline"
              >
                <span>Diseñar tu propia gramática</span>
                <ArrowRightIcon className="h-4 w-4" />
              </Link>
            </div>
          </article>

          <aside className="ledger-ruled relative rounded-[1px] p-5 sm:p-6">
            <span aria-hidden="true" className="slot-notch-top" />
            <div className="flex items-baseline justify-between gap-3 border-b-2 border-[var(--ink-charcoal)]/80 pb-3">
              <h2 className="type-display text-2xl text-[var(--ink-charcoal)] sm:text-3xl">
                Plantillas oficiales
              </h2>
              <Link
                to="/constructor"
                className="text-xs font-bold text-[var(--crimson-deep)] hover:underline"
              >
                Ver biblioteca
              </Link>
            </div>

            <ul className="divide-y divide-[var(--kraft-rule)]">
              {OFFICIAL_TEMPLATES.map((tpl) => (
                <li key={tpl.id}>
                  <Link
                    to={`/simulador?grammarId=${tpl.id}&input=${encodeURIComponent(tpl.sampleInput)}&engine=${tpl.defaultEngine}`}
                    className="group flex items-start justify-between gap-3 py-3 transition-colors hover:bg-[var(--kraft-base)]/20"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold text-[var(--ink-charcoal)] group-hover:text-[var(--crimson-fold)]">
                          {tpl.shortName}
                        </span>
                        <span className="rounded-[1px] border border-[var(--kraft-seam)]/50 bg-[var(--pulp-shaded)] px-1.5 py-0.5 text-xs font-semibold text-[var(--ink-charcoal)]">
                          {tpl.chomskyLabel}
                        </span>
                      </div>
                      <p className="type-mono mt-1 truncate text-xs text-[var(--ink-muted)]">
                        {tpl.formula}
                      </p>
                    </div>
                    <ArrowRightIcon className="mt-1 h-4 w-4 shrink-0 text-[var(--ink-muted)] transition-transform group-hover:translate-x-0.5 group-hover:text-[var(--crimson-fold)]" />
                  </Link>
                </li>
              ))}
            </ul>
          </aside>
        </div>
      </section>

      {/* Diagnostic & Socratic Practice Band (flat on scored kraft board, no nested cards) */}
      <section className="board-seam-top px-4 py-12 sm:px-6 sm:py-16 lg:px-8">
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-[1fr_1.1fr] lg:items-center">
          <div>
            <h2 className="type-display ink-pressed text-3xl text-[var(--ink-charcoal)] sm:text-4xl">
              Diagnóstico exacto antes que respuestas vacías
            </h2>
            <p className="mt-3 max-w-[52ch] text-base leading-relaxed text-[var(--ink-charcoal)]">
              Cuando una cadena falla, el laboratorio señala el símbolo y estado exacto
              donde ocurrió el rechazo, calcula una corrección mínima válida y te acompaña
              con pistas progresivas para que descubras la regla por tu cuenta.
            </p>

            <div className="mt-6 flex flex-wrap items-center gap-3">
              <PaperLinkButton to="/ejercicios" variant="primary" withRivet>
                Practicar con ejercicios
              </PaperLinkButton>
              <PaperLinkButton to="/constructor" variant="secondary">
                Abrir constructor
              </PaperLinkButton>
            </div>
          </div>

          <div className="surface-pulp relative rounded-[1px] p-5 sm:p-6">
            <span aria-hidden="true" className="slot-notch-top" />
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--kraft-rule)] pb-3">
              <div className="flex items-center gap-2">
                <span className="type-mono rounded-[1px] border border-[var(--crimson-fold)]/45 bg-[var(--crimson-tint)] px-2 py-0.5 text-sm font-bold text-[var(--crimson-deep)]">
                  {l2Diagnostic.inputText}
                </span>
                <span className="text-sm font-bold text-[var(--ink-charcoal)]">
                  en L₂ · Paréntesis balanceados
                </span>
              </div>
              <span className="inline-flex items-center gap-1 rounded-[1px] border border-[var(--crimson-fold)]/55 bg-[var(--crimson-tint)] px-2 py-0.5 text-xs font-bold text-[var(--crimson-deep)]">
                <AlertPinIcon className="h-3.5 w-3.5" />
                Rechazada
              </span>
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-2 text-sm font-medium leading-relaxed text-[var(--ink-charcoal)]">
              <span>
                Al finalizar la entrada quedó{' '}
                {residualSymbols.length === 1
                  ? '1 símbolo sin cerrar en la pila:'
                  : `${residualSymbols.length} símbolos sin cerrar en la pila:`}
              </span>
              {residualSymbols.map((sym, idx) => (
                <span
                  key={`${sym}-${idx}`}
                  className="type-mono inline-flex h-6 min-w-[1.5rem] items-center justify-center rounded-[1px] border border-[var(--crimson-fold)]/50 bg-[var(--crimson-tint)] px-1.5 text-xs font-bold text-[var(--crimson-deep)]"
                >
                  {sym}
                </span>
              ))}
            </div>

            {l2Diagnostic.minimalCorrection && (
              <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 rounded-[1px] border border-[var(--forest-accept)]/45 bg-[var(--forest-tint)] px-3 py-2 text-xs font-semibold text-[var(--forest-accept)]">
                <span>
                  Corrección mínima sugerida:{' '}
                  <strong className="type-mono text-sm">
                    {l2Diagnostic.minimalCorrection.text}
                  </strong>
                </span>
                <Link
                  to={`/simulador?grammarId=${L2_TEMPLATE_ID}&input=${encodeURIComponent(l2Diagnostic.minimalCorrection.text)}&engine=PDA`}
                  className="font-bold underline hover:opacity-80"
                >
                  Probar corregida
                </Link>
              </div>
            )}

            <div className="mt-4 border-t border-[var(--kraft-rule)] pt-4">
              <div
                className="flex flex-wrap gap-1.5"
                role="tablist"
                aria-label="Niveles de pista pedagógica"
              >
                {SOCRATIC_LEVELS.map((item, idx) => (
                  <button
                    key={item.level}
                    type="button"
                    role="tab"
                    aria-selected={activeHintIndex === idx}
                    onClick={() => setActiveHintIndex(idx)}
                    className={`cursor-pointer rounded-[1px] border px-2.5 py-1 text-xs font-bold transition ${
                      activeHintIndex === idx
                        ? 'border-[var(--ink-charcoal)] bg-[var(--ink-charcoal)] text-[var(--pulp-bright)]'
                        : 'border-[var(--kraft-seam)]/50 bg-[var(--pulp-shaded)] text-[var(--ink-charcoal)] hover:bg-[var(--pulp-bright)]'
                    }`}
                  >
                    {item.level}
                  </button>
                ))}
              </div>
              <div
                role="tabpanel"
                aria-live="polite"
                className="mt-2.5 text-sm leading-relaxed text-[var(--ink-muted)]"
              >
                {SOCRATIC_LEVELS[activeHintIndex].text}
              </div>
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}
