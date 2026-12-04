import { useMemo, useRef, useState, type ChangeEvent } from 'react';
import {
  EPSILON_DISPLAY,
  inferDefinitionFromText,
  parseProductionsFromText,
  tokenizeRightHandSide,
  validateAndClassifyGrammar,
} from '@grammalab/formal-engine';
import {
  buildGrammarJsonExport,
  downloadGrammarAsJson,
  parseImportedGrammarJson,
} from './grammarService';
import type {
  GrammarDefinition,
  GrammarRecord,
  Production,
  SaveGrammarInput,
} from './types';

function normalizeSymbolList(raw: string): string[] {
  const tokens = raw
    .split(/[\s,]+/)
    .map((item) => item.trim())
    .filter(Boolean);
  return Array.from(new Set(tokens));
}

function formatProductionRight(right: string[]): string {
  if (right.length === 0) {
    return EPSILON_DISPLAY;
  }
  return right.some((symbol) => symbol.length > 1)
    ? right.join(' ')
    : right.join('');
}

function serializeProductionsToText(productions: Production[]): string {
  const grouped = new Map<string, string[]>();
  for (const production of productions) {
    const left = production.left.trim();
    if (!left) continue;
    const existing = grouped.get(left) ?? [];
    existing.push(formatProductionRight(production.right));
    grouped.set(left, existing);
  }
  return Array.from(grouped.entries())
    .map(([left, alternatives]) => `${left} -> ${alternatives.join(' | ')}`)
    .join('\n');
}

type EditorMode = 'form' | 'text';

export interface GrammarDraft {
  syncKey: number;
  editingId: string | null;
  isTemplate: boolean;
  title: string;
  description: string;
  isPublic: boolean;
  definition: GrammarDefinition;
}

interface GrammarConstructorProps {
  draft: GrammarDraft;
  isAuthenticated: boolean;
  saving: boolean;
  onChangeDraft: (next: GrammarDraft) => void;
  onSave: (payload: SaveGrammarInput, mode: 'create' | 'update') => void;
  onRequestAuth: () => void;
  onResetNew: () => void;
  onSimulate: () => void;
  onNotify: (message: string, variant?: 'success' | 'error') => void;
}

export default function GrammarConstructor({
  draft,
  isAuthenticated,
  saving,
  onChangeDraft,
  onSave,
  onRequestAuth,
  onResetNew,
  onSimulate,
  onNotify,
}: GrammarConstructorProps) {
  const [editorMode, setEditorMode] = useState<EditorMode>('form');
  const [nonTerminalsInput, setNonTerminalsInput] = useState(
    draft.definition.nonTerminals.join(', ')
  );
  const [terminalsInput, setTerminalsInput] = useState(
    draft.definition.terminals.join(', ')
  );
  const [textInput, setTextInput] = useState(() =>
    serializeProductionsToText(draft.definition.productions)
  );
  const [rightInputs, setRightInputs] = useState<string[]>(() =>
    draft.definition.productions.map((prod) =>
      prod.right.length === 0 ? '' : formatProductionRight(prod.right)
    )
  );
  const [textSyntaxErrors, setTextSyntaxErrors] = useState<string[]>([]);
  const [lastSyncKey, setLastSyncKey] = useState<number>(draft.syncKey);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Sincroniza los campos de entrada solo cuando se carga, duplica, importa o limpia una gramática.
  if (draft.syncKey !== lastSyncKey) {
    setLastSyncKey(draft.syncKey);
    setNonTerminalsInput(draft.definition.nonTerminals.join(', '));
    setTerminalsInput(draft.definition.terminals.join(', '));
    setTextInput(serializeProductionsToText(draft.definition.productions));
    setRightInputs(
      draft.definition.productions.map((prod) =>
        prod.right.length === 0 ? '' : formatProductionRight(prod.right)
      )
    );
    setTextSyntaxErrors([]);
  }

  const knownSymbols = useMemo(
    () => [...draft.definition.nonTerminals, ...draft.definition.terminals],
    [draft.definition.nonTerminals, draft.definition.terminals]
  );

  const validation = useMemo(
    () =>
      validateAndClassifyGrammar(
        draft.definition,
        editorMode === 'text' ? textSyntaxErrors : []
      ),
    [draft.definition, editorMode, textSyntaxErrors]
  );

  function updateDefinition(nextDefinition: GrammarDefinition) {
    onChangeDraft({
      ...draft,
      definition: nextDefinition,
    });
  }

  function handleNonTerminalsChange(value: string) {
    setNonTerminalsInput(value);
    const nonTerminals = normalizeSymbolList(value);
    const startSymbol = nonTerminals.includes(draft.definition.startSymbol)
      ? draft.definition.startSymbol
      : (nonTerminals[0] ?? '');

    updateDefinition({
      ...draft.definition,
      nonTerminals,
      startSymbol,
    });
  }

  function handleTerminalsChange(value: string) {
    setTerminalsInput(value);
    const terminals = normalizeSymbolList(value);
    updateDefinition({
      ...draft.definition,
      terminals,
    });
  }

  function handleProductionLeftChange(index: number, left: string) {
    const nextProductions = draft.definition.productions.map((prod, idx) =>
      idx === index ? { ...prod, left } : prod
    );
    updateDefinition({ ...draft.definition, productions: nextProductions });
  }

  function handleProductionRightChange(index: number, rawRight: string) {
    const nextRightInputs = rightInputs.map((val, idx) =>
      idx === index ? rawRight : val
    );
    setRightInputs(nextRightInputs);

    const tokens = tokenizeRightHandSide(rawRight, knownSymbols);
    const nextProductions = draft.definition.productions.map((prod, idx) =>
      idx === index ? { ...prod, right: tokens } : prod
    );
    updateDefinition({ ...draft.definition, productions: nextProductions });
  }

  function handleSetProductionEpsilon(index: number) {
    const nextRightInputs = rightInputs.map((val, idx) =>
      idx === index ? EPSILON_DISPLAY : val
    );
    setRightInputs(nextRightInputs);

    const nextProductions = draft.definition.productions.map((prod, idx) =>
      idx === index ? { ...prod, right: [] } : prod
    );
    updateDefinition({ ...draft.definition, productions: nextProductions });
  }

  function handleAddProduction() {
    const defaultLeft =
      draft.definition.startSymbol || draft.definition.nonTerminals[0] || 'S';
    const nextProductions: Production[] = [
      ...draft.definition.productions,
      { left: defaultLeft, right: [] },
    ];
    setRightInputs([...rightInputs, '']);
    updateDefinition({ ...draft.definition, productions: nextProductions });
  }

  function handleRemoveProduction(index: number) {
    const nextProductions = draft.definition.productions.filter(
      (_, idx) => idx !== index
    );
    setRightInputs(rightInputs.filter((_, idx) => idx !== index));
    updateDefinition({ ...draft.definition, productions: nextProductions });
  }

  function handleSwitchMode(nextMode: EditorMode) {
    if (nextMode === editorMode) {
      return;
    }

    if (nextMode === 'text') {
      setTextInput(serializeProductionsToText(draft.definition.productions));
      setTextSyntaxErrors([]);
    } else {
      setRightInputs(
        draft.definition.productions.map((prod) =>
          prod.right.length === 0 ? '' : formatProductionRight(prod.right)
        )
      );
      setTextSyntaxErrors([]);
    }

    setEditorMode(nextMode);
  }

  function handleTextEditorChange(value: string) {
    setTextInput(value);
    const parsed = parseProductionsFromText(value, knownSymbols);
    setTextSyntaxErrors(parsed.syntaxErrors);
    updateDefinition({
      ...draft.definition,
      productions: parsed.productions,
    });
  }

  function handleAutoDetectSymbols() {
    const inferred = inferDefinitionFromText(
      textInput,
      draft.definition.startSymbol
    );
    setTextSyntaxErrors(inferred.syntaxErrors);
    setNonTerminalsInput(inferred.nonTerminals.join(', '));
    setTerminalsInput(inferred.terminals.join(', '));

    updateDefinition({
      nonTerminals: inferred.nonTerminals,
      terminals: inferred.terminals,
      startSymbol: inferred.startSymbol,
      productions: inferred.productions,
    });

    onNotify('Símbolos V y Σ actualizados desde las producciones.', 'success');
  }

  function handleExportCurrent() {
    if (!validation.chomskyType) {
      onNotify(
        'Corrige los errores de la gramática antes de exportar a JSON.',
        'error'
      );
      return;
    }

    const exported = buildGrammarJsonExport(
      draft.title,
      draft.description,
      validation.chomskyType,
      draft.definition
    );
    downloadGrammarAsJson(exported);
    onNotify('Gramática exportada en formato JSON.', 'success');
  }

  async function handleImportFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) {
      return;
    }

    try {
      const content = await file.text();
      const imported = parseImportedGrammarJson(content);

      const nextSyncKey = draft.syncKey + 1;
      const nextDraft: GrammarDraft = {
        syncKey: nextSyncKey,
        editingId: null,
        isTemplate: false,
        title: imported.title,
        description: imported.description,
        isPublic: false,
        definition: imported.definitionJson,
      };

      onChangeDraft(nextDraft);
      setNonTerminalsInput(imported.definitionJson.nonTerminals.join(', '));
      setTerminalsInput(imported.definitionJson.terminals.join(', '));
      setTextInput(
        serializeProductionsToText(imported.definitionJson.productions)
      );
      setRightInputs(
        imported.definitionJson.productions.map((prod) =>
          prod.right.length === 0 ? '' : formatProductionRight(prod.right)
        )
      );
      setTextSyntaxErrors([]);
      setLastSyncKey(nextSyncKey);

      onNotify(`Archivo "${file.name}" importado correctamente.`, 'success');
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'No se pudo importar el JSON.';
      onNotify(message, 'error');
    }
  }

  function handleTriggerSave(mode: 'create' | 'update') {
    if (!isAuthenticated) {
      onRequestAuth();
      return;
    }

    if (!draft.title.trim()) {
      onNotify('Ingresa un título para guardar la gramática.', 'error');
      return;
    }

    if (!validation.isValid || !validation.chomskyType) {
      onNotify(
        'Corrige los errores formales antes de guardar la gramática.',
        'error'
      );
      return;
    }

    onSave(
      {
        title: draft.title.trim(),
        description: draft.description.trim() || undefined,
        type: validation.chomskyType,
        definitionJson: draft.definition,
        isPublic: draft.isPublic,
      },
      mode
    );
  }

  const chomskyBadge = (() => {
    if (!validation.isValid || !validation.chomskyType) {
      return {
        label: 'Gramática inválida',
        className: 'border-red-200 bg-red-50 text-red-700',
      };
    }

    if (validation.chomskyType === 'REGULAR') {
      const formLabel =
        validation.regularLinearity === 'LEFT_LINEAR'
          ? 'lineal izquierda'
          : 'lineal derecha';
      return {
        label: `Tipo 3 · Regular (${formLabel})`,
        className: 'border-emerald-200 bg-emerald-50 text-emerald-800',
      };
    }

    return {
      label: 'Tipo 2 · Libre de Contexto',
      className: 'border-indigo-200 bg-indigo-50 text-indigo-800',
    };
  })();

  const canUpdateExisting = Boolean(draft.editingId && !draft.isTemplate);

  return (
    <section className="space-y-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-xl font-bold text-slate-900">
              Constructor de gramática G = (V, Σ, P, S)
            </h2>
            <span
              className={`rounded-full border px-3 py-1 text-xs font-semibold ${chomskyBadge.className}`}
            >
              {chomskyBadge.label}
            </span>
          </div>

          <p className="mt-1 text-sm text-slate-500">
            Define símbolos y producciones con validación formal y clasificación
            de Chomsky en tiempo real.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            onChange={(e) => void handleImportFile(e)}
            className="hidden"
          />

          <button
            type="button"
            disabled={!validation.isValid}
            onClick={onSimulate}
            className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-45"
          >
            Probar en simulador →
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100"
          >
            Importar JSON
          </button>

          <button
            type="button"
            onClick={handleExportCurrent}
            className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100"
          >
            Exportar JSON
          </button>

          <button
            type="button"
            onClick={onResetNew}
            className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100"
          >
            Limpiar
          </button>
        </div>
      </div>

      {draft.isTemplate && (
        <div className="rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-3 text-sm text-indigo-900">
          Estás visualizando una <strong>plantilla oficial</strong>. Puedes
          modificarla libremente para experimentar y guardarla como una{' '}
          <strong>nueva copia propia</strong> sin alterar la plantilla original.
        </div>
      )}

      {/* Metadatos */}
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label
            htmlFor="grammar-title"
            className="block text-sm font-medium text-slate-700"
          >
            Título de la gramática
          </label>
          <input
            id="grammar-title"
            type="text"
            value={draft.title}
            onChange={(e) =>
              onChangeDraft({ ...draft, title: e.target.value })
            }
            placeholder="Ej. Lenguaje de paréntesis balanceados"
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
          />
        </div>

        <div>
          <label
            htmlFor="grammar-description"
            className="block text-sm font-medium text-slate-700"
          >
            Descripción (opcional)
          </label>
          <input
            id="grammar-description"
            type="text"
            value={draft.description}
            onChange={(e) =>
              onChangeDraft({ ...draft, description: e.target.value })
            }
            placeholder="Describe brevemente el lenguaje que genera"
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
          />
        </div>
      </div>

      {/* Conjuntos formales V, Σ, S */}
      <div className="grid gap-4 md:grid-cols-3">
        <div>
          <label
            htmlFor="grammar-nonterminals"
            className="block text-sm font-medium text-slate-700"
          >
            No terminales (V)
          </label>
          <input
            id="grammar-nonterminals"
            type="text"
            value={nonTerminalsInput}
            onChange={(e) => handleNonTerminalsChange(e.target.value)}
            placeholder="S, A, B"
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm text-slate-900 outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
          />
          <p className="mt-1 text-xs text-slate-400">
            Separados por comas o espacios.
          </p>
        </div>

        <div>
          <label
            htmlFor="grammar-terminals"
            className="block text-sm font-medium text-slate-700"
          >
            Terminales (Σ)
          </label>
          <input
            id="grammar-terminals"
            type="text"
            value={terminalsInput}
            onChange={(e) => handleTerminalsChange(e.target.value)}
            placeholder="a, b"
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm text-slate-900 outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
          />
          <p className="mt-1 text-xs text-slate-400">
            Debe cumplir V ∩ Σ = ∅.
          </p>
        </div>

        <div>
          <label
            htmlFor="grammar-start"
            className="block text-sm font-medium text-slate-700"
          >
            Símbolo inicial (S)
          </label>
          <select
            id="grammar-start"
            value={draft.definition.startSymbol}
            onChange={(e) =>
              updateDefinition({
                ...draft.definition,
                startSymbol: e.target.value,
              })
            }
            className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
          >
            {draft.definition.nonTerminals.length === 0 ? (
              <option value="">Declara V primero</option>
            ) : (
              draft.definition.nonTerminals.map((nt) => (
                <option key={nt} value={nt}>
                  {nt}
                </option>
              ))
            )}
          </select>
          <p className="mt-1 text-xs text-slate-400">Debe pertenecer a V.</p>
        </div>
      </div>

      {/* Selector de entrada dual para Producciones P */}
      <div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-slate-800">
              Producciones (P)
            </h3>
            <p className="text-xs text-slate-500">
              Usa <code className="font-mono">ε</code>,{' '}
              <code className="font-mono">lambda</code> o{' '}
              <code className="font-mono">''</code> para la cadena vacía.
            </p>
          </div>

          <div className="inline-flex rounded-lg bg-slate-100 p-1 text-xs">
            <button
              type="button"
              onClick={() => handleSwitchMode('form')}
              className={`rounded-md px-3 py-1.5 font-semibold transition ${
                editorMode === 'form'
                  ? 'bg-white text-indigo-700 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Formulario guiado
            </button>
            <button
              type="button"
              onClick={() => handleSwitchMode('text')}
              className={`rounded-md px-3 py-1.5 font-semibold transition ${
                editorMode === 'text'
                  ? 'bg-white text-indigo-700 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Editor textual rápido
            </button>
          </div>
        </div>

        {editorMode === 'form' ? (
          <div className="mt-3 space-y-2.5">
            {draft.definition.productions.map((production, index) => (
              <div
                key={`prod-${index}`}
                className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 p-2.5"
              >
                <input
                  type="text"
                  value={production.left}
                  onChange={(e) =>
                    handleProductionLeftChange(index, e.target.value)
                  }
                  placeholder="S"
                  aria-label={`Lado izquierdo de producción ${index + 1}`}
                  className="w-20 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-center font-mono text-sm font-semibold text-slate-900 outline-none focus:border-indigo-500"
                />

                <span className="font-mono text-sm font-bold text-slate-400">
                  →
                </span>

                <input
                  type="text"
                  value={rightInputs[index] ?? ''}
                  onChange={(e) =>
                    handleProductionRightChange(index, e.target.value)
                  }
                  placeholder="ε (cadena vacía)"
                  aria-label={`Lado derecho de producción ${index + 1}`}
                  className="min-w-[160px] flex-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-mono text-sm text-slate-900 outline-none focus:border-indigo-500"
                />

                <button
                  type="button"
                  onClick={() => handleSetProductionEpsilon(index)}
                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-xs font-semibold text-slate-600 transition hover:bg-indigo-50 hover:text-indigo-700"
                  title="Establecer cadena vacía (ε)"
                >
                  ε
                </button>

                <button
                  type="button"
                  onClick={() => handleRemoveProduction(index)}
                  className="rounded-lg border border-red-200 bg-white px-2.5 py-1.5 text-xs font-medium text-red-600 transition hover:bg-red-50"
                  aria-label={`Eliminar producción ${index + 1}`}
                >
                  Quitar
                </button>
              </div>
            ))}

            <button
              type="button"
              onClick={handleAddProduction}
              className="rounded-lg border border-dashed border-indigo-300 bg-indigo-50/50 px-4 py-2 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-50"
            >
              + Agregar producción
            </button>
          </div>
        ) : (
          <div className="mt-3 space-y-2.5">
            <textarea
              rows={7}
              value={textInput}
              onChange={(e) => handleTextEditorChange(e.target.value)}
              placeholder={'S -> aSb | ε\nA -> aA | b'}
              className="w-full rounded-xl border border-slate-300 bg-slate-50 p-3 font-mono text-sm leading-relaxed text-slate-900 outline-none transition focus:border-indigo-500 focus:bg-white focus:ring-2 focus:ring-indigo-100"
              aria-label="Editor textual de producciones"
            />

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  handleTextEditorChange(
                    textInput ? `${textInput} | ${EPSILON_DISPLAY}` : `S -> ${EPSILON_DISPLAY}`
                  )
                }
                className="rounded-lg border border-slate-200 px-3 py-1.5 font-mono text-xs font-semibold text-slate-700 transition hover:bg-slate-100"
              >
                Insertar ε
              </button>

              <button
                type="button"
                onClick={handleAutoDetectSymbols}
                className="rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-100"
              >
                Detectar V y Σ desde el texto
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Panel de validación formal y clasificación de Chomsky */}
      <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-slate-800">
            Validación formal en tiempo real
          </h3>
          <span className="text-xs text-slate-500">
            {validation.isValid
              ? 'Sin errores de sintaxis ni de símbolos'
              : `${validation.errors.length} error(es) encontrado(s)`}
          </span>
        </div>

        {validation.errors.length > 0 && (
          <div className="rounded-lg border border-red-200 bg-red-50 p-3">
            <p className="text-xs font-bold uppercase tracking-wide text-red-700">
              Errores formales
            </p>
            <ul className="mt-1.5 list-disc space-y-1 pl-5 text-xs text-red-700">
              {validation.errors.map((err, idx) => (
                <li key={`err-${idx}`}>{err}</li>
              ))}
            </ul>
          </div>
        )}

        {validation.warnings.length > 0 && (
          <div className="rounded-lg border border-amber-200 bg-amber-50 p-3">
            <p className="text-xs font-bold uppercase tracking-wide text-amber-800">
              Advertencias
            </p>
            <ul className="mt-1.5 list-disc space-y-1 pl-5 text-xs text-amber-800">
              {validation.warnings.map((warn, idx) => (
                <li key={`warn-${idx}`}>{warn}</li>
              ))}
            </ul>
          </div>
        )}

        {validation.isValid && validation.chomskyType === 'REGULAR' && (
          <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-900">
            <strong>Clasificación: Tipo 3 (Regular).</strong> Todas las
            producciones cumplen formato{' '}
            {validation.regularLinearity === 'LEFT_LINEAR'
              ? 'lineal izquierdo'
              : 'lineal derecho'}
            . Puede reconocerse con un Autómata Finito Determinista (AFD).
          </div>
        )}

        {validation.isValid && validation.chomskyType === 'CONTEXT_FREE' && (
          <div className="rounded-lg border border-indigo-200 bg-indigo-50 p-3 text-xs text-indigo-950">
            <p>
              <strong>Clasificación: Tipo 2 (Libre de Contexto).</strong>{' '}
              Requiere un Autómata con Pila (PDA) o algoritmo CYK. Las
              siguientes producciones rompen la regularidad:
            </p>
            <ul className="mt-2 space-y-1">
              {validation.nonRegularProductions.map((detail) => (
                <li
                  key={`${detail.index}-${detail.rule}`}
                  className="flex flex-wrap items-baseline gap-2"
                >
                  <code className="rounded bg-white px-1.5 py-0.5 font-mono font-semibold text-indigo-800">
                    {detail.rule}
                  </code>
                  <span className="text-indigo-900">{detail.reason}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>

      {/* Barra de guardado y visibilidad */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-t border-slate-200 pt-4">
        <label className="inline-flex items-center gap-2 text-sm text-slate-700">
          <input
            type="checkbox"
            checked={draft.isPublic}
            onChange={(e) =>
              onChangeDraft({ ...draft, isPublic: e.target.checked })
            }
            className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
          />
          <span>Visible públicamente en la biblioteca</span>
        </label>

        <div className="flex flex-wrap items-center gap-2">
          {!isAuthenticated ? (
            <button
              type="button"
              onClick={onRequestAuth}
              className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-indigo-700"
            >
              Inicia sesión para guardar
            </button>
          ) : canUpdateExisting ? (
            <>
              <button
                type="button"
                disabled={saving || !validation.isValid}
                onClick={() => handleTriggerSave('create')}
                className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50"
              >
                Guardar como copia
              </button>
              <button
                type="button"
                disabled={saving || !validation.isValid}
                onClick={() => handleTriggerSave('update')}
                className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {saving ? 'Guardando...' : 'Actualizar gramática'}
              </button>
            </>
          ) : (
            <button
              type="button"
              disabled={saving || !validation.isValid}
              onClick={() => handleTriggerSave('create')}
              className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {saving
                ? 'Guardando...'
                : draft.isTemplate
                  ? 'Guardar como copia propia'
                  : 'Guardar gramática'}
            </button>
          )}
        </div>
      </div>
    </section>
  );
}

let draftSyncCounter = 1;

export function createDraftFromRecord(
  grammar: GrammarRecord,
  asCopy = false
): GrammarDraft {
  draftSyncCounter += 1;
  return {
    syncKey: draftSyncCounter,
    editingId: asCopy ? null : grammar.id,
    isTemplate: asCopy ? false : grammar.isTemplate,
    title: asCopy ? `${grammar.title} (copia)` : grammar.title,
    description: grammar.description ?? '',
    isPublic: asCopy ? false : grammar.isPublic,
    definition: {
      nonTerminals: [...grammar.definitionJson.nonTerminals],
      terminals: [...grammar.definitionJson.terminals],
      startSymbol: grammar.definitionJson.startSymbol,
      productions: grammar.definitionJson.productions.map((prod) => ({
        left: prod.left,
        right: [...prod.right],
      })),
    },
  };
}

export function createEmptyDraft(): GrammarDraft {
  draftSyncCounter += 1;
  return {
    syncKey: draftSyncCounter,
    editingId: null,
    isTemplate: false,
    title: '',
    description: '',
    isPublic: false,
    definition: {
      nonTerminals: ['S'],
      terminals: ['a', 'b'],
      startSymbol: 'S',
      productions: [
        { left: 'S', right: ['a', 'S', 'b'] },
        { left: 'S', right: [] },
      ],
    },
  };
}
