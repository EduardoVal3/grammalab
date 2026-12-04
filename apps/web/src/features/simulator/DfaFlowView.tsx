import '@xyflow/react/dist/style.css';
import { useEffect, useMemo, useState } from 'react';
import {
  Background,
  BaseEdge,
  Controls,
  EdgeLabelRenderer,
  Handle,
  MarkerType,
  Position,
  ReactFlow,
  ReactFlowProvider,
  useInternalNode,
  useReactFlow,
  type Edge,
  type EdgeProps,
  type Node,
  type NodeProps,
  type OnNodesChange,
} from '@xyflow/react';
import type {
  AutomatonGraph,
  DFA,
  SimulationResult,
} from '@grammalab/formal-engine';
import {
  computeDfaLayout,
  getActiveTransition,
} from './simulatorEngine';

interface DfaNodeData extends Record<string, unknown> {
  stateId: string;
  subsetText: string | null;
  isStart: boolean;
  isAccepting: boolean;
  isActive: boolean;
  status: 'idle' | 'active' | 'accepted' | 'rejected';
}

type DfaFlowNode = Node<DfaNodeData, 'dfaState'>;

interface DfaEdgeData extends Record<string, unknown> {
  symbols: string[];
  activeSymbol: string | null;
  isActive: boolean;
  isAcceptedFinal: boolean;
  hasReverse: boolean;
}

type DfaFlowEdge = Edge<DfaEdgeData, 'automaton'>;

const NODE_SIZE = 76;
const NODE_RADIUS = NODE_SIZE / 2;

function DfaStateNode({ data }: NodeProps<DfaFlowNode>) {
  const outerClass = (() => {
    if (data.status === 'accepted') {
      return 'border-emerald-600 bg-emerald-600 text-white shadow-lg shadow-emerald-200 ring-4 ring-emerald-200 scale-105';
    }
    if (data.status === 'rejected') {
      return 'border-rose-600 bg-rose-600 text-white shadow-lg shadow-rose-200 ring-4 ring-rose-200 scale-105';
    }
    if (data.status === 'active') {
      return 'border-indigo-600 bg-indigo-600 text-white shadow-lg shadow-indigo-200 ring-4 ring-indigo-200 scale-105';
    }
    if (data.isAccepting) {
      return 'border-emerald-600 bg-white text-slate-900 shadow-sm';
    }
    return 'border-slate-400 bg-white text-slate-900 shadow-sm';
  })();

  const innerRingClass =
    data.status === 'idle' ? 'border-emerald-500/80' : 'border-white/80';

  return (
    <div className="relative flex flex-col items-center select-none">
      {data.isStart && (
        <div
          className="pointer-events-none absolute -left-12 top-1/2 flex -translate-y-1/2 items-center gap-0.5 text-indigo-600"
          title="Estado inicial"
        >
          <span className="rounded bg-indigo-50 px-1 py-0.5 text-[9px] font-bold uppercase tracking-wider text-indigo-700">
            Ini
          </span>
          <svg
            width="22"
            height="14"
            viewBox="0 0 22 14"
            fill="none"
            aria-hidden="true"
          >
            <path
              d="M1 7H19M19 7L13.5 2M19 7L13.5 12"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </div>
      )}

      <div
        style={{ width: NODE_SIZE, height: NODE_SIZE }}
        className={`relative flex flex-col items-center justify-center rounded-full border-2 transition-all duration-200 ${outerClass}`}
      >
        {data.isAccepting && (
          <span
            className={`pointer-events-none absolute inset-1.5 rounded-full border-2 ${innerRingClass}`}
          />
        )}

        <span className="font-mono text-base font-bold leading-none">
          {data.stateId}
        </span>
        {data.subsetText && (
          <span
            className={`mt-1 max-w-[58px] truncate font-mono text-[9px] leading-none ${
              data.status === 'idle' ? 'text-slate-500' : 'text-white/85'
            }`}
            title={`Subconjunto AFN: ${data.subsetText}`}
          >
            {data.subsetText}
          </span>
        )}

        <Handle
          type="target"
          position={Position.Left}
          className="!pointer-events-none !opacity-0"
          style={{ left: '50%', top: '50%' }}
        />
        <Handle
          type="source"
          position={Position.Right}
          className="!pointer-events-none !opacity-0"
          style={{ left: '50%', top: '50%' }}
        />
      </div>
    </div>
  );
}

function AutomatonEdge({
  id,
  source,
  target,
  markerEnd,
  data,
}: EdgeProps<DfaFlowEdge>) {
  const sourceNode = useInternalNode(source);
  const targetNode = useInternalNode(target);

  if (!sourceNode || !targetNode) {
    return null;
  }

  const sx = sourceNode.internals.positionAbsolute.x + NODE_RADIUS;
  const sy = sourceNode.internals.positionAbsolute.y + NODE_RADIUS;
  const tx = targetNode.internals.positionAbsolute.x + NODE_RADIUS;
  const ty = targetNode.internals.positionAbsolute.y + NODE_RADIUS;

  const isActive = Boolean(data?.isActive);
  const strokeColor = isActive
    ? data?.isAcceptedFinal
      ? '#059669'
      : '#4f46e5'
    : '#64748b';

  let edgePath = '';
  let labelX = 0;
  let labelY = 0;

  if (source === target) {
    const startX = sx - 16;
    const startY = sy - NODE_RADIUS + 2;
    const endX = sx + 16;
    const endY = sy - NODE_RADIUS - 2;
    const c1x = sx - 52;
    const c1y = sy - NODE_RADIUS - 72;
    const c2x = sx + 52;
    const c2y = sy - NODE_RADIUS - 72;
    edgePath = `M ${startX} ${startY} C ${c1x} ${c1y}, ${c2x} ${c2y}, ${endX} ${endY}`;
    labelX = sx;
    labelY = sy - NODE_RADIUS - 56;
  } else {
    const dx = tx - sx;
    const dy = ty - sy;
    const dist = Math.hypot(dx, dy) || 1;
    const ux = dx / dist;
    const uy = dy / dist;
    const px = -uy;
    const py = ux;

    const bend = data?.hasReverse ? 42 : 0;
    const midX = (sx + tx) / 2 + px * bend;
    const midY = (sy + ty) / 2 + py * bend;

    const sDx = midX - sx;
    const sDy = midY - sy;
    const sLen = Math.hypot(sDx, sDy) || 1;
    const startX = sx + (sDx / sLen) * (NODE_RADIUS + 2);
    const startY = sy + (sDy / sLen) * (NODE_RADIUS + 2);

    const tDx = tx - midX;
    const tDy = ty - midY;
    const tLen = Math.hypot(tDx, tDy) || 1;
    const endX = tx - (tDx / tLen) * (NODE_RADIUS + 5);
    const endY = ty - (tDy / tLen) * (NODE_RADIUS + 5);

    edgePath = `M ${startX} ${startY} Q ${midX} ${midY} ${endX} ${endY}`;
    labelX = 0.25 * startX + 0.5 * midX + 0.25 * endX;
    labelY = 0.25 * startY + 0.5 * midY + 0.25 * endY - (bend === 0 ? 12 : 0);
  }

  const symbols = data?.symbols ?? [];

  return (
    <>
      <BaseEdge
        id={id}
        path={edgePath}
        markerEnd={markerEnd}
        style={{
          stroke: strokeColor,
          strokeWidth: isActive ? 3 : 1.75,
          transition: 'stroke 180ms ease, stroke-width 180ms ease',
        }}
      />
      <EdgeLabelRenderer>
        <div
          style={{
            position: 'absolute',
            transform: `translate(-50%, -50%) translate(${labelX}px, ${labelY}px)`,
            pointerEvents: 'none',
          }}
          className={`rounded-full border px-2 py-0.5 font-mono text-xs font-semibold shadow-xs transition-all ${
            isActive
              ? data?.isAcceptedFinal
                ? 'border-emerald-500 bg-emerald-600 text-white scale-110'
                : 'border-indigo-500 bg-indigo-600 text-white scale-110'
              : 'border-slate-200 bg-white/95 text-slate-700'
          }`}
        >
          {symbols.map((sym, idx) => {
            const isHighlightedSym = isActive && data?.activeSymbol === sym;
            return (
              <span key={`${sym}-${idx}`}>
                {idx > 0 && <span className="opacity-60">, </span>}
                <span className={isHighlightedSym ? 'underline decoration-2' : ''}>
                  {sym}
                </span>
              </span>
            );
          })}
        </div>
      </EdgeLabelRenderer>
    </>
  );
}

const nodeTypes = { dfaState: DfaStateNode };
const edgeTypes = { automaton: AutomatonEdge };

function FitViewHelper({ graphKey }: { graphKey: string }) {
  const { fitView } = useReactFlow();

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void fitView({ padding: 0.25, duration: 240, maxZoom: 1.25 });
    }, 30);
    return () => window.clearTimeout(timer);
  }, [fitView, graphKey]);

  return null;
}

interface DfaFlowViewProps {
  dfa: DFA;
  graph: AutomatonGraph;
  result: SimulationResult;
  stepIndex: number;
  compact?: boolean;
}

function DfaFlowCanvas({ dfa, graph, result, stepIndex, compact = false }: DfaFlowViewProps) {
  const graphKey = useMemo(
    () =>
      `${graph.nodes.map((n) => n.id).join(',')}::${graph.edges
        .map((e) => `${e.id}:${e.label}`)
        .join('|')}`,
    [graph]
  );

  const defaultPositions = useMemo(() => computeDfaLayout(graph), [graph]);
  const [customPositions, setCustomPositions] = useState<{
    key: string;
    map: Record<string, { x: number; y: number }>;
  }>(() => ({ key: graphKey, map: defaultPositions }));

  const positions =
    customPositions.key === graphKey ? customPositions.map : defaultPositions;

  const currentStep = result.steps[stepIndex] ?? result.steps[0];
  const isFinalStep = stepIndex === result.steps.length - 1;
  const activeTransition = getActiveTransition(result.steps, stepIndex);

  const reversePairs = useMemo(() => {
    const set = new Set<string>();
    const edgePairs = new Set(graph.edges.map((e) => `${e.source}->${e.target}`));
    for (const e of graph.edges) {
      if (e.source !== e.target && edgePairs.has(`${e.target}->${e.source}`)) {
        set.add(`${e.source}->${e.target}`);
      }
    }
    return set;
  }, [graph]);

  const nodes: DfaFlowNode[] = useMemo(
    () =>
      graph.nodes.map((node) => {
        const isActive = currentStep?.state === node.id;
        let status: DfaNodeData['status'] = 'idle';
        if (isActive) {
          status = isFinalStep
            ? result.accepted
              ? 'accepted'
              : 'rejected'
            : 'active';
        }
        const subset = dfa.subsets?.[node.id];
        return {
          id: node.id,
          type: 'dfaState',
          position: positions[node.id] ?? { x: 80, y: 160 },
          data: {
            stateId: node.id,
            subsetText: subset ? `{${subset.join(',')}}` : null,
            isStart: node.isStart,
            isAccepting: node.isAccepting,
            isActive,
            status,
          },
        };
      }),
    [graph.nodes, currentStep?.state, isFinalStep, result.accepted, dfa.subsets, positions]
  );

  const edges: DfaFlowEdge[] = useMemo(
    () =>
      graph.edges.map((edge) => {
        const isActive =
          activeTransition !== null &&
          activeTransition.from === edge.source &&
          activeTransition.to === edge.target &&
          (activeTransition.symbol === null ||
            edge.symbols.includes(activeTransition.symbol));

        const strokeColor = isActive
          ? isFinalStep && result.accepted
            ? '#059669'
            : '#4f46e5'
          : '#64748b';

        return {
          id: edge.id,
          source: edge.source,
          target: edge.target,
          type: 'automaton',
          animated: isActive,
          markerEnd: {
            type: MarkerType.ArrowClosed,
            width: 16,
            height: 16,
            color: strokeColor,
          },
          data: {
            symbols: edge.symbols,
            activeSymbol: isActive ? activeTransition?.symbol ?? null : null,
            isActive,
            isAcceptedFinal: isFinalStep && result.accepted,
            hasReverse: reversePairs.has(`${edge.source}->${edge.target}`),
          },
        };
      }),
    [graph.edges, activeTransition, isFinalStep, result.accepted, reversePairs]
  );

  const handleNodesChange: OnNodesChange<DfaFlowNode> = (changes) => {
    const updated = changes.applyTo(nodes);
    const nextMap: Record<string, { x: number; y: number }> = {};
    let moved = false;

    for (const node of updated) {
      nextMap[node.id] = node.position;
      const prevPos = positions[node.id];
      if (
        !prevPos ||
        prevPos.x !== node.position.x ||
        prevPos.y !== node.position.y
      ) {
        moved = true;
      }
    }

    if (moved) {
      setCustomPositions({ key: graphKey, map: nextMap });
    }
  };

  const readIndex =
    currentStep && currentStep.step > 0 && currentStep.symbol !== null
      ? currentStep.position - 1
      : -1;
  const failIndex =
    isFinalStep && !result.accepted && result.failure
      ? result.failure.position
      : -1;

  return (
    <div className="space-y-4">
      {/* Cinta de lectura sincronizada con el AFD */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="font-bold uppercase tracking-wide text-slate-500">
              Cinta AFD
            </span>
            <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 font-mono font-semibold text-indigo-700">
              Estado actual: {currentStep?.state ?? dfa.start}
            </span>
            {currentStep?.transition && (
              <span className="rounded-full bg-slate-100 px-2.5 py-0.5 font-mono font-semibold text-slate-700">
                {currentStep.transition}
              </span>
            )}
          </div>
          <span className="text-xs text-slate-500">
            Estados: {dfa.states.length} · Aceptación:{' '}
            <code className="font-mono font-semibold text-emerald-700">
              {`{${dfa.accepting.join(', ') || '∅'}}`}
            </code>
          </span>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          {result.input.length === 0 ? (
            <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50 px-3 py-2 font-mono text-sm text-slate-500">
              ε (cadena vacía)
            </div>
          ) : (
            result.input.map((sym, idx) => {
              const isJustRead = idx === readIndex;
              const isFailedCell = idx === failIndex;
              const isConsumed = idx < (currentStep?.position ?? 0);

              let cellClass = 'border-slate-300 bg-white text-slate-800';
              if (isFailedCell) {
                cellClass =
                  'border-rose-500 bg-rose-50 text-rose-800 ring-2 ring-rose-200';
              } else if (isJustRead) {
                cellClass =
                  'border-indigo-500 bg-indigo-600 text-white shadow-xs scale-105';
              } else if (isConsumed) {
                cellClass = 'border-slate-200 bg-slate-100 text-slate-400';
              }

              return (
                <div key={`${sym}-${idx}`} className="flex flex-col items-center">
                  <span className="mb-0.5 font-mono text-[10px] text-slate-400">
                    {idx}
                  </span>
                  <div
                    className={`flex h-10 min-w-10 items-center justify-center rounded-lg border-2 px-2.5 font-mono text-sm font-bold transition-all ${cellClass}`}
                  >
                    {sym}
                  </div>
                </div>
              );
            })
          )}
        </div>

        <p className="mt-3 text-xs text-slate-600">{currentStep?.description}</p>
      </div>

      {/* Lienzo interactivo React Flow */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-4 py-2.5 text-xs">
          <span className="font-bold text-slate-800">
            Diagrama de estados AFD (arrastra los nodos o usa zoom)
          </span>
          <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500">
            <span className="inline-flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-full border-2 border-emerald-600 bg-white" />
              Aceptación (doble aro)
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-full bg-indigo-600" />
              Estado activo
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-full bg-rose-600" />
              Rechazo
            </span>
          </div>
        </div>

        <div className={`${compact ? 'h-[270px]' : 'h-[360px]'} w-full bg-slate-50/70`}>
          <ReactFlow
            nodes={nodes}
            edges={edges}
            nodeTypes={nodeTypes}
            edgeTypes={edgeTypes}
            onNodesChange={handleNodesChange}
            nodesConnectable={false}
            elementsSelectable={false}
            proOptions={{ hideAttribution: true }}
            fitView
          >
            <Background color="#cbd5e1" gap={20} size={1} />
            <Controls showInteractive={false} />
            <FitViewHelper graphKey={graphKey} />
          </ReactFlow>
        </div>
      </div>
    </div>
  );
}

export default function DfaFlowView(props: DfaFlowViewProps) {
  return (
    <ReactFlowProvider>
      <DfaFlowCanvas {...props} />
    </ReactFlowProvider>
  );
}
