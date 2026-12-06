import { useState } from 'react';
import type { CNFResult, CYKResult, DerivationNode } from '@grammalab/formal-engine';
import { AlertPinIcon, CheckSealIcon } from '../../components/ui/PaperIcons';
import { formatFormalNotation } from './simulatorEngine';

interface CykStageViewProps {
  cyk: CYKResult;
  cnf?: CNFResult;
  startSymbol: string;
}

type CykSubTab = 'tree' | 'table' | 'cnf';

function TreeBranch({
  node,
  path,
  collapsedPaths,
  onToggle,
  isRoot = false,
}: {
  node: DerivationNode;
  path: string;
  collapsedPaths: Set<string>;
  onToggle: (path: string) => void;
  isRoot?: boolean;
}) {
  const hasChildren = node.children.length > 0;
  const isCollapsed = collapsedPaths.has(path);

  return (
    <div className="flex flex-col items-center">
      {hasChildren ? (
        <button
          type="button"
          onClick={() => onToggle(path)}
          aria-expanded={!isCollapsed}
          title={isCollapsed ? 'Expandir subárbol' : 'Contraer subárbol'}
          className={`type-mono cursor-pointer rounded-[1px] border px-3 py-1 text-sm font-bold shadow-[var(--shadow-tab)] transition hover:-translate-y-px ${
            isRoot
              ? 'surface-crimson'
              : isCollapsed
                ? 'border-[var(--crimson-fold)]/65 bg-[var(--crimson-tint)] text-[var(--crimson-deep)]'
                : 'surface-pulp-tab text-[var(--ink-charcoal)]'
          }`}
        >
          {node.symbol}
          {isCollapsed && <span className="ml-1 text-xs">…</span>}
        </button>
      ) : (
        <span className="type-mono rounded-[1px] border border-[var(--forest-accept)]/55 bg-[var(--forest-tint)] px-2.5 py-1 text-sm font-bold text-[var(--forest-accept)]">
          {node.symbol || 'ε'}
        </span>
      )}

      {hasChildren && !isCollapsed && (
        <div className="relative mt-3 flex items-start justify-center gap-4 pt-3">
          {/* Top vertical stem */}
          <span
            aria-hidden="true"
            className="absolute top-0 left-1/2 h-3 w-px -translate-x-1/2 bg-[var(--kraft-seam)]"
          />
          {node.children.length > 1 && (
            <span
              aria-hidden="true"
              className="absolute top-3 left-6 right-6 h-px bg-[var(--kraft-seam)]"
            />
          )}
          {node.children.map((child, idx) => (
            <div key={`${path}-${idx}`} className="relative flex flex-col items-center pt-3">
              <span
                aria-hidden="true"
                className="absolute top-0 left-1/2 h-3 w-px -translate-x-1/2 bg-[var(--kraft-seam)]"
              />
              <TreeBranch
                node={child}
                path={`${path}.${idx}`}
                collapsedPaths={collapsedPaths}
                onToggle={onToggle}
              />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default function CykStageView({
  cyk,
  cnf,
  startSymbol,
}: CykStageViewProps) {
  const [subTab, setSubTab] = useState<CykSubTab>(cyk.accepted ? 'tree' : 'table');
  const [collapsedPaths, setCollapsedPaths] = useState<Set<string>>(() => new Set());
  const [selectedCell, setSelectedCell] = useState<{
    len: number;
    start: number;
    symbols: string[];
  } | null>(null);

  function togglePath(path: string) {
    setCollapsedPaths((prev) => {
      const next = new Set(prev);
      if (next.has(path)) next.delete(path);
      else next.add(path);
      return next;
    });
  }

  const n = cyk.input.length;

  return (
    <div className="flex flex-col bg-[var(--pulp-bright)] bg-[url('/textures/pulp-paper.png')] bg-[length:512px_512px]">
      {/* Top Bar: Sub-view tabs + Verdict */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--kraft-rule)] px-5 py-3.5 sm:px-6">
        <div
          className="inline-flex border border-[var(--kraft-rule)] bg-[var(--pulp-shaded)] p-0.5 text-xs"
          role="tablist"
          aria-label="Vistas del análisis CYK"
        >
          {(
            [
              { id: 'tree', label: 'Árbol de derivación' },
              { id: 'table', label: 'Tabla triangular' },
              { id: 'cnf', label: 'Forma Normal de Chomsky' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={subTab === tab.id}
              onClick={() => setSubTab(tab.id)}
              className={`cursor-pointer px-3 py-1.5 font-bold transition ${
                subTab === tab.id
                  ? 'bg-[var(--pulp-bright)] text-[var(--ink-charcoal)] shadow-[0_1px_2px_rgba(30,21,10,0.18)]'
                  : 'text-[var(--ink-muted)] hover:text-[var(--ink-charcoal)]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <span
          className={`inline-flex items-center gap-1.5 rounded-[1px] border px-2.5 py-1 text-xs font-bold ${
            cyk.accepted
              ? 'border-[var(--forest-accept)]/55 bg-[var(--forest-tint)] text-[var(--forest-accept)]'
              : 'border-[var(--crimson-fold)]/60 bg-[var(--crimson-tint)] text-[var(--crimson-deep)]'
          }`}
        >
          {cyk.accepted ? (
            <CheckSealIcon className="h-3.5 w-3.5" />
          ) : (
            <AlertPinIcon className="h-3.5 w-3.5" />
          )}
          {cyk.accepted ? 'Derivable (Aceptada)' : 'No derivable'}
        </span>
      </div>

      {/* Main Content Area on Bright Pulp */}
      <div className="min-h-[340px] p-5 sm:p-6">
        {subTab === 'tree' && (
          <div>
            {cyk.accepted && cyk.tree ? (
              <div>
                <div className="mb-4 flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--ink-muted)]">
                  <span>
                    Haz clic en cualquier no terminal para contraer o expandir su subárbol.
                  </span>
                  {collapsedPaths.size > 0 && (
                    <button
                      type="button"
                      onClick={() => setCollapsedPaths(new Set())}
                      className="cursor-pointer font-bold text-[var(--crimson-deep)] underline"
                    >
                      Expandir todo
                    </button>
                  )}
                </div>
                <div className="overflow-x-auto pb-4 pt-2">
                  <div className="inline-flex min-w-full justify-center">
                    <TreeBranch
                      node={cyk.tree}
                      path="root"
                      collapsedPaths={collapsedPaths}
                      onToggle={togglePath}
                      isRoot
                    />
                  </div>
                </div>
              </div>
            ) : cyk.accepted && n === 0 ? (
              <div className="flex flex-col items-center justify-center py-10 text-center">
                <span className="surface-crimson type-mono rounded-[1px] px-4 py-1.5 text-base font-bold">
                  {startSymbol}
                </span>
                <span className="my-2 h-6 w-px bg-[var(--kraft-seam)]" />
                <span className="type-mono rounded-[1px] border border-[var(--forest-accept)]/55 bg-[var(--forest-tint)] px-3 py-1 text-sm font-bold text-[var(--forest-accept)]">
                  ε
                </span>
                <p className="mt-4 max-w-[46ch] text-xs text-[var(--ink-muted)]">
                  La cadena vacía ε es derivable directamente desde el símbolo inicial {startSymbol}.
                </p>
              </div>
            ) : (
              <div className="py-10 text-center">
                <p className="m-0 text-sm font-bold text-[var(--crimson-deep)]">
                  No existe árbol de derivación para esta cadena.
                </p>
                <p className="mx-auto mt-2 max-w-[48ch] text-xs leading-relaxed text-[var(--ink-muted)]">
                  El símbolo inicial <strong className="type-mono">{startSymbol}</strong> no
                  aparece en la celda superior de la tabla CYK. Revisa la pestaña «Tabla triangular»
                  o el panel de diagnóstico para ver la corrección mínima sugerida.
                </p>
              </div>
            )}
          </div>
        )}

        {subTab === 'table' && (
          <div>
            {cyk.table.length === 0 ? (
              <p className="py-8 text-center text-xs text-[var(--ink-muted)]">
                {n === 0
                  ? 'La cadena vacía ε se evalúa directamente mediante la anulabilidad del símbolo inicial sin construir tabla triangular.'
                  : 'No fue posible construir la tabla CYK porque la cadena contiene símbolos fuera del alfabeto.'}
              </p>
            ) : (
              <div className="space-y-4">
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-center text-xs">
                    <tbody>
                      {Array.from({ length: n }, (_, revIdx) => {
                        const len = n - revIdx;
                        const row = cyk.table[len - 1] ?? [];
                        return (
                          <tr key={len}>
                            <th className="type-mono w-14 border border-[var(--kraft-rule)] bg-[var(--pulp-shaded)] px-2 py-2 text-left font-bold text-[var(--ink-muted)]">
                              L={len}
                            </th>
                            {row.map((cellSymbols, startIdx) => {
                              const isTopCell = len === n && startIdx === 0;
                              const isSelected =
                                selectedCell?.len === len && selectedCell?.start === startIdx;
                              return (
                                <td
                                  key={`${len}-${startIdx}`}
                                  className="border border-[var(--kraft-rule)] p-0"
                                >
                                  <button
                                    type="button"
                                    aria-pressed={isSelected}
                                    aria-label={`Subcadena longitud ${len}, inicio ${startIdx}: ${cellSymbols.length > 0 ? cellSymbols.join(', ') : 'vacío'}`}
                                    onClick={() =>
                                      setSelectedCell({
                                        len,
                                        start: startIdx,
                                        symbols: cellSymbols,
                                      })
                                    }
                                    className={`type-mono flex h-10 w-full min-w-[3.5rem] cursor-pointer items-center justify-center px-2 font-bold transition ${
                                      isTopCell
                                        ? cyk.accepted
                                          ? 'bg-[var(--forest-tint)] text-[var(--forest-accept)]'
                                          : 'bg-[var(--crimson-tint)] text-[var(--crimson-deep)]'
                                        : isSelected
                                          ? 'bg-[var(--ink-charcoal)] text-[var(--pulp-bright)]'
                                          : cellSymbols.length > 0
                                            ? 'bg-[var(--pulp-bright)] text-[var(--ink-charcoal)] hover:bg-[var(--pulp-shaded)]'
                                            : 'bg-[var(--pulp-base)]/60 text-[var(--ink-subtle)]'
                                    }`}
                                  >
                                    {cellSymbols.length > 0 ? cellSymbols.join(', ') : '∅'}
                                  </button>
                                </td>
                              );
                            })}
                          </tr>
                        );
                      })}
                      {/* Input symbols baseline */}
                      <tr>
                        <th className="border border-[var(--kraft-rule)] bg-[var(--pulp-shaded)] px-2 py-2 text-left font-bold text-[var(--ink-muted)]">
                          w
                        </th>
                        {cyk.input.map((sym, idx) => (
                          <td
                            key={`${sym}-${idx}`}
                            className="type-mono border border-[var(--kraft-rule)] bg-[var(--pulp-shaded)] py-2 font-bold text-[var(--ink-charcoal)]"
                          >
                            {sym}
                          </td>
                        ))}
                      </tr>
                    </tbody>
                  </table>
                </div>

                {selectedCell && (
                  <div
                    aria-live="polite"
                    className="border-t border-[var(--kraft-rule)] pt-3 text-xs text-[var(--ink-charcoal)]"
                  >
                    Subcadena{' '}
                    <strong className="type-mono">
                      «{cyk.input.slice(selectedCell.start, selectedCell.start + selectedCell.len).join('')}»
                    </strong>{' '}
                    (longitud {selectedCell.len}, inicio {selectedCell.start}):{' '}
                    <span className="type-mono font-bold">
                      {selectedCell.symbols.length > 0
                        ? `{ ${selectedCell.symbols.join(', ')} }`
                        : '∅ (ningún no terminal la deriva)'}
                    </span>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {subTab === 'cnf' && (
          <div>
            {cnf ? (
              <div className="space-y-3 text-xs">
                <p className="m-0 text-[var(--ink-muted)]">
                  Reglas equivalentes en Forma Normal de Chomsky ({cnf.grammar.productions.length}{' '}
                  producciones; {cnf.acceptsEmpty ? 'acepta ε' : 'no acepta ε'}):
                </p>
                <div className="grid grid-cols-1 gap-1.5 border-t border-[var(--kraft-rule)] pt-3 sm:grid-cols-2">
                  {cnf.grammar.productions.map((p, idx) => (
                    <div
                      key={idx}
                      className="type-mono rounded-[1px] border border-[var(--kraft-rule)] bg-[var(--pulp-base)] px-2.5 py-1.5 font-semibold text-[var(--ink-charcoal)]"
                    >
                      {formatFormalNotation(p.left)} →{' '}
                      {p.right.length === 0 ? 'ε' : p.right.map(formatFormalNotation).join(' ')}
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <p className="text-xs text-[var(--ink-muted)]">
                No se generó conversión a Forma Normal de Chomsky para esta entrada.
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
