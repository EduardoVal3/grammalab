import { useCallback, useEffect, useState } from 'react';
import { useSession } from '../../context/SessionContext';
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
  OFFICIAL_TEMPLATE_GRAMMARS,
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

  const [grammars, setGrammars] = useState<GrammarRecord[]>(
    OFFICIAL_TEMPLATE_GRAMMARS
  );
  const [dataSource, setDataSource] = useState<'api' | 'local-stub'>(
    'local-stub'
  );
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [draft, setDraft] = useState<GrammarDraft>(() =>
    createDraftFromRecord(OFFICIAL_TEMPLATE_GRAMMARS[0])
  );
  const [notice, setNotice] = useState<NoticeState | null>(null);

  const showNotice = useCallback(
    (message: string, variant: 'success' | 'error' = 'success') => {
      setNotice({ message, variant });
    },
    []
  );

  const refreshLibrary = useCallback(async () => {
    setLoading(true);
    try {
      const result = await listGrammars(user?.id ?? null);
      setGrammars(result.grammars);
      setDataSource(result.source);
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : 'No se pudo cargar la biblioteca de gramáticas.';
      showNotice(message, 'error');
    } finally {
      setLoading(false);
    }
  }, [user?.id, showNotice]);

  useEffect(() => {
    void refreshLibrary();
  }, [refreshLibrary]);

  function handleSelectGrammar(grammar: GrammarRecord) {
    setDraft(createDraftFromRecord(grammar, false));
    setNotice(null);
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
      const result =
        mode === 'update' && draft.editingId && !draft.isTemplate
          ? await updateGrammar(draft.editingId, payload)
          : await createGrammar(payload, user.id);

      setDraft(createDraftFromRecord(result.grammar, false));
      await refreshLibrary();

      const suffix =
        result.source === 'local-stub'
          ? ' (almacenada localmente hasta integrar /api/grammars)'
          : '';
      showNotice(
        mode === 'update'
          ? `Gramática "${result.grammar.title}" actualizada${suffix}.`
          : `Gramática "${result.grammar.title}" guardada${suffix}.`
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
          dataSource={dataSource}
          onSelect={handleSelectGrammar}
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
          onNotify={showNotice}
        />
      </div>
    </div>
  );
}
