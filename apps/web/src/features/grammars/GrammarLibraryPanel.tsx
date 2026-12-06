import type { GrammarType } from '@grammalab/formal-engine';
import {
  PlusMarkIcon,
  SearchLensIcon,
} from '../../components/ui/PaperIcons';
import {
  formatGrammarSingleLine,
  type GrammarRecord,
} from './grammarService';

export type OriginFilter = 'ALL' | 'TEMPLATES' | 'MINE';
export type TypeFilter = 'ALL' | GrammarType;

interface GrammarLibraryPanelProps {
  grammars: GrammarRecord[];
  selectedId: string | null;
  currentUserId: string | null;
  loading: boolean;
  offlineNotice: string | null;
  search: string;
  originFilter: OriginFilter;
  typeFilter: TypeFilter;
  onSearchChange: (value: string) => void;
  onOriginFilterChange: (value: OriginFilter) => void;
  onTypeFilterChange: (value: TypeFilter) => void;
  onSelectGrammar: (record: GrammarRecord) => void;
  onNewGrammar: () => void;
  onRetryFetch: () => void;
}

export default function GrammarLibraryPanel({
  grammars,
  selectedId,
  currentUserId,
  loading,
  offlineNotice,
  search,
  originFilter,
  typeFilter,
  onSearchChange,
  onOriginFilterChange,
  onTypeFilterChange,
  onSelectGrammar,
  onNewGrammar,
  onRetryFetch,
}: GrammarLibraryPanelProps) {
  const filtered = grammars.filter((item) => {
    if (originFilter === 'TEMPLATES' && !item.isTemplate) return false;
    if (originFilter === 'MINE' && (!currentUserId || item.ownerId !== currentUserId)) {
      return false;
    }
    if (typeFilter !== 'ALL' && item.type !== typeFilter) return false;
    if (search.trim().length > 0) {
      const q = search.trim().toLowerCase();
      const hay = `${item.title} ${item.description ?? ''} ${formatGrammarSingleLine(item.definitionJson)}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  return (
    <aside
      aria-label="Biblioteca de gramáticas"
      className="ledger-ruled relative flex flex-col rounded-[1px] p-5"
    >
      <span aria-hidden="true" className="slot-notch-top" />

      <div className="flex items-center justify-between gap-2 border-b-2 border-[var(--ink-charcoal)]/80 pb-3">
        <h2 className="type-display text-2xl text-[var(--ink-charcoal)]">
          Biblioteca
        </h2>
        <button
          type="button"
          onClick={onNewGrammar}
          className="surface-crimson inline-flex cursor-pointer items-center gap-1.5 rounded-[1px] px-3 py-1.5 text-xs font-bold hover:brightness-105"
        >
          <PlusMarkIcon className="h-3.5 w-3.5" />
          <span>Nueva</span>
        </button>
      </div>

      {/* Search Field */}
      <div className="mt-3.5">
        <label htmlFor="library-search" className="sr-only">
          Buscar gramática por nombre o regla
        </label>
        <div className="relative flex items-center rounded-[1px] border border-[var(--kraft-seam)]/55 bg-[var(--pulp-bright)] px-3 py-2 shadow-[var(--shadow-recess)] focus-within:ring-2 focus-within:ring-[var(--crimson-fold)]">
          <SearchLensIcon className="mr-2 h-4 w-4 shrink-0 text-[var(--ink-subtle)]" />
          <input
            id="library-search"
            name="librarySearch"
            type="search"
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Buscar gramática o símbolo..."
            className="w-full bg-transparent text-xs font-medium text-[var(--ink-charcoal)] outline-none placeholder:text-[var(--ink-subtle)]"
          />
        </div>
      </div>

      {/* Origin & Type Filters */}
      <div className="mt-3 space-y-2">
        <div
          className="grid grid-cols-3 border border-[var(--kraft-rule)] bg-[var(--pulp-shaded)] p-0.5 text-xs"
          role="group"
          aria-label="Filtrar por origen"
        >
          {(
            [
              { id: 'ALL', label: 'Todas' },
              { id: 'TEMPLATES', label: 'Plantillas' },
              { id: 'MINE', label: 'Mías' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => onOriginFilterChange(tab.id)}
              aria-pressed={originFilter === tab.id}
              className={`cursor-pointer py-1 font-bold transition ${
                originFilter === tab.id
                  ? 'bg-[var(--pulp-bright)] text-[var(--ink-charcoal)] shadow-[0_1px_2px_rgba(30,21,10,0.18)]'
                  : 'text-[var(--ink-muted)] hover:text-[var(--ink-charcoal)]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div
          className="grid grid-cols-3 gap-1.5"
          role="group"
          aria-label="Filtrar por tipo de Chomsky"
        >
          {(
            [
              { id: 'ALL', label: 'Todos' },
              { id: 'REGULAR', label: 'Tipo 3' },
              { id: 'CONTEXT_FREE', label: 'Tipo 2' },
            ] as const
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => onTypeFilterChange(opt.id)}
              aria-pressed={typeFilter === opt.id}
              className={`cursor-pointer rounded-[1px] border px-2 py-1 text-center text-xs font-bold transition ${
                typeFilter === opt.id
                  ? 'border-[var(--ink-charcoal)] bg-[var(--ink-charcoal)] text-[var(--pulp-bright)]'
                  : 'border-[var(--kraft-seam)]/45 bg-[var(--pulp-base)] text-[var(--ink-charcoal)] hover:bg-[var(--pulp-bright)]'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {offlineNotice && (
        <div className="mt-3 border-y border-[var(--kraft-rule)] bg-[var(--pulp-shaded)]/55 px-2.5 py-2 text-xs text-[var(--ink-charcoal)]">
          <p className="m-0">{offlineNotice}</p>
          <button
            type="button"
            onClick={onRetryFetch}
            className="mt-1 cursor-pointer font-bold text-[var(--crimson-deep)] underline"
          >
            Reintentar carga
          </button>
        </div>
      )}

      {/* Grammar List or Matte Paper Skeleton */}
      <div className="mt-3.5 max-h-[680px] overflow-y-auto pr-0.5">
        {loading ? (
          <div className="space-y-2.5 py-2" aria-label="Cargando biblioteca">
            {[0, 1, 2, 3].map((idx) => (
              <div
                key={idx}
                className="h-14 animate-pulse rounded-[1px] bg-[var(--pulp-shaded)]"
              />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="border-t border-[var(--kraft-rule)] py-6 text-center text-xs text-[var(--ink-muted)]">
            <p className="m-0 font-semibold text-[var(--ink-charcoal)]">
              {originFilter === 'MINE'
                ? 'Aún no tienes gramáticas guardadas.'
                : 'No encontramos gramáticas con esos filtros.'}
            </p>
            <p className="mt-1">
              {originFilter === 'MINE'
                ? 'Crea una nueva o duplica cualquier plantilla oficial para empezar.'
                : 'Ajusta la búsqueda o limpia los filtros activos.'}
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-[var(--kraft-rule)]">
            {filtered.map((item) => {
              const isSelected = selectedId === item.id;
              const isMine = Boolean(currentUserId && item.ownerId === currentUserId);
              return (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => onSelectGrammar(item)}
                    className={`w-full cursor-pointer px-2.5 py-3 text-left transition-colors ${
                      isSelected
                        ? 'bg-[var(--crimson-tint)]/75 text-[var(--ink-charcoal)]'
                        : 'hover:bg-[var(--pulp-shaded)]/70'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span
                        className={`text-sm font-bold leading-snug ${
                          isSelected ? 'text-[var(--crimson-deep)]' : 'text-[var(--ink-charcoal)]'
                        }`}
                      >
                        {item.title}
                      </span>
                    </div>
                    <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                      <span className="rounded-[1px] border border-[var(--kraft-seam)]/45 bg-[var(--pulp-shaded)] px-1.5 py-0.5 text-xs font-bold text-[var(--ink-charcoal)]">
                        {item.type === 'REGULAR' ? 'Tipo 3 · Regular' : 'Tipo 2 · Libre de contexto'}
                      </span>
                      <span className="text-xs font-semibold text-[var(--ink-muted)]">
                        {item.isTemplate ? 'Plantilla' : isMine ? (item.isPublic ? 'Propia · Pública' : 'Propia · Privada') : 'Comunidad'}
                      </span>
                    </div>
                    <p className="type-mono mt-1.5 mb-0 truncate text-xs text-[var(--ink-muted)]">
                      {formatGrammarSingleLine(item.definitionJson)}
                    </p>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </aside>
  );
}
