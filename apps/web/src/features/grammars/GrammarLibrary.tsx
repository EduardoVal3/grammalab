import { useMemo, useState } from 'react';
import type { GrammarRecord, GrammarType } from './types';

type TypeFilter = 'ALL' | GrammarType;
type OriginFilter = 'ALL' | 'TEMPLATES' | 'MINE';

interface GrammarLibraryProps {
  grammars: GrammarRecord[];
  selectedId: string | null;
  currentUserId: string | null;
  loading: boolean;
  loadError: string | null;
  onRetry: () => void;
  onSelect: (grammar: GrammarRecord) => void;
  onSimulate: (grammar: GrammarRecord) => void;
  onDuplicate: (grammar: GrammarRecord) => void;
  onDelete: (grammar: GrammarRecord) => void;
  onExport: (grammar: GrammarRecord) => void;
  onCreateNew: () => void;
}

export default function GrammarLibrary({
  grammars,
  selectedId,
  currentUserId,
  loading,
  loadError,
  onRetry,
  onSelect,
  onSimulate,
  onDuplicate,
  onDelete,
  onExport,
  onCreateNew,
}: GrammarLibraryProps) {
  const [typeFilter, setTypeFilter] = useState<TypeFilter>('ALL');
  const [originFilter, setOriginFilter] = useState<OriginFilter>('ALL');
  const [search, setSearch] = useState('');

  const filteredGrammars = useMemo(() => {
    const query = search.trim().toLowerCase();

    return grammars.filter((grammar) => {
      if (typeFilter !== 'ALL' && grammar.type !== typeFilter) {
        return false;
      }

      if (originFilter === 'TEMPLATES' && !grammar.isTemplate) {
        return false;
      }

      if (
        originFilter === 'MINE' &&
        (grammar.isTemplate || !currentUserId || grammar.ownerId !== currentUserId)
      ) {
        return false;
      }

      if (query) {
        const haystack =
          `${grammar.title} ${grammar.description ?? ''}`.toLowerCase();
        if (!haystack.includes(query)) {
          return false;
        }
      }

      return true;
    });
  }, [grammars, typeFilter, originFilter, search, currentUserId]);

  return (
    <aside className="flex flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900">
            Biblioteca de gramáticas
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Plantillas oficiales y gramáticas guardadas.
          </p>
        </div>

        <button
          type="button"
          onClick={onCreateNew}
          className="shrink-0 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-indigo-700"
        >
          + Nueva
        </button>
      </div>

      {loadError && (
        <div className="mt-3 flex items-center justify-between gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
          <span>{loadError}</span>
          <button
            type="button"
            onClick={onRetry}
            className="shrink-0 rounded border border-red-300 bg-white px-2 py-0.5 font-semibold text-red-700 transition hover:bg-red-100"
          >
            Reintentar
          </button>
        </div>
      )}

      <div className="mt-4 space-y-3">
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Buscar por título o descripción..."
          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-800 outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
          aria-label="Buscar gramáticas"
        />

        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filtrar por tipo de Chomsky">
          {(
            [
              { value: 'ALL', label: 'Todos los tipos' },
              { value: 'REGULAR', label: 'Tipo 3 (Regular)' },
              { value: 'CONTEXT_FREE', label: 'Tipo 2 (GLC)' },
            ] as const
          ).map((option) => (
            <button
              key={option.value}
              type="button"
              onClick={() => setTypeFilter(option.value)}
              className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                typeFilter === option.value
                  ? 'bg-indigo-600 text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {option.label}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-3 rounded-lg bg-slate-100 p-1 text-xs">
          {(
            [
              { value: 'ALL', label: 'Todas' },
              { value: 'TEMPLATES', label: 'Oficiales' },
              { value: 'MINE', label: 'Propias' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.value}
              type="button"
              onClick={() => setOriginFilter(tab.value)}
              className={`rounded-md py-1.5 font-semibold transition ${
                originFilter === tab.value
                  ? 'bg-white text-indigo-700 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-4 max-h-[560px] space-y-3 overflow-y-auto pr-1">
        {loading ? (
          <p className="py-8 text-center text-sm text-slate-500">
            Cargando biblioteca...
          </p>
        ) : filteredGrammars.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-5 text-center">
            <p className="text-sm font-medium text-slate-700">
              No hay gramáticas que coincidan.
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {originFilter === 'MINE' && !currentUserId
                ? 'Inicia sesión para crear y consultar tus propias gramáticas.'
                : 'Prueba cambiando los filtros o crea una nueva gramática.'}
            </p>
          </div>
        ) : (
          filteredGrammars.map((grammar) => {
            const isSelected = grammar.id === selectedId;
            const isOwner =
              !grammar.isTemplate &&
              currentUserId !== null &&
              grammar.ownerId === currentUserId;

            return (
              <article
                key={grammar.id}
                className={`rounded-xl border p-3.5 transition ${
                  isSelected
                    ? 'border-indigo-400 bg-indigo-50/50 ring-1 ring-indigo-200'
                    : 'border-slate-200 bg-white hover:border-slate-300'
                }`}
              >
                <div className="flex flex-wrap items-center gap-1.5">
                  <span
                    className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                      grammar.type === 'REGULAR'
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-indigo-100 text-indigo-800'
                    }`}
                  >
                    {grammar.type === 'REGULAR'
                      ? 'Tipo 3 · Regular'
                      : 'Tipo 2 · GLC'}
                  </span>

                  {grammar.isTemplate ? (
                    <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                      Plantilla oficial
                    </span>
                  ) : (
                    <span className="rounded-full bg-violet-100 px-2 py-0.5 text-[11px] font-medium text-violet-700">
                      {grammar.isPublic ? 'Propia · Pública' : 'Propia · Privada'}
                    </span>
                  )}
                </div>

                <h3 className="mt-2 text-sm font-bold text-slate-900">
                  {grammar.title}
                </h3>

                {grammar.description && (
                  <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-slate-500">
                    {grammar.description}
                  </p>
                )}

                <div className="mt-2 flex flex-wrap gap-2 font-mono text-[11px] text-slate-600">
                  <span>
                    V={`{${grammar.definitionJson.nonTerminals.join(',')}}`}
                  </span>
                  <span>
                    Σ={`{${grammar.definitionJson.terminals.join(',')}}`}
                  </span>
                  <span>{grammar.definitionJson.productions.length} reglas</span>
                </div>

                <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-2.5">
                  <button
                    type="button"
                    onClick={() => onSelect(grammar)}
                    className="rounded-md bg-indigo-600 px-2.5 py-1 text-xs font-semibold text-white transition hover:bg-indigo-700"
                  >
                    {isSelected ? 'Cargada' : 'Cargar'}
                  </button>

                  <button
                    type="button"
                    onClick={() => onSimulate(grammar)}
                    className="rounded-md border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-100"
                  >
                    Simular
                  </button>

                  <button
                    type="button"
                    onClick={() => onDuplicate(grammar)}
                    className="rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 transition hover:bg-slate-100"
                  >
                    Duplicar
                  </button>

                  <button
                    type="button"
                    onClick={() => onExport(grammar)}
                    className="rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 transition hover:bg-slate-100"
                  >
                    JSON
                  </button>

                  {isOwner && (
                    <button
                      type="button"
                      onClick={() => onDelete(grammar)}
                      className="ml-auto rounded-md border border-red-200 px-2.5 py-1 text-xs font-medium text-red-600 transition hover:bg-red-50"
                    >
                      Eliminar
                    </button>
                  )}
                </div>
              </article>
            );
          })
        )}
      </div>
    </aside>
  );
}
