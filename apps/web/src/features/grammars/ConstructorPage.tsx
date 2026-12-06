import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
} from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import {
  inferDefinitionFromText,
  parseProductionsFromText,
  tokenizeRightHandSide,
  validateAndClassifyGrammar,
  type Grammar,
  type Production,
} from '@grammalab/formal-engine';
import { ApiError } from '../../api/client';
import { useAuthModal } from '../../components/layout/AppShell';
import { useSession } from '../../context/SessionContext';
import { PaperButton } from '../../components/ui/PaperControls';
import {
  AlertPinIcon,
  ArrowRightIcon,
  CheckSealIcon,
  CopyFoldIcon,
  DownloadTrayIcon,
  PlusMarkIcon,
  TrashCutIcon,
  UploadTrayIcon,
} from '../../components/ui/PaperIcons';
import GrammarLibraryPanel, {
  type OriginFilter,
  type TypeFilter,
} from './GrammarLibraryPanel';
import {
  OFFICIAL_GRAMMAR_RECORDS,
  MAX_IMPORTED_GRAMMAR_BYTES,
  createGrammar,
  deleteGrammar,
  fetchGrammars,
  grammarToText,
  parseImportedGrammarJson,
  parseSymbolList,
  serializeGrammarJson,
  updateGrammar,
  type GrammarRecord,
} from './grammarService';

type EditorTab = 'text' | 'guided';

interface ConstructorLocationState {
  grammarId?: string;
  draft?: {
    title: string;
    description?: string;
    grammar: Grammar;
  };
}

interface GuidedProductionRow {
  id: string;
  left: string;
  rightText: string;
}

function makeRowId(): string {
  return `prod-${Math.random().toString(36).slice(2, 9)}`;
}

function productionsToGuidedRows(productions: Production[]): GuidedProductionRow[] {
  if (productions.length === 0) {
    return [{ id: makeRowId(), left: 'S', rightText: 'ε' }];
  }
  return productions.map((p) => ({
    id: makeRowId(),
    left: p.left,
    rightText: p.right.length === 0 ? 'ε' : p.right.join(' '),
  }));
}

function buildGrammarFromGuided(
  nonTerminalsRaw: string,
  terminalsRaw: string,
  startSymbol: string,
  rows: GuidedProductionRow[],
): Grammar {
  const nonTerminals = parseSymbolList(nonTerminalsRaw);
  const terminals = parseSymbolList(terminalsRaw);
  const knownSymbols = [...nonTerminals, ...terminals];

  const productions: Production[] = [];
  for (const row of rows) {
    const left = row.left.trim();
    const rightRaw = row.rightText.trim();
    if (!left && !rightRaw) continue;
    const alts = rightRaw.split('|');
    for (const alt of alts) {
      productions.push({
        left,
        right: tokenizeRightHandSide(alt, knownSymbols),
      });
    }
  }

  return {
    nonTerminals,
    terminals,
    startSymbol: startSymbol.trim() || nonTerminals[0] || '',
    productions,
  };
}

export default function ConstructorPage() {
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const openAuthModal = useAuthModal();
  const { user, isAuthenticated } = useSession();

  const incomingState = (location.state ?? null) as ConstructorLocationState | null;
  const incomingDraft = incomingState?.draft ?? null;
  const requestedGrammarId =
    incomingDraft ? null : incomingState?.grammarId || searchParams.get('grammarId') || null;
  const initialRecord = incomingDraft
    ? null
    : OFFICIAL_GRAMMAR_RECORDS.find((g) => g.id === requestedGrammarId) ??
      OFFICIAL_GRAMMAR_RECORDS[0];
  const initialGrammar: Grammar =
    incomingDraft?.grammar ??
    initialRecord?.definitionJson ??
    OFFICIAL_GRAMMAR_RECORDS[0].definitionJson;

  const [grammars, setGrammars] = useState<GrammarRecord[]>(OFFICIAL_GRAMMAR_RECORDS);
  const [loadingList, setLoadingList] = useState(true);
  const [offlineNotice, setOfflineNotice] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [originFilter, setOriginFilter] = useState<OriginFilter>('ALL');
  const [typeFilter, setTypeFilter] = useState<TypeFilter>('ALL');

  const [selectedRecord, setSelectedRecord] = useState<GrammarRecord | null>(initialRecord);
  const [editorTab, setEditorTab] = useState<EditorTab>('text');

  // Editable draft fields
  const [title, setTitle] = useState(
    incomingDraft?.title ?? initialRecord?.title ?? OFFICIAL_GRAMMAR_RECORDS[0].title,
  );
  const [description, setDescription] = useState(
    incomingDraft?.description ?? initialRecord?.description ?? '',
  );
  const [isPublic, setIsPublic] = useState(initialRecord?.isPublic ?? false);

  const [textRules, setTextRules] = useState(() => grammarToText(initialGrammar));
  const [nonTerminalsRaw, setNonTerminalsRaw] = useState(
    initialGrammar.nonTerminals.join(', '),
  );
  const [terminalsRaw, setTerminalsRaw] = useState(initialGrammar.terminals.join(', '));
  const [startSymbol, setStartSymbol] = useState(initialGrammar.startSymbol);
  const [guidedRows, setGuidedRows] = useState<GuidedProductionRow[]>(() =>
    productionsToGuidedRows(initialGrammar.productions),
  );
  const hydratedRequestedIdRef = useRef<string | null>(
    requestedGrammarId && initialRecord?.id === requestedGrammarId ? requestedGrammarId : null,
  );

  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [pendingAction, setPendingAction] = useState<
    | { kind: 'select'; record: GrammarRecord }
    | { kind: 'new' }
    | null
  >(null);
  const [baselineSignature, setBaselineSignature] = useState<string>(() =>
    JSON.stringify({
      title: incomingDraft?.title ?? initialRecord?.title ?? OFFICIAL_GRAMMAR_RECORDS[0].title,
      description: incomingDraft?.description ?? initialRecord?.description ?? '',
      isPublic: initialRecord?.isPublic ?? false,
      grammar: initialGrammar,
    }),
  );
  const [feedback, setFeedback] = useState<{
    tone: 'success' | 'error' | 'info';
    text: string;
  } | null>(null);

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const loadRecordIntoEditor = useCallback((record: GrammarRecord) => {
    setSelectedRecord(record);
    setTitle(record.title);
    setDescription(record.description ?? '');
    setIsPublic(record.isPublic);
    setTextRules(grammarToText(record.definitionJson));
    setNonTerminalsRaw(record.definitionJson.nonTerminals.join(', '));
    setTerminalsRaw(record.definitionJson.terminals.join(', '));
    setStartSymbol(record.definitionJson.startSymbol);
    setGuidedRows(productionsToGuidedRows(record.definitionJson.productions));
    setBaselineSignature(
      JSON.stringify({
        title: record.title,
        description: record.description ?? '',
        isPublic: record.isPublic,
        grammar: {
          nonTerminals: record.definitionJson.nonTerminals,
          terminals: record.definitionJson.terminals,
          startSymbol: record.definitionJson.startSymbol,
          productions: record.definitionJson.productions,
        },
      }),
    );
    setPendingAction(null);
    setConfirmDelete(false);
    setFeedback(null);
  }, []);

  const loadLibrary = useCallback(async () => {
    setLoadingList(true);
    setOfflineNotice(null);
    try {
      const list = await fetchGrammars();
      if (list.length > 0) {
        setGrammars(list);
      } else {
        setGrammars(OFFICIAL_GRAMMAR_RECORDS);
      }
    } catch {
      setGrammars(OFFICIAL_GRAMMAR_RECORDS);
      setOfflineNotice(
        'Mostrando las 6 plantillas oficiales sin conexión al catálogo guardado.',
      );
    } finally {
      setLoadingList(false);
    }
  }, []);

  useEffect(() => {
    loadLibrary();
  }, [loadLibrary, user?.id]);

  // If navigated from /simulador with a saved/public grammarId not in the 6 official templates, select it once loaded
  useEffect(() => {
    if (!requestedGrammarId || hydratedRequestedIdRef.current === requestedGrammarId) return;
    const match = grammars.find((g) => g.id === requestedGrammarId);
    if (match) {
      hydratedRequestedIdRef.current = requestedGrammarId;
      loadRecordIntoEditor(match);
    }
  }, [grammars, requestedGrammarId, loadRecordIntoEditor]);

  const isReadOnlyTemplate = Boolean(selectedRecord?.isTemplate);
  const isOwnSaved = Boolean(
    selectedRecord &&
      !selectedRecord.isTemplate &&
      user &&
      selectedRecord.ownerId === user.id,
  );
  const isForeignPublic = Boolean(
    selectedRecord &&
      !selectedRecord.isTemplate &&
      (!user || selectedRecord.ownerId !== user.id),
  );
  const isLocked = isReadOnlyTemplate || isForeignPublic;

  // Compute live formal Grammar + syntax errors + formal validation
  const { activeGrammar, syntaxErrors } = useMemo(() => {
    if (editorTab === 'text') {
      const inferred = inferDefinitionFromText(textRules, startSymbol);
      return {
        activeGrammar: {
          nonTerminals: inferred.nonTerminals,
          terminals: inferred.terminals,
          startSymbol: inferred.startSymbol,
          productions: inferred.productions,
        } satisfies Grammar,
        syntaxErrors: inferred.syntaxErrors,
      };
    }

    const grammar = buildGrammarFromGuided(
      nonTerminalsRaw,
      terminalsRaw,
      startSymbol,
      guidedRows,
    );
    const known = [...grammar.nonTerminals, ...grammar.terminals];
    const check = parseProductionsFromText(grammarToText(grammar), known);
    return { activeGrammar: grammar, syntaxErrors: check.syntaxErrors };
  }, [editorTab, textRules, nonTerminalsRaw, terminalsRaw, startSymbol, guidedRows]);

  const validation = useMemo(
    () => validateAndClassifyGrammar(activeGrammar),
    [activeGrammar],
  );

  const canSaveValid =
    validation.isValid && syntaxErrors.length === 0 && title.trim().length > 0;

  const isDirty = useMemo(() => {
    if (isLocked) return false;
    const currentSig = JSON.stringify({
      title,
      description,
      isPublic,
      grammar: activeGrammar,
    });
    return currentSig !== baselineSignature;
  }, [isLocked, title, description, isPublic, activeGrammar, baselineSignature]);

  function handleSwitchEditorTab(nextTab: EditorTab) {
    if (nextTab === editorTab) return;
    if (nextTab === 'guided') {
      setNonTerminalsRaw(activeGrammar.nonTerminals.join(', '));
      setTerminalsRaw(activeGrammar.terminals.join(', '));
      setStartSymbol(activeGrammar.startSymbol);
      setGuidedRows(productionsToGuidedRows(activeGrammar.productions));
    } else {
      setTextRules(grammarToText(activeGrammar));
    }
    setEditorTab(nextTab);
  }

  function applyNewDraft() {
    const freshGrammar: Grammar = {
      nonTerminals: ['S'],
      terminals: ['a', 'b'],
      startSymbol: 'S',
      productions: [
        { left: 'S', right: ['a', 'S'] },
        { left: 'S', right: ['b'] },
      ],
    };
    setSelectedRecord(null);
    setTitle('Nueva gramática');
    setDescription('');
    setIsPublic(false);
    setTextRules('S -> aS | b');
    setNonTerminalsRaw('S');
    setTerminalsRaw('a, b');
    setStartSymbol('S');
    setGuidedRows([
      { id: makeRowId(), left: 'S', rightText: 'a S' },
      { id: makeRowId(), left: 'S', rightText: 'b' },
    ]);
    setBaselineSignature(
      JSON.stringify({
        title: 'Nueva gramática',
        description: '',
        isPublic: false,
        grammar: freshGrammar,
      }),
    );
    setPendingAction(null);
    setConfirmDelete(false);
    setFeedback({
      tone: 'info',
      text: 'Borrador nuevo listo. Edita las producciones y valida en tiempo real.',
    });
  }

  function handleRequestSelectGrammar(record: GrammarRecord) {
    if (selectedRecord?.id === record.id) return;
    if (isDirty) {
      setPendingAction({ kind: 'select', record });
      return;
    }
    loadRecordIntoEditor(record);
  }

  function handleNewGrammar() {
    if (isDirty) {
      setPendingAction({ kind: 'new' });
      return;
    }
    applyNewDraft();
  }

  function handleForkSelected() {
    if (!selectedRecord) return;
    const baseTitle = selectedRecord.title.replace(/\s*\(copia\)$/i, '');
    setSelectedRecord(null);
    setTitle(`${baseTitle} (Copia)`);
    setDescription('');
    setIsPublic(false);
    setConfirmDelete(false);
    setFeedback({
      tone: 'info',
      text: 'Copia editable creada. Ya puedes modificar símbolos y guardar tu propia versión.',
    });
  }

  function insertSymbolAtCursor(symbol: string) {
    if (isLocked) return;
    const textarea = textareaRef.current;
    if (!textarea) {
      setTextRules((prev) => `${prev}${symbol}`);
      return;
    }
    const start = textarea.selectionStart ?? textRules.length;
    const end = textarea.selectionEnd ?? textRules.length;
    const next = `${textRules.slice(0, start)}${symbol}${textRules.slice(end)}`;
    setTextRules(next);
    window.requestAnimationFrame(() => {
      textarea.focus();
      const pos = start + symbol.length;
      textarea.setSelectionRange(pos, pos);
    });
  }

  async function handleSave() {
    setFeedback(null);
    if (!isAuthenticated) {
      setFeedback({
        tone: 'info',
        text: 'Inicia sesión o crea una cuenta para guardar esta gramática en tu biblioteca personal. Tu borrador permanecerá intacto.',
      });
      openAuthModal('login');
      return;
    }

    if (!title.trim()) {
      setFeedback({ tone: 'error', text: 'Escribe un nombre para la gramática antes de guardar.' });
      return;
    }

    if (!validation.isValid || syntaxErrors.length > 0) {
      setFeedback({
        tone: 'error',
        text: 'Corrige primero los errores formales o de sintaxis señalados abajo.',
      });
      return;
    }

    setSaving(true);
    try {
      const payload = {
        title: title.trim(),
        description: description.trim() || undefined,
        definitionJson: activeGrammar,
        isPublic,
      };

      const saved =
        isOwnSaved && selectedRecord
          ? await updateGrammar(selectedRecord.id, payload)
          : await createGrammar(payload);

      await loadLibrary();
      loadRecordIntoEditor(saved);
      setFeedback({
        tone: 'success',
        text: isOwnSaved
          ? 'Cambios guardados correctamente en tu biblioteca.'
          : 'Gramática guardada correctamente en tu biblioteca.',
      });
    } catch (err) {
      setFeedback({
        tone: 'error',
        text:
          err instanceof ApiError
            ? err.message
            : 'No pudimos guardar la gramática en este momento.',
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleConfirmDelete() {
    if (!isOwnSaved || !selectedRecord) return;
    setSaving(true);
    try {
      await deleteGrammar(selectedRecord.id);
      const remaining = grammars.filter((g) => g.id !== selectedRecord.id);
      setGrammars(remaining.length > 0 ? remaining : OFFICIAL_GRAMMAR_RECORDS);
      loadRecordIntoEditor(remaining[0] ?? OFFICIAL_GRAMMAR_RECORDS[0]);
      setFeedback({ tone: 'success', text: 'Gramática eliminada de tu biblioteca.' });
    } catch (err) {
      setFeedback({
        tone: 'error',
        text:
          err instanceof ApiError
            ? err.message
            : 'No pudimos eliminar la gramática en este momento.',
      });
    } finally {
      setSaving(false);
      setConfirmDelete(false);
    }
  }

  function handleExportJson() {
    const content = serializeGrammarJson(title, description, activeGrammar);
    const blob = new Blob([content], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const slug = (title || 'gramatica')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `${slug || 'gramatica'}.json`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
  }

  function handleImportFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (file.size > MAX_IMPORTED_GRAMMAR_BYTES) {
      setFeedback({
        tone: 'error',
        text: 'El archivo seleccionado supera el límite permitido (256 KB).',
      });
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      try {
        const imported = parseImportedGrammarJson(String(reader.result ?? ''));
        setSelectedRecord(null);
        setTitle(imported.title);
        setDescription(imported.description);
        setIsPublic(false);
        setTextRules(grammarToText(imported.grammar));
        setNonTerminalsRaw(imported.grammar.nonTerminals.join(', '));
        setTerminalsRaw(imported.grammar.terminals.join(', '));
        setStartSymbol(imported.grammar.startSymbol);
        setGuidedRows(productionsToGuidedRows(imported.grammar.productions));
        setFeedback({
          tone: 'success',
          text: `Gramática «${imported.title}» importada como borrador editable.`,
        });
      } catch (err) {
        setFeedback({
          tone: 'error',
          text:
            err instanceof Error
              ? err.message
              : 'No se pudo leer el archivo JSON seleccionado.',
        });
      }
    };
    reader.readAsText(file);
  }

  function handleOpenInSimulator() {
    const engine = validation.chomskyType === 'REGULAR' ? 'DFA' : 'PDA';
    navigate(
      selectedRecord
        ? `/simulador?grammarId=${selectedRecord.id}&engine=${engine}`
        : `/simulador?engine=${engine}`,
      {
        state: {
          grammarId: selectedRecord?.id,
          grammar: activeGrammar,
          title,
          description,
          engine,
        },
      },
    );
  }

  const chomskyBadge = useMemo(() => {
    if (!validation.isValid || syntaxErrors.length > 0) {
      return {
        tone: 'error' as const,
        label: 'Revisa la definición',
      };
    }
    if (validation.chomskyType === 'REGULAR') {
      const lin =
        validation.regularLinearity === 'LEFT_LINEAR'
          ? 'Lineal izquierda'
          : 'Lineal derecha';
      return {
        tone: 'regular' as const,
        label: `Tipo 3 · Regular (${lin})`,
      };
    }
    return {
      tone: 'cfg' as const,
      label: 'Tipo 2 · Libre de contexto',
    };
  }, [validation, syntaxErrors.length]);

  const parsedNonTerminals = useMemo(
    () =>
      editorTab === 'text'
        ? activeGrammar.nonTerminals
        : parseSymbolList(nonTerminalsRaw),
    [editorTab, activeGrammar.nonTerminals, nonTerminalsRaw],
  );

  return (
    <main className="px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
      {/* Compact Operate Header */}
      <div className="flex flex-col justify-between gap-4 border-b border-[var(--kraft-seam)]/55 pb-5 sm:flex-row sm:items-end">
        <div>
          <h1 className="type-display ink-pressed text-4xl text-[var(--ink-charcoal)] sm:text-5xl">
            Constructor de gramáticas
          </h1>
          <p className="mt-2 max-w-[66ch] text-sm leading-relaxed text-[var(--ink-charcoal)] sm:text-base">
            Define una gramática formal{' '}
            <span className="type-mono font-semibold">G = (V, Σ, P, S)</span> por texto o formulario,
            verifica su clasificación en la Jerarquía de Chomsky en vivo y llévala al simulador.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={fileInputRef}
            id="grammar-import-file"
            name="grammarImportFile"
            type="file"
            accept=".json,application/json"
            aria-label="Importar archivo de gramática en formato JSON"
            onChange={handleImportFile}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="surface-pulp-tab inline-flex cursor-pointer items-center gap-1.5 rounded-[1px] px-3 py-2 text-xs font-bold text-[var(--ink-charcoal)] hover:bg-[var(--pulp-bright)]"
          >
            <UploadTrayIcon className="h-3.5 w-3.5" />
            <span>Importar JSON</span>
          </button>
          <button
            type="button"
            onClick={handleExportJson}
            className="surface-pulp-tab inline-flex cursor-pointer items-center gap-1.5 rounded-[1px] px-3 py-2 text-xs font-bold text-[var(--ink-charcoal)] hover:bg-[var(--pulp-bright)]"
          >
            <DownloadTrayIcon className="h-3.5 w-3.5" />
            <span>Exportar JSON</span>
          </button>
        </div>
      </div>

      {/* Asymmetric Two-Column Operate Workbench */}
      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-[330px_minmax(0,1fr)] lg:items-start">
        <GrammarLibraryPanel
          grammars={grammars}
          selectedId={selectedRecord?.id ?? null}
          currentUserId={user?.id ?? null}
          loading={loadingList}
          offlineNotice={offlineNotice}
          search={search}
          originFilter={originFilter}
          typeFilter={typeFilter}
          onSearchChange={setSearch}
          onOriginFilterChange={setOriginFilter}
          onTypeFilterChange={setTypeFilter}
          onSelectGrammar={handleRequestSelectGrammar}
          onNewGrammar={handleNewGrammar}
          onRetryFetch={loadLibrary}
        />

        {/* Primary Pulp Working Sheet (zero nested cards) */}
        <section
          aria-label="Editor y validador de gramática"
          className="surface-pulp relative rounded-[1px] p-5 sm:p-7"
        >
          <span aria-hidden="true" className="slot-notch-top" />

          {/* Status & Classification Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--kraft-rule)] pb-4">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`inline-flex items-center gap-1.5 rounded-[1px] border px-2.5 py-1 text-xs font-bold ${
                  chomskyBadge.tone === 'error'
                    ? 'border-[var(--crimson-fold)]/55 bg-[var(--crimson-tint)] text-[var(--crimson-deep)]'
                    : chomskyBadge.tone === 'regular'
                      ? 'border-[var(--forest-accept)]/50 bg-[var(--forest-tint)] text-[var(--forest-accept)]'
                      : 'border-[var(--kraft-seam)]/55 bg-[var(--pulp-shaded)] text-[var(--ink-charcoal)]'
                }`}
              >
                {chomskyBadge.tone === 'error' ? (
                  <AlertPinIcon className="h-3.5 w-3.5" />
                ) : (
                  <CheckSealIcon className="h-3.5 w-3.5" />
                )}
                <span>{chomskyBadge.label}</span>
              </span>

              <span className="type-mono text-xs font-semibold text-[var(--ink-muted)]">
                |V| = {activeGrammar.nonTerminals.length} · |Σ| = {activeGrammar.terminals.length} · |P| = {activeGrammar.productions.length}
              </span>
            </div>

            {isLocked && (
              <button
                type="button"
                onClick={handleForkSelected}
                className="surface-pulp-tab inline-flex cursor-pointer items-center gap-1.5 rounded-[1px] px-3 py-1.5 text-xs font-bold text-[var(--crimson-deep)] hover:bg-[var(--pulp-bright)]"
              >
                <CopyFoldIcon className="h-3.5 w-3.5" />
                <span>Crear copia editable</span>
              </button>
            )}
          </div>

          {pendingAction && (
            <div
              role="alert"
              className="mt-3 flex flex-wrap items-center justify-between gap-2 border-y border-[var(--crimson-fold)]/55 bg-[var(--crimson-tint)] px-3.5 py-2.5 text-xs text-[var(--crimson-deep)]"
            >
              <span className="font-semibold">
                Tienes cambios sin guardar en el borrador actual. ¿Deseas descartarlos?
              </span>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    if (pendingAction.kind === 'select') {
                      loadRecordIntoEditor(pendingAction.record);
                    } else {
                      applyNewDraft();
                    }
                  }}
                  className="cursor-pointer font-bold underline hover:text-[var(--ink-charcoal)]"
                >
                  Descartar y continuar
                </button>
                <button
                  type="button"
                  onClick={() => setPendingAction(null)}
                  className="cursor-pointer font-bold text-[var(--ink-charcoal)] hover:underline"
                >
                  Seguir editando
                </button>
              </div>
            </div>
          )}

          {isLocked && (
            <p className="mt-3 border-y border-[var(--kraft-rule)] bg-[var(--pulp-shaded)]/60 px-3 py-2 text-xs font-medium text-[var(--ink-charcoal)]">
              {isReadOnlyTemplate
                ? 'Las plantillas oficiales son de solo lectura para conservar su referencia. Pulsa «Crear copia editable» si deseas experimentar con cambios.'
                : 'Esta gramática pertenece a otro estudiante. Crea una copia editable para modificarla.'}
            </p>
          )}

          {feedback && (
            <div
              role={feedback.tone === 'error' ? 'alert' : 'status'}
              className={`mt-4 rounded-[1px] border px-3.5 py-2.5 text-xs font-semibold ${
                feedback.tone === 'error'
                  ? 'border-[var(--crimson-fold)]/60 bg-[var(--crimson-tint)] text-[var(--crimson-deep)]'
                  : feedback.tone === 'success'
                    ? 'border-[var(--forest-accept)]/55 bg-[var(--forest-tint)] text-[var(--forest-accept)]'
                    : 'border-[var(--kraft-seam)]/55 bg-[var(--pulp-shaded)] text-[var(--ink-charcoal)]'
              }`}
            >
              {feedback.text}
            </div>
          )}

          {/* Metadata Inputs */}
          <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="grammar-title"
                className="block text-xs font-bold text-[var(--ink-charcoal)]"
              >
                Nombre de la gramática
              </label>
              <input
                id="grammar-title"
                name="title"
                type="text"
                value={title}
                disabled={isLocked}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Ej. Cadenas con número par de a"
                className="mt-1.5 w-full rounded-[1px] border border-[var(--kraft-seam)]/55 bg-[var(--pulp-bright)] px-3.5 py-2 text-sm font-semibold text-[var(--ink-charcoal)] shadow-[var(--shadow-recess)] disabled:opacity-75"
              />
            </div>

            <div>
              <label
                htmlFor="grammar-desc"
                className="block text-xs font-bold text-[var(--ink-charcoal)]"
              >
                Descripción breve
              </label>
              <input
                id="grammar-desc"
                name="description"
                type="text"
                value={description}
                disabled={isLocked}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Qué lenguaje describe esta gramática"
                className="mt-1.5 w-full rounded-[1px] border border-[var(--kraft-seam)]/55 bg-[var(--pulp-bright)] px-3.5 py-2 text-sm text-[var(--ink-charcoal)] shadow-[var(--shadow-recess)] disabled:opacity-75"
              />
            </div>
          </div>

          {/* Dual Input Mode Switcher */}
          <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-b border-[var(--kraft-rule)] pb-3">
            <div
              className="inline-flex border border-[var(--kraft-rule)] bg-[var(--pulp-shaded)] p-0.5 text-xs"
              role="tablist"
              aria-label="Modo de edición de producciones"
            >
              <button
                type="button"
                role="tab"
                aria-selected={editorTab === 'text'}
                onClick={() => handleSwitchEditorTab('text')}
                className={`cursor-pointer px-3.5 py-1.5 font-bold transition ${
                  editorTab === 'text'
                    ? 'bg-[var(--pulp-bright)] text-[var(--ink-charcoal)] shadow-[0_1px_2px_rgba(30,21,10,0.18)]'
                    : 'text-[var(--ink-muted)] hover:text-[var(--ink-charcoal)]'
                }`}
              >
                Editor textual rápido
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={editorTab === 'guided'}
                onClick={() => handleSwitchEditorTab('guided')}
                className={`cursor-pointer px-3.5 py-1.5 font-bold transition ${
                  editorTab === 'guided'
                    ? 'bg-[var(--pulp-bright)] text-[var(--ink-charcoal)] shadow-[0_1px_2px_rgba(30,21,10,0.18)]'
                    : 'text-[var(--ink-muted)] hover:text-[var(--ink-charcoal)]'
                }`}
              >
                Formulario guiado
              </button>
            </div>

            {editorTab === 'text' && !isLocked && (
              <div className="flex items-center gap-1.5">
                <span className="text-xs font-semibold text-[var(--ink-muted)]">
                  Insertar:
                </span>
                {[' -> ', ' | ', 'ε'].map((sym) => (
                  <button
                    key={sym}
                    type="button"
                    onClick={() => insertSymbolAtCursor(sym)}
                    className="type-mono cursor-pointer rounded-[1px] border border-[var(--kraft-seam)]/50 bg-[var(--pulp-bright)] px-2 py-1 text-xs font-bold text-[var(--ink-charcoal)] hover:bg-[var(--pulp-shaded)]"
                  >
                    {sym.trim()}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Editor Panel */}
          {editorTab === 'text' ? (
            <div className="mt-4">
              <label
                htmlFor="grammar-rules-textarea"
                className="block text-xs font-bold text-[var(--ink-charcoal)]"
              >
                Reglas de producción (una por línea; usa ε, lambda o &apos;&apos; para la cadena vacía)
              </label>
              <textarea
                ref={textareaRef}
                id="grammar-rules-textarea"
                name="productionsText"
                rows={7}
                value={textRules}
                disabled={isLocked}
                onChange={(e) => setTextRules(e.target.value)}
                spellCheck={false}
                placeholder={'S -> aSb | ε'}
                className="type-mono mt-2 w-full rounded-[1px] border border-[var(--kraft-seam)]/60 bg-[var(--pulp-bright)] p-3.5 text-sm leading-relaxed text-[var(--ink-charcoal)] shadow-[var(--shadow-recess)] disabled:opacity-80"
              />
              <p className="mt-1.5 mb-0 text-xs text-[var(--ink-muted)]">
                Separa símbolos compuestos con espacios si tienen más de un carácter (ej. <span className="type-mono">id + id</span>).
              </p>

              {/* Live Inferred Tuple Summary */}
              <div className="mt-3 grid grid-cols-1 gap-2 border-t border-[var(--kraft-rule)] pt-3 text-xs sm:grid-cols-3">
                <div>
                  <span className="font-bold text-[var(--ink-muted)]">No terminales (V): </span>
                  <span className="type-mono font-bold text-[var(--ink-charcoal)]">
                    {activeGrammar.nonTerminals.length > 0
                      ? `{ ${activeGrammar.nonTerminals.join(', ')} }`
                      : '∅'}
                  </span>
                </div>
                <div>
                  <span className="font-bold text-[var(--ink-muted)]">Terminales (Σ): </span>
                  <span className="type-mono font-bold text-[var(--ink-charcoal)]">
                    {activeGrammar.terminals.length > 0
                      ? `{ ${activeGrammar.terminals.join(', ')} }`
                      : '∅'}
                  </span>
                </div>
                <div>
                  <span className="font-bold text-[var(--ink-muted)]">Símbolo inicial (S): </span>
                  <span className="type-mono font-bold text-[var(--crimson-deep)]">
                    {activeGrammar.startSymbol || '—'}
                  </span>
                </div>
              </div>
            </div>
          ) : (
            <div className="mt-4 space-y-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label
                    htmlFor="guided-v"
                    className="block text-xs font-bold text-[var(--ink-charcoal)]"
                  >
                    No terminales (V)
                  </label>
                  <input
                    id="guided-v"
                    name="nonTerminals"
                    type="text"
                    value={nonTerminalsRaw}
                    disabled={isLocked}
                    onChange={(e) => setNonTerminalsRaw(e.target.value)}
                    placeholder="S, A, B"
                    className="type-mono mt-1.5 w-full rounded-[1px] border border-[var(--kraft-seam)]/55 bg-[var(--pulp-bright)] px-3 py-2 text-xs font-bold text-[var(--ink-charcoal)] shadow-[var(--shadow-recess)] disabled:opacity-75"
                  />
                </div>
                <div>
                  <label
                    htmlFor="guided-sigma"
                    className="block text-xs font-bold text-[var(--ink-charcoal)]"
                  >
                    Terminales (Σ)
                  </label>
                  <input
                    id="guided-sigma"
                    name="terminals"
                    type="text"
                    value={terminalsRaw}
                    disabled={isLocked}
                    onChange={(e) => setTerminalsRaw(e.target.value)}
                    placeholder="a, b"
                    className="type-mono mt-1.5 w-full rounded-[1px] border border-[var(--kraft-seam)]/55 bg-[var(--pulp-bright)] px-3 py-2 text-xs font-bold text-[var(--ink-charcoal)] shadow-[var(--shadow-recess)] disabled:opacity-75"
                  />
                </div>
                <div>
                  <label
                    htmlFor="guided-start"
                    className="block text-xs font-bold text-[var(--ink-charcoal)]"
                  >
                    Símbolo inicial (S)
                  </label>
                  <select
                    id="guided-start"
                    name="startSymbol"
                    value={startSymbol}
                    disabled={isLocked}
                    onChange={(e) => setStartSymbol(e.target.value)}
                    className="type-mono mt-1.5 w-full rounded-[1px] border border-[var(--kraft-seam)]/55 bg-[var(--pulp-bright)] px-3 py-2 text-xs font-bold text-[var(--ink-charcoal)] shadow-[var(--shadow-recess)] disabled:opacity-75"
                  >
                    {parsedNonTerminals.length === 0 ? (
                      <option value="">Define V primero</option>
                    ) : (
                      parsedNonTerminals.map((nt) => (
                        <option key={nt} value={nt}>
                          {nt}
                        </option>
                      ))
                    )}
                  </select>
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[var(--ink-charcoal)]">
                    Producciones (P)
                  </span>
                  {!isLocked && (
                    <button
                      type="button"
                      onClick={() =>
                        setGuidedRows((rows) => [
                          ...rows,
                          { id: makeRowId(), left: startSymbol || 'S', rightText: '' },
                        ])
                      }
                      className="inline-flex cursor-pointer items-center gap-1 text-xs font-bold text-[var(--crimson-deep)] hover:underline"
                    >
                      <PlusMarkIcon className="h-3.5 w-3.5" />
                      <span>Añadir producción</span>
                    </button>
                  )}
                </div>

                <div className="mt-2 space-y-2">
                  {guidedRows.map((row, idx) => (
                    <div key={row.id} className="flex items-center gap-2">
                      <input
                        id={`guided-left-${row.id}`}
                        name={`guided-left-${idx + 1}`}
                        type="text"
                        aria-label={`No terminal de la producción ${idx + 1}`}
                        value={row.left}
                        disabled={isLocked}
                        onChange={(e) =>
                          setGuidedRows((prev) =>
                            prev.map((r) =>
                              r.id === row.id ? { ...r, left: e.target.value } : r,
                            ),
                          )
                        }
                        className="type-mono w-16 rounded-[1px] border border-[var(--kraft-seam)]/55 bg-[var(--pulp-bright)] px-2.5 py-2 text-center text-xs font-bold text-[var(--ink-charcoal)] shadow-[var(--shadow-recess)] disabled:opacity-75"
                      />
                      <span className="type-mono text-sm font-bold text-[var(--ink-muted)]">
                        →
                      </span>
                      <input
                        id={`guided-right-${row.id}`}
                        name={`guided-right-${idx + 1}`}
                        type="text"
                        aria-label={`Lado derecho de la producción ${idx + 1}`}
                        value={row.rightText}
                        disabled={isLocked}
                        onChange={(e) =>
                          setGuidedRows((prev) =>
                            prev.map((r) =>
                              r.id === row.id ? { ...r, rightText: e.target.value } : r,
                            ),
                          )
                        }
                        placeholder="a S b o ε"
                        className="type-mono flex-1 rounded-[1px] border border-[var(--kraft-seam)]/55 bg-[var(--pulp-bright)] px-3 py-2 text-xs font-bold text-[var(--ink-charcoal)] shadow-[var(--shadow-recess)] disabled:opacity-75"
                      />
                      {!isLocked && (
                        <>
                          <button
                            type="button"
                            onClick={() =>
                              setGuidedRows((prev) =>
                                prev.map((r) =>
                                  r.id === row.id ? { ...r, rightText: 'ε' } : r,
                                ),
                              )
                            }
                            title="Establecer como cadena vacía ε"
                            className="type-mono cursor-pointer rounded-[1px] border border-[var(--kraft-seam)]/45 bg-[var(--pulp-bright)] px-2 py-1.5 text-xs font-bold text-[var(--ink-charcoal)] hover:bg-[var(--pulp-shaded)]"
                          >
                            ε
                          </button>
                          <button
                            type="button"
                            disabled={guidedRows.length <= 1}
                            onClick={() =>
                              setGuidedRows((prev) => prev.filter((r) => r.id !== row.id))
                            }
                            aria-label={`Eliminar producción ${idx + 1}`}
                            className="cursor-pointer rounded-[1px] p-1.5 text-[var(--ink-muted)] hover:bg-[var(--crimson-tint)] hover:text-[var(--crimson-deep)] disabled:opacity-35"
                          >
                            <TrashCutIcon className="h-4 w-4" />
                          </button>
                        </>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Live Validation & Structural Classification Readout */}
          <div className="mt-6 border-t border-[var(--kraft-rule)] pt-4">
            <h2 className="text-sm font-bold text-[var(--ink-charcoal)]">
              Análisis formal en tiempo real
            </h2>

            {syntaxErrors.length === 0 && validation.errors.length === 0 ? (
              <div className="mt-2 space-y-2 text-xs leading-relaxed text-[var(--ink-muted)]">
                {validation.chomskyType === 'REGULAR' ? (
                  <p className="m-0 text-pretty font-medium text-[var(--forest-accept)]">
                    Gramática válida y regular ({validation.regularLinearity === 'LEFT_LINEAR' ? 'lineal izquierda' : 'lineal derecha'}). Puede convertirse directamente a un autómata finito determinista (AFD).
                  </p>
                ) : (
                  <div>
                    <p className="m-0 text-pretty font-medium text-[var(--ink-charcoal)]">
                      Gramática válida libre de contexto (Tipo 2). Las siguientes reglas superan la forma regular:
                    </p>
                    {validation.nonRegularProductions.length > 0 && (
                      <ul className="mt-2 space-y-1 pl-4 list-disc">
                        {validation.nonRegularProductions.slice(0, 4).map((item) => (
                          <li key={`${item.index}-${item.rule}`}>
                            <span className="type-mono font-bold text-[var(--ink-charcoal)]">
                              {item.rule}
                            </span>
                            : {item.reason}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}

                {validation.warnings.length > 0 && (
                  <div className="border-t border-[var(--kraft-rule)] pt-2 text-xs text-[var(--ink-charcoal)]">
                    <strong className="block font-bold">Advertencias estructurales:</strong>
                    <ul className="mt-1 space-y-0.5 pl-4 list-disc">
                      {validation.warnings.map((w, i) => (
                        <li key={i}>{w}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            ) : (
              <ul
                role="alert"
                className="mt-2 space-y-1.5 rounded-[1px] border border-[var(--crimson-fold)]/55 bg-[var(--crimson-tint)] px-3.5 py-3 text-xs font-medium text-[var(--crimson-deep)]"
              >
                {[...syntaxErrors, ...validation.errors].map((err, idx) => (
                  <li key={idx}>{err}</li>
                ))}
              </ul>
            )}
          </div>

          {/* Persistence & Simulator Action Footer */}
          <div className="mt-6 flex flex-wrap items-center justify-between gap-4 border-t border-[var(--kraft-rule)] pt-5">
            <div className="flex flex-wrap items-center gap-3">
              {isLocked ? (
                <PaperButton variant="secondary" onClick={handleForkSelected}>
                  <span className="inline-flex items-center gap-1.5">
                    <CopyFoldIcon className="h-3.5 w-3.5" />
                    <span>Crear copia editable</span>
                  </span>
                </PaperButton>
              ) : (
                <>
                  <label
                    htmlFor="grammar-is-public"
                    className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-[var(--ink-charcoal)]"
                  >
                    <input
                      id="grammar-is-public"
                      name="isPublic"
                      type="checkbox"
                      checked={isPublic}
                      onChange={(e) => setIsPublic(e.target.checked)}
                      className="h-4 w-4 accent-[var(--crimson-fold)]"
                    />
                    <span>Visible para otros estudiantes</span>
                  </label>

                  <PaperButton
                    variant="primary"
                    withRivet
                    disabled={saving || (!canSaveValid && isAuthenticated)}
                    onClick={handleSave}
                  >
                    {saving
                      ? 'Guardando...'
                      : isOwnSaved
                        ? 'Guardar cambios'
                        : isAuthenticated
                          ? 'Guardar gramática'
                          : 'Iniciar sesión y guardar'}
                  </PaperButton>
                </>
              )}

              {isOwnSaved && (
                confirmDelete ? (
                  <div className="inline-flex items-center gap-2 rounded-[1px] border border-[var(--crimson-fold)] bg-[var(--crimson-tint)] px-2.5 py-1.5 text-xs">
                    <span className="font-bold text-[var(--crimson-deep)]">¿Eliminar?</span>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={handleConfirmDelete}
                      className="cursor-pointer font-bold text-[var(--crimson-deep)] underline"
                    >
                      Sí, eliminar
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(false)}
                      className="cursor-pointer font-semibold text-[var(--ink-charcoal)]"
                    >
                      Cancelar
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(true)}
                    className="inline-flex cursor-pointer items-center gap-1 text-xs font-bold text-[var(--crimson-deep)] hover:underline"
                  >
                    <TrashCutIcon className="h-3.5 w-3.5" />
                    <span>Eliminar</span>
                  </button>
                )
              )}
            </div>

            <PaperButton
              variant="ink"
              disabled={!validation.isValid || syntaxErrors.length > 0}
              onClick={handleOpenInSimulator}
            >
              <span className="inline-flex items-center gap-1.5">
                <span>Abrir en simulador</span>
                <ArrowRightIcon className="h-4 w-4" />
              </span>
            </PaperButton>
          </div>
        </section>
      </div>
    </main>
  );
}
