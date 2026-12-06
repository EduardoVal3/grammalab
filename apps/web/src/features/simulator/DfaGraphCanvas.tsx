import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Background,
  BackgroundVariant,
  BaseEdge,
  Controls,
  EdgeLabelRenderer,
  Handle,
  MarkerType,
  Position,
  ReactFlow,
  type Edge,
  type EdgeProps,
  type Node,
  type NodeProps,
  type OnNodesChange,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import type {
  AutomatonGraph,
  SimulationResult,
  SimulationStep,
} from '@grammalab/formal-engine';
import { AlertPinIcon, CheckSealIcon } from '../../components/ui/PaperIcons';
import {
  computeDfaLayout,
  computeEdgeCurveOffset,
  type NodePoint,
} from './dfaLayout';
import { formatFormalNotation, formatStateLabel } from './simulatorEngine';

interface DfaNodeData extends Record<string, unknown> {
  stateId: string;
  fullLabel: string;
  isStart: boolean;
  isAccepting: boolean;
  isActive: boolean;
}

interface DfaEdgeData extends Record<string, unknown> {
  label: string;
  isSelfLoop: boolean;
  curveOffset: number;
  isActive: boolean;
}

type DfaFlowNode = Node<DfaNodeData, 'dfaState'>;
type DfaFlowEdge = Edge<DfaEdgeData, 'dfaEdge'>;

const DISC_RADIUS = 38;

function DfaStateNode({ data }: NodeProps<DfaFlowNode>) {
  return (
    <div
      className="relative flex h-[74px] w-[74px] items-center justify-center"
      title={formatFormalNotation(data.fullLabel)}
    >
      {data.isStart && (
        <svg
          viewBox="0 0 22 24"
          aria-hidden="true"
          className="pointer-events-none absolute -left-6 h-6 w-5 drop-shadow-[2px_3px_4px_rgba(28,19,9,0.34)]"
        >
          <polygon
            points="2,3 20,12 2,21"
            fill="#f0ece3"
            stroke="#6d583d"
            strokeWidth="1.5"
          />
        </svg>
      )}

      {/* Centered handles allow exact perimeter trimming for edges in any direction */}
      <Handle
        type="target"
        position={Position.Left}
        style={{
          left: '50%',
          top: '50%',
          transform: 'translate(-50%, -50%)',
          width: 4,
          height: 4,
          opacity: 0,
          border: 'none',
          background: 'transparent',
          pointerEvents: 'none',
        }}
      />
      <Handle
        type="source"
        position={Position.Right}
        style={{
          left: '50%',
          top: '50%',
          transform: 'translate(-50%, -50%)',
          width: 4,
          height: 4,
          opacity: 0,
          border: 'none',
          background: 'transparent',
          pointerEvents: 'none',
        }}
      />

      <div
        className={`relative flex h-[74px] w-[74px] items-center justify-center rounded-full transition-all duration-200 ${
          data.isActive
            ? 'surface-crimson -translate-y-0.5 scale-105 shadow-[6px_11px_20px_rgba(38,14,10,0.46)]'
            : 'surface-pulp shadow-[4px_8px_14px_rgba(28,19,9,0.34)]'
        }`}
      >
        {data.isAccepting && (
          <span
            aria-hidden="true"
            className={`pointer-events-none absolute inset-[5px] rounded-full border-2 ${
              data.isActive
                ? 'border-[var(--pulp-bright)]/90'
                : 'border-[var(--crimson-fold)]/75'
            }`}
          />
        )}
        <span
          className={`type-mono text-xl font-bold ${
            data.isActive ? 'text-[var(--pulp-bright)]' : 'text-[var(--ink-charcoal)]'
          }`}
        >
          {formatStateLabel(data.stateId)}
        </span>
      </div>
    </div>
  );
}

function DfaTransitionEdge({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  data,
  markerEnd,
}: EdgeProps<DfaFlowEdge>) {
  const isSelfLoop = Boolean(data?.isSelfLoop);
  const curveOffset = data?.curveOffset ?? 0;
  const isActive = Boolean(data?.isActive);
  const label = data?.label ?? '';

  let edgePath = '';
  let labelX = (sourceX + targetX) / 2;
  let labelY = (sourceY + targetY) / 2;

  if (isSelfLoop) {
    // Smooth self-loop arc rising cleanly above the circular node
    const cx = sourceX;
    const cy = sourceY;
    edgePath = `M ${cx - 15} ${cy - 34} C ${cx - 46} ${cy - 94}, ${cx + 46} ${cy - 94}, ${cx + 15} ${cy - 37}`;
    labelX = cx;
    labelY = cy - 94;
  } else {
    const dx = targetX - sourceX;
    const dy = targetY - sourceY;
    const dist = Math.hypot(dx, dy) || 1;
    const px = -dy / dist;
    const py = dx / dist;

    const midX = (sourceX + targetX) / 2 + px * curveOffset;
    const midY = (sourceY + targetY) / 2 + py * curveOffset;

    // Trim endpoints to the circular node perimeter so edges never cross state labels
    const sdx = midX - sourceX;
    const sdy = midY - sourceY;
    const sDist = Math.hypot(sdx, sdy) || 1;
    const sx = sourceX + (sdx / sDist) * DISC_RADIUS;
    const sy = sourceY + (sdy / sDist) * DISC_RADIUS;

    const tdx = midX - targetX;
    const tdy = midY - targetY;
    const tDist = Math.hypot(tdx, tdy) || 1;
    const tx = targetX + (tdx / tDist) * (DISC_RADIUS + 4);
    const ty = targetY + (tdy / tDist) * (DISC_RADIUS + 4);

    edgePath = `M ${sx} ${sy} Q ${midX} ${midY} ${tx} ${ty}`;
    const labelPush = curveOffset === 0 ? 0 : Math.sign(curveOffset) * 12;
    labelX = 0.25 * sx + 0.5 * midX + 0.25 * tx + px * labelPush;
    labelY = 0.25 * sy + 0.5 * midY + 0.25 * ty + (curveOffset === 0 ? -15 : py * labelPush);
  }

  return (
    <>
      <BaseEdge
        id={id}
        path={edgePath}
        markerEnd={markerEnd}
        style={{
          stroke: isActive ? '#a52420' : '#4a3a26',
          strokeWidth: isActive ? 3 : 2,
        }}
      />
      <EdgeLabelRenderer>
        <div
          title={label}
          style={{
            position: 'absolute',
            transform: `translate(-50%, -50%) translate(${labelX}px, ${labelY}px)`,
            pointerEvents: 'auto',
            zIndex: isActive ? 40 : 20,
          }}
          className={`type-mono max-w-[124px] truncate rounded-[1px] border px-2 py-0.5 text-center text-xs font-bold shadow-[1px_2px_4px_rgba(28,19,9,0.22)] ${
            isActive
              ? 'border-[var(--crimson-deep)] bg-[var(--crimson-fold)] text-[var(--pulp-bright)]'
              : 'border-[var(--kraft-seam)]/65 bg-[var(--pulp-bright)] text-[var(--ink-charcoal)]'
          }`}
        >
          {label}
        </div>
      </EdgeLabelRenderer>
    </>
  );
}

const NODE_TYPES = { dfaState: DfaStateNode };
const EDGE_TYPES = { dfaEdge: DfaTransitionEdge };

interface DfaGraphCanvasProps {
  graph: AutomatonGraph;
  simulation: SimulationResult;
  stepIndex: number;
}

export default function DfaGraphCanvas({
  graph,
  simulation,
  stepIndex,
}: DfaGraphCanvasProps) {
  const currentStep: SimulationStep | undefined = simulation.steps[stepIndex];
  const prevStep: SimulationStep | undefined =
    stepIndex > 0 ? simulation.steps[stepIndex - 1] : undefined;
  const isFinished = stepIndex === simulation.steps.length - 1;

  const graphKey = useMemo(
    () =>
      `${graph.nodes.map((n) => n.id).join(',')}|${graph.edges
        .map((e) => `${e.source}->${e.target}:${e.label}`)
        .join(',')}`,
    [graph],
  );

  const basePositions = useMemo(() => computeDfaLayout(graph), [graph]);
  const [userPositions, setUserPositions] = useState<Record<string, NodePoint>>({});

  useEffect(() => {
    setUserPositions({});
  }, [graphKey]);

  const effectivePositions = useMemo<Record<string, NodePoint>>(() => {
    const merged: Record<string, NodePoint> = {};
    for (const node of graph.nodes) {
      merged[node.id] = userPositions[node.id] ?? basePositions[node.id] ?? { x: 80, y: 155 };
    }
    return merged;
  }, [graph.nodes, basePositions, userPositions]);

  const handleNodesChange: OnNodesChange<DfaFlowNode> = useCallback((changes) => {
    const positionChanges = changes.getByType('position');
    if (positionChanges.length === 0) return;
    const updates: Record<string, NodePoint> = {};
    let hasPositionChange = false;
    for (const change of positionChanges) {
      if (change.position) {
        updates[change.id] = { x: change.position.x, y: change.position.y };
        hasPositionChange = true;
      }
    }
    if (hasPositionChange) {
      setUserPositions((prev) => ({ ...prev, ...updates }));
    }
  }, []);

  const hasCustomLayout = Object.keys(userPositions).length > 0;

  const { nodes, edges } = useMemo(() => {
    const flowNodes: DfaFlowNode[] = graph.nodes.map((node) => ({
      id: node.id,
      type: 'dfaState',
      position: effectivePositions[node.id] ?? { x: 80, y: 155 },
      draggable: true,
      data: {
        stateId: node.id,
        fullLabel: node.label,
        isStart: node.isStart,
        isAccepting: node.isAccepting,
        isActive: currentStep?.state === node.id,
      },
    }));

    const edgeSet = new Set(graph.edges.map((e) => `${e.source}->${e.target}`));
    const flowEdges: DfaFlowEdge[] = graph.edges.map((edge) => {
      const isSelfLoop = edge.source === edge.target;
      const hasReverse = !isSelfLoop && edgeSet.has(`${edge.target}->${edge.source}`);
      const curveOffset = isSelfLoop
        ? 0
        : computeEdgeCurveOffset({
            sourceId: edge.source,
            targetId: edge.target,
            hasReverse,
            positions: effectivePositions,
          });
      const isActive = Boolean(
        prevStep &&
          currentStep &&
          currentStep.symbol !== null &&
          prevStep.state === edge.source &&
          currentStep.state === edge.target &&
          edge.symbols.includes(currentStep.symbol),
      );

      return {
        id: edge.id,
        source: edge.source,
        target: edge.target,
        type: 'dfaEdge',
        zIndex: isActive ? 20 : 1,
        markerEnd: {
          type: MarkerType.ArrowClosed,
          width: 16,
          height: 16,
          color: isActive ? '#a52420' : '#4a3a26',
        },
        data: {
          label: edge.label,
          isSelfLoop,
          curveOffset,
          isActive,
        },
      };
    });

    return { nodes: flowNodes, edges: flowEdges };
  }, [graph, effectivePositions, currentStep, prevStep]);

  return (
    <div className="flex flex-col">
      {/* Live Tokenized Input Tape */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--kraft-seam)]/45 px-5 py-3.5 sm:px-6">
        <div
          className="flex flex-wrap items-center gap-1"
          aria-label={`Cinta de entrada: ${simulation.input.join('') || 'ε'}`}
        >
          {(simulation.input.length > 0 ? simulation.input : ['ε']).map((sym, idx) => {
            const isCurrent =
              currentStep && currentStep.position - 1 === idx && currentStep.symbol !== null;
            const isConsumed = currentStep && idx < currentStep.position;
            return (
              <span
                key={`${sym}-${idx}`}
                className={`type-mono inline-flex h-8 min-w-[2rem] items-center justify-center rounded-[1px] border px-1.5 text-sm font-bold transition-all duration-150 ${
                  isCurrent
                    ? 'surface-crimson -translate-y-0.5 scale-105'
                    : isConsumed
                      ? 'border-[var(--kraft-seam)]/45 bg-[var(--pulp-shaded)] text-[var(--ink-muted)]'
                      : 'surface-pulp-tab text-[var(--ink-charcoal)]'
                }`}
              >
                {sym}
              </span>
            );
          })}
        </div>

        <span
          className={`inline-flex items-center gap-1.5 rounded-[1px] border px-2.5 py-1 text-xs font-bold ${
            !isFinished
              ? 'border-[var(--kraft-seam)]/50 bg-[var(--pulp-bright)] text-[var(--ink-charcoal)]'
              : simulation.accepted
                ? 'border-[var(--forest-accept)]/55 bg-[var(--forest-tint)] text-[var(--forest-accept)]'
                : 'border-[var(--crimson-fold)]/60 bg-[var(--crimson-tint)] text-[var(--crimson-deep)]'
          }`}
        >
          {isFinished &&
            (simulation.accepted ? (
              <CheckSealIcon className="h-3.5 w-3.5" />
            ) : (
              <AlertPinIcon className="h-3.5 w-3.5" />
            ))}
          {!isFinished
            ? `Estado ${formatStateLabel(currentStep?.state ?? 'q0')}`
            : simulation.accepted
              ? 'Aceptada'
              : 'Rechazada'}
        </span>
      </div>

      {/* Interactive React Flow AFD Canvas */}
      <div
        className="relative h-[340px] w-full bg-[#d3c2a7] bg-[url('/textures/kraft-board.png')] bg-[length:512px_512px] sm:h-[380px]"
        aria-label="Diagrama interactivo de estados del autómata finito"
      >
        <ReactFlow
          key={graphKey}
          nodes={nodes}
          edges={edges}
          onNodesChange={handleNodesChange}
          nodeTypes={NODE_TYPES}
          edgeTypes={EDGE_TYPES}
          style={{ backgroundColor: 'transparent', colorScheme: 'light' }}
          fitView
          fitViewOptions={{ padding: 0.36, maxZoom: 1.08 }}
          minZoom={0.35}
          maxZoom={1.75}
          proOptions={{ hideAttribution: true }}
          nodesConnectable={false}
          elementsSelectable={false}
        >
          <Background
            variant={BackgroundVariant.Dots}
            bgColor="transparent"
            gap={20}
            size={1.2}
            color="rgba(74, 57, 36, 0.28)"
          />
          <Controls
            showInteractive={false}
            className="!rounded-[1px] !border !border-[#7c6648] !bg-[#f0ece3] !shadow-[2px_4px_8px_rgba(30,21,10,0.22)]"
          />
        </ReactFlow>

        {hasCustomLayout && (
          <button
            type="button"
            onClick={() => setUserPositions({})}
            className="surface-pulp-tab absolute bottom-3 right-3 z-20 cursor-pointer rounded-[1px] px-2.5 py-1 text-xs font-bold text-[var(--ink-charcoal)] hover:bg-[var(--pulp-bright)]"
          >
            Ordenar vista
          </button>
        )}
      </div>

      {/* Active Formal Step Description */}
      <div className="border-t border-[var(--kraft-seam)]/45 bg-[var(--pulp-base)]/80 px-5 py-2.5 sm:px-6">
        <p aria-live="polite" className="type-mono m-0 text-xs font-semibold text-[var(--ink-charcoal)]">
          {formatFormalNotation(
            currentStep?.description || 'Configuración inicial del autómata.',
          )}
        </p>
      </div>
    </div>
  );
}
