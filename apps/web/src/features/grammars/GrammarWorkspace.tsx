import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useSession } from '../../context/SessionContext';
import type { SimulatorLocationState } from '../simulator/SimulatorWorkspace';
import GrammarConstructor, {
  createDraftFromRecord,
  createEmptyDraft,
  type GrammarDraft,
} from './GrammarConstructor';
import GrammarLibrary from './GrammarLibrary';
import {
  buildGrammarJsonExport,
  createGrammar,
  deleteGrammar,
  downloadGrammarAsJson,
  listGrammars,
  updateGrammar,
} from './grammarService';
import type { GrammarRecord, SaveGrammarInput } from './types';

interface GrammarWorkspaceProps {
  onRequestAuth: () => void;
}

interface NoticeState {
  message: string;
  variant: 'success' | 'error';
}

export default function GrammarWorkspace({
  onRequestAuth,
}: GrammarWorkspaceProps) {
  const { user, isAuthenticated } = useSession();
  const navigate = useNavigate();

  const [grammars, setGrammars] = useState<GrammarRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [draft, setDraft] = useState<GrammarDraft>(() => createEmptyDraft());
  const [notice, setNotice] = useState<NoticeState | null>(null);
  const initializedRef = useRef(false);

  const showNotice = useCallback(
    (message: string, variant: 'success' | 'error' = 'success') => {
      setNotice({ message, variant });
    },
    []
  );

  const refreshLibrary = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const loaded = await listGrammars();
      setGrammars(loaded);
      if (!initializedRef.current && loaded.length > 0) {
        initializedRef.current = true;
        setDraft((prev) =>
          prev.editingId === null && !prev.title.trim()
            ? createDraftFromRecord(loaded[0], false)
            : prev
        );
      }
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : 'No se pudo cargar la biblioteca de gramáticas.';
      setLoadError(message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshLibrary();
  }, [refreshLibrary, user?.id]);

  function handleSelectGrammar(grammar: GrammarRecord) {
    setDraft(createDraftFromRecord(grammar, false));
    setNotice(null);
  }

  function handleSimulateRecord(grammar: GrammarRecord) {
    const state: SimulatorLocationState = {
      grammarId: grammar.id,
      grammar: grammar.definitionJson,
      title: grammar.title,
      description: grammar.description ?? '',
    };
    navigate(`/simulador?grammarId=${encodeURIComponent(grammar.id)}`, {
      state,
    });
  }

  function handleSimulateDraft() {
    const matched = draft.editingId
      ? grammars.find((g) => g.id === draft.editingId)
      : undefined;
    const isUnchangedFromMatched =
      matched !== undefined &&
      JSON.stringify({
        nonTerminals: matched.definitionJson.nonTerminals,
        terminals: matched.definitionJson.terminals,
        startSymbol: matched.definitionJson.startSymbol,
        productions: matched.definitionJson.productions,
      }) === JSON.stringify(draft.definition);

    const state: SimulatorLocationState = {
      grammarId: isUnchangedFromMatched ? matched.id : undefined,
      grammar: isUnchangedFromMatched
        ? matched.definitionJson
        : draft.definition,
      title: draft.title.trim() || 'Gramática del Constructor',
      description: draft.description.trim(),
    };
    navigate(
      isUnchangedFromMatched
        ? `/simulador?grammarId=${encodeURIComponent(matched.id)}`
        : '/simulador',
      { state }
    );
  }

  function handleDuplicateGrammar(grammar: GrammarRecord) {
    setDraft(createDraftFromRecord(grammar, true));
    showNotice(
      `Copia creada a partir de "${grammar.title}". Edítala y guárdala cuando estés listo.`
    );
  }

  function handleResetNew() {
    setDraft(createEmptyDraft());
    setNotice(null);
  }

  function handleExportRecord(grammar: GrammarRecord) {
    const exported = buildGrammarJsonExport(
      grammar.title,
      grammar.description ?? '',
      grammar.type,
      grammar.definitionJson
    );
    downloadGrammarAsJson(exported);
    showNotice(`"${grammar.title}" exportada en JSON.`);
  }

  async function handleSaveGrammar(
    payload: SaveGrammarInput,
    mode: 'create' | 'update'
  ) {
    if (!user) {
      onRequestAuth();
      return;
    }

    setSaving(true);
    try {
      const saved =
        mode === 'update' && draft.editingId && !draft.isTemplate
          ? await updateGrammar(draft.editingId, payload)
          : await createGrammar(payload);

      setDraft(createDraftFromRecord(saved, false));
      await refreshLibrary();

      showNotice(
        mode === 'update'
          ? `Gramática "${saved.title}" actualizada.`
          : `Gramática "${saved.title}" guardada.`
      );
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : 'No se pudo guardar la gramática.';
      showNotice(message, 'error');
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteGrammar(grammar: GrammarRecord) {
    if (grammar.isTemplate) {
      showNotice('Las plantillas oficiales no se pueden eliminar.', 'error');
      return;
    }

    const confirmed = window.confirm(
      `¿Eliminar la gramática "${grammar.title}"? Esta acción no se puede deshacer.`
    );
    if (!confirmed) {
      return;
    }

    try {
      await deleteGrammar(grammar.id);
      if (draft.editingId === grammar.id) {
        setDraft(createEmptyDraft());
      }
      await refreshLibrary();
      showNotice(`Gramática "${grammar.title}" eliminada.`);
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : 'No se pudo eliminar la gramática.';
      showNotice(message, 'error');
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <span className="text-xs font-semibold uppercase tracking-widest text-indigo-600">
            Módulo 2 · Laboratorio de Gramáticas
          </span>
          <h1 className="mt-1 text-2xl font-bold text-slate-900 sm:text-3xl">
            Biblioteca y Constructor de Gramáticas
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Explora plantillas oficiales, diseña gramáticas Tipo 3 o Tipo 2 con
            validación instantánea y gestiona tus archivos JSON.
          </p>
        </div>
      </div>

      {notice && (
        <div
          role="status"
          className={`flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm ${
            notice.variant === 'error'
              ? 'border-red-200 bg-red-50 text-red-800'
              : 'border-emerald-200 bg-emerald-50 text-emerald-800'
          }`}
        >
          <span>{notice.message}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="text-xs font-semibold opacity-70 hover:opacity-100"
            aria-label="Cerrar aviso"
          >
            ✕
          </button>
        </div>
      )}

      <div className="grid items-start gap-6 lg:grid-cols-[360px_minmax(0,1fr)]">
        <GrammarLibrary
          grammars={grammars}
          selectedId={draft.editingId}
          currentUserId={user?.id ?? null}
          loading={loading}
          loadError={loadError}
          onRetry={() => void refreshLibrary()}
          onSelect={handleSelectGrammar}
          onSimulate={handleSimulateRecord}
          onDuplicate={handleDuplicateGrammar}
          onDelete={(grammar) => void handleDeleteGrammar(grammar)}
          onExport={handleExportRecord}
          onCreateNew={handleResetNew}
        />

        <GrammarConstructor
          draft={draft}
          isAuthenticated={isAuthenticated}
          saving={saving}
          onChangeDraft={setDraft}
          onSave={(payload, mode) => void handleSaveGrammar(payload, mode)}
          onRequestAuth={onRequestAuth}
          onResetNew={handleResetNew}
          onSimulate={handleSimulateDraft}
          onNotify={showNotice}
        />
      </div>
    </div>
  );
}
