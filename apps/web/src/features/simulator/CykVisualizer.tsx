import { useMemo, useState } from 'react';
import type { CYKResult, DerivationNode } from '@grammalab/formal-engine';

interface CykVisualizerProps {
  result: CYKResult;
  startSymbol: string;
  stepIndex: number;
}

interface PositionedTreeNode {
  id: string;
  node: DerivationNode;
  x: number;
  y: number;
  depth: number;
  isLeaf: boolean;
  isCollapsed: boolean;
  parentId: string | null;
}

function getSubtreeYield(node: DerivationNode): string {
  if (node.children.length === 0) {
    return node.symbol;
  }
  return node.children.map(getSubtreeYield).join('');
}

function layoutDerivationTree(
  root: DerivationNode,
  collapsedIds: Set<string>
): {
  nodes: PositionedTreeNode[];
  edges: { id: string; from: PositionedTreeNode; to: PositionedTreeNode }[];
  width: number;
  height: number;
} {
  const xSpacing = 74;
  const ySpacing = 76;
  const padX = 48;
  const padY = 40;

  let leafCounter = 0;
  let maxDepth = 0;
  const nodes: PositionedTreeNode[] = [];
  const edges: { id: string; from: PositionedTreeNode; to: PositionedTreeNode }[] = [];

  function walk(
    node: DerivationNode,
    id: string,
    depth: number,
    parent: PositionedTreeNode | null
  ): PositionedTreeNode {
    if (depth > maxDepth) maxDepth = depth;
    const isNaturalLeaf = node.children.length === 0;
    const isCollapsed = !isNaturalLeaf && collapsedIds.has(id);

    const placed: PositionedTreeNode = {
      id,
      node,
      x: 0,
      y: padY + depth * ySpacing,
      depth,
      isLeaf: isNaturalLeaf,
      isCollapsed,
      parentId: parent?.id ?? null,
    };

    nodes.push(placed);
    if (parent) {
      edges.push({ id: `${parent.id}->${id}`, from: parent, to: placed });
    }

    if (isNaturalLeaf || isCollapsed) {
      placed.x = padX + leafCounter * xSpacing;
      leafCounter += 1;
    } else {
      const childNodes = node.children.map((child, idx) =>
        walk(child, `${id}.${idx}`, depth + 1, placed)
      );
      placed.x =
        (childNodes[0].x + childNodes[childNodes.length - 1].x) / 2;
    }

    return placed;
  }

  walk(root, '0', 0, null);

  const width = Math.max(360, leafCounter * xSpacing + padX * 2 - xSpacing);
  const height = Math.max(210, (maxDepth + 1) * ySpacing + padY);

  return { nodes, edges, width, height };
}

export default function CykVisualizer({
  result,
  startSymbol,
  stepIndex,
}: CykVisualizerProps) {
  const [showTable, setShowTable] = useState(true);
  const [selectedNodeId, setSelectedNodeId] = useState<string>('0');
  const [collapsedIds, setCollapsedIds] = useState<Set<string>>(() => new Set());
  const [inspectedCell, setInspectedCell] = useState<{
    len: number;
    i: number;
  } | null>(null);

  const treeKey = useMemo(
    () => `${result.input.join(' ')}::${result.accepted ? '1' : '0'}`,
    [result.input, result.accepted]
  );

  const [lastTreeKey, setLastTreeKey] = useState(treeKey);
  if (treeKey !== lastTreeKey) {
    setLastTreeKey(treeKey);
    setSelectedNodeId('0');
    setCollapsedIds(new Set());
    setInspectedCell(null);
  }

  const layout = useMemo(() => {
    if (!result.tree) return null;
    return layoutDerivationTree(result.tree, collapsedIds);
  }, [result.tree, collapsedIds]);

  const selectedTreeNode = useMemo(
    () => layout?.nodes.find((n) => n.id === selectedNodeId) ?? layout?.nodes[0] ?? null,
    [layout, selectedNodeId]
  );

  function toggleCollapse(id: string) {
    setCollapsedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  }

  const activeLen = stepIndex;
  const n = result.table.length;

  return (
    <div className="space-y-4">
      {/* Árbol de derivación interactivo */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900">
              Árbol de derivación (CYK)
            </h3>
            <p className="text-xs text-slate-500">
              {result.tree
                ? 'Haz clic en cualquier nodo para inspeccionar su producción o colapsar su subárbol.'
                : 'No existe árbol de derivación porque la cadena no pertenece al lenguaje.'}
            </p>
          </div>

          {result.tree && collapsedIds.size > 0 && (
            <button
              type="button"
              onClick={() => setCollapsedIds(new Set())}
              className="rounded-lg border border-slate-200 px-3 py-1 text-xs font-semibold text-slate-700 transition hover:bg-slate-100"
            >
              Expandir todo
            </button>
          )}
        </div>

        {result.tree && layout ? (
          <div className="mt-4 space-y-3">
            {/* Inspector del nodo seleccionado */}
            {selectedTreeNode && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-indigo-200 bg-indigo-50/70 px-4 py-2.5 text-xs text-indigo-950">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold text-indigo-700">
                    Nodo seleccionado:
                  </span>
                  <code className="rounded bg-white px-2 py-0.5 font-mono font-bold text-indigo-900">
                    {selectedTreeNode.node.symbol}
                  </code>
                  {selectedTreeNode.isLeaf ? (
                    <span className="text-indigo-800">
                      (Símbolo terminal / hoja)
                    </span>
                  ) : (
                    <>
                      <span className="text-indigo-400">·</span>
                      <span>
                        Derivación:{' '}
                        <code className="rounded bg-white px-1.5 py-0.5 font-mono font-semibold text-indigo-900">
                          {selectedTreeNode.node.symbol} →{' '}
                          {selectedTreeNode.node.children
                            .map((c) => c.symbol)
                            .join(' ')}
                        </code>
                      </span>
                      <span className="text-indigo-400">·</span>
                      <span>
                        Subcadena:{' '}
                        <code className="font-mono font-semibold">
                          &quot;{getSubtreeYield(selectedTreeNode.node)}&quot;
                        </code>
                      </span>
                    </>
                  )}
                </div>

                {!selectedTreeNode.isLeaf && (
                  <button
                    type="button"
                    onClick={() => toggleCollapse(selectedTreeNode.id)}
                    className="rounded-md border border-indigo-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-indigo-700 transition hover:bg-indigo-100"
                  >
                    {selectedTreeNode.isCollapsed
                      ? '+ Expandir subárbol'
                      : '− Colapsar subárbol'}
                  </button>
                )}
              </div>
            )}

            <div className="overflow-x-auto rounded-xl border border-slate-200 bg-slate-50/70 p-2">
              <svg
                width={layout.width}
                height={layout.height}
                viewBox={`0 0 ${layout.width} ${layout.height}`}
                className="mx-auto block"
                role="img"
                aria-label="Árbol de derivación CYK"
              >
                {layout.edges.map((edge) => {
                  const isInSelectedSubtree =
                    selectedTreeNode !== null &&
                    (edge.from.id === selectedTreeNode.id ||
                      edge.from.id.startsWith(`${selectedTreeNode.id}.`));
                  return (
                    <path
                      key={edge.id}
                      d={`M ${edge.from.x} ${edge.from.y + 18} C ${edge.from.x} ${(edge.from.y + edge.to.y) / 2}, ${edge.to.x} ${(edge.from.y + edge.to.y) / 2}, ${edge.to.x} ${edge.to.y - 18}`}
                      fill="none"
                      stroke={isInSelectedSubtree ? '#4f46e5' : '#94a3b8'}
                      strokeWidth={isInSelectedSubtree ? 2.5 : 1.75}
                    />
                  );
                })}

                {layout.nodes.map((item) => {
                  const isSelected = selectedTreeNode?.id === item.id;
                  const isInSubtree =
                    selectedTreeNode !== null &&
                    (item.id === selectedTreeNode.id ||
                      item.id.startsWith(`${selectedTreeNode.id}.`));

                  if (item.isLeaf) {
                    return (
                      <g
                        key={item.id}
                        transform={`translate(${item.x}, ${item.y})`}
                        onClick={() => setSelectedNodeId(item.id)}
                        className="cursor-pointer"
                      >
                        <rect
                          x={-22}
                          y={-17}
                          width={44}
                          height={34}
                          rx={10}
                          fill={isSelected ? '#059669' : '#ecfdf5'}
                          stroke={isInSubtree ? '#059669' : '#6ee7b7'}
                          strokeWidth={isSelected ? 2.5 : 1.75}
                        />
                        <text
                          textAnchor="middle"
                          dominantBaseline="central"
                          fill={isSelected ? '#ffffff' : '#065f46'}
                          fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                          fontSize="13"
                          fontWeight="700"
                        >
                          {item.node.symbol}
                        </text>
                      </g>
                    );
                  }

                  return (
                    <g
                      key={item.id}
                      transform={`translate(${item.x}, ${item.y})`}
                      onClick={() => setSelectedNodeId(item.id)}
                      onDoubleClick={() => toggleCollapse(item.id)}
                      className="cursor-pointer"
                    >
                      <circle
                        r={20}
                        fill={isSelected ? '#4f46e5' : '#ffffff'}
                        stroke={isInSubtree ? '#4f46e5' : '#6366f1'}
                        strokeWidth={isSelected ? 3 : 2}
                      />
                      <text
                        textAnchor="middle"
                        dominantBaseline="central"
                        fill={isSelected ? '#ffffff' : '#312e81'}
                        fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                        fontSize="13"
                        fontWeight="700"
                      >
                        {item.node.symbol}
                      </text>
                      {item.isCollapsed && (
                        <g transform="translate(15, 14)">
                          <circle r={8} fill="#4f46e5" />
                          <text
                            textAnchor="middle"
                            dominantBaseline="central"
                            fill="#ffffff"
                            fontSize="11"
                            fontWeight="700"
                          >
                            +
                          </text>
                        </g>
                      )}
                    </g>
                  );
                })}
              </svg>
            </div>
          </div>
        ) : (
          <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
            <p className="font-semibold">Derivación no encontrada</p>
            <p className="mt-1 text-xs leading-relaxed text-rose-700">
              {result.failure?.message ??
                `El símbolo inicial ${startSymbol} no apareció en la celda superior de la tabla CYK.`}
            </p>
          </div>
        )}
      </section>

      {/* Tabla triangular CYK colapsable */}
      <section className="rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3.5">
          <div>
            <h3 className="text-sm font-bold text-slate-900">
              Tabla triangular CYK (Forma Normal de Chomsky)
            </h3>
            <p className="text-xs text-slate-500">
              Cada fila corresponde a la longitud de subcadena (sincronizada con
              los pasos de reproducción).
            </p>
          </div>

          <button
            type="button"
            onClick={() => setShowTable((prev) => !prev)}
            className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100"
          >
            {showTable ? 'Ocultar tabla CYK' : 'Mostrar tabla CYK'}
          </button>
        </div>

        {showTable && (
          <div className="border-t border-slate-200 p-5">
            {n === 0 ? (
              <p className="text-xs text-slate-500">
                {result.input.length === 0
                  ? 'Para la cadena vacía ε, CYK verifica directamente si el símbolo inicial es anulable en la FNC (no requiere tabla triangular).'
                  : 'No se generó tabla CYK para esta entrada.'}
              </p>
            ) : (
              <div className="space-y-3">
                {inspectedCell && (
                  <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-700">
                    <strong>
                      Celda (long. {inspectedCell.len}, inicio{' '}
                      {inspectedCell.i}):
                    </strong>{' '}
                    subcadena{' '}
                    <code className="font-mono font-bold text-indigo-700">
                      &quot;
                      {result.input
                        .slice(
                          inspectedCell.i,
                          inspectedCell.i + inspectedCell.len
                        )
                        .join('')}
                      &quot;
                    </code>{' '}
                    →{' '}
                    <code className="font-mono">
                      {`{${
                        result.table[inspectedCell.len - 1]?.[
                          inspectedCell.i
                        ]?.join(', ') || '∅'
                      }}`}
                    </code>
                  </div>
                )}

                <div className="overflow-x-auto">
                  <table className="border-separate border-spacing-1.5 text-center font-mono text-xs">
                    <tbody>
                      {Array.from({ length: n }, (_, rowOffset) => {
                        const len = n - rowOffset;
                        const row = result.table[len - 1] ?? [];
                        const isRevealed = activeLen === 0 || len <= activeLen;
                        const isCurrentRow = activeLen === len;
                        const isTopRow = len === n;

                        return (
                          <tr key={`len-${len}`}>
                            <th className="pr-2 text-right font-sans text-[11px] font-semibold text-slate-400">
                              L={len}
                            </th>
                            {row.map((cell, i) => {
                              const isSelectedCell =
                                inspectedCell?.len === len &&
                                inspectedCell?.i === i;
                              const isTopCell = isTopRow && i === 0;

                              let cellClass =
                                'border-slate-200 bg-white text-slate-700 hover:border-indigo-300';
                              if (!isRevealed) {
                                cellClass =
                                  'border-dashed border-slate-200 bg-slate-50 text-slate-300';
                              } else if (isTopCell && isCurrentRow) {
                                cellClass = result.accepted
                                  ? 'border-emerald-500 bg-emerald-100 text-emerald-900 font-bold'
                                  : 'border-rose-500 bg-rose-100 text-rose-900 font-bold';
                              } else if (isCurrentRow) {
                                cellClass =
                                  'border-indigo-400 bg-indigo-50 text-indigo-900 font-semibold';
                              } else if (isTopCell && activeLen === n) {
                                cellClass = result.accepted
                                  ? 'border-emerald-500 bg-emerald-50 text-emerald-800 font-bold'
                                  : 'border-rose-400 bg-rose-50 text-rose-800 font-bold';
                              }

                              if (isSelectedCell) {
                                cellClass += ' ring-2 ring-indigo-400';
                              }

                              return (
                                <td key={`cell-${len}-${i}`}>
                                  <button
                                    type="button"
                                    onClick={() => setInspectedCell({ len, i })}
                                    className={`min-h-10 min-w-16 rounded-lg border px-2 py-1.5 transition ${cellClass}`}
                                    title={`Subcadena "${result.input.slice(i, i + len).join('')}"`}
                                  >
                                    {!isRevealed
                                      ? '···'
                                      : cell.length > 0
                                        ? `{${cell.join(', ')}}`
                                        : '∅'}
                                  </button>
                                </td>
                              );
                            })}
                          </tr>
                        );
                      })}

                      {/* Fila base con los símbolos de la cadena de entrada */}
                      <tr>
                        <th className="pr-2 text-right font-sans text-[11px] font-semibold text-slate-400">
                          w
                        </th>
                        {result.input.map((sym, idx) => (
                          <td key={`input-${idx}`} className="pt-1">
                            <div className="rounded-lg bg-slate-100 px-2 py-1.5 font-bold text-slate-800">
                              {sym}
                            </div>
                          </td>
                        ))}
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
