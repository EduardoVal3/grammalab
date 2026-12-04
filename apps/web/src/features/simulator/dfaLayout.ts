import type { AutomatonGraph } from '@grammalab/formal-engine';

export interface NodePoint {
  x: number;
  y: number;
}

const COL_GAP = 215;
const ROW_GAP = 175;
const START_X = 80;
const BASE_Y = 155;
const MAX_SINGLE_ROW_CHAIN = 4;
const OBSTACLE_THRESHOLD = 56;

/**
 * Computes a deterministic layered layout (BFS from start state) for any AFD graph.
 * - Linear chains of 1..4 states stay on a single crisp horizontal axis.
 * - Longer linear chains wrap cleanly into balanced rows.
 * - Branching automata stack sibling states vertically by BFS depth so edges flow left-to-right.
 */
export function computeDfaLayout(graph: AutomatonGraph): Record<string, NodePoint> {
  const nodes = graph.nodes;
  if (nodes.length === 0) return {};

  const outgoing = new Map<string, string[]>();
  for (const node of nodes) {
    outgoing.set(node.id, []);
  }
  for (const edge of graph.edges) {
    if (edge.source === edge.target) continue;
    const list = outgoing.get(edge.source);
    if (list && !list.includes(edge.target)) {
      list.push(edge.target);
    }
  }

  const startNode = nodes.find((n) => n.isStart) ?? nodes[0];
  const depth = new Map<string, number>([[startNode.id, 0]]);
  const queue: string[] = [startNode.id];

  while (queue.length > 0) {
    const current = queue.shift()!;
    const currentDepth = depth.get(current) ?? 0;
    for (const next of outgoing.get(current) ?? []) {
      if (!depth.has(next)) {
        depth.set(next, currentDepth + 1);
        queue.push(next);
      }
    }
  }

  let maxDepth = 0;
  for (const d of depth.values()) {
    if (d > maxDepth) maxDepth = d;
  }
  for (const node of nodes) {
    if (!depth.has(node.id)) {
      maxDepth += 1;
      depth.set(node.id, maxDepth);
    }
  }

  const layers = new Map<number, string[]>();
  for (const node of nodes) {
    const d = depth.get(node.id) ?? 0;
    const bucket = layers.get(d);
    if (bucket) {
      bucket.push(node.id);
    } else {
      layers.set(d, [node.id]);
    }
  }

  const positions: Record<string, NodePoint> = {};
  const sortedLayerKeys = [...layers.keys()].sort((a, b) => a - b);
  const maxLayerSize = Math.max(...sortedLayerKeys.map((k) => layers.get(k)!.length));

  // Pure linear chain longer than 4 states: wrap into compact rows of at most 4 columns
  if (maxLayerSize === 1 && nodes.length > MAX_SINGLE_ROW_CHAIN) {
    const cols = Math.min(MAX_SINGLE_ROW_CHAIN, Math.ceil(nodes.length / 2));
    sortedLayerKeys.forEach((layerKey, index) => {
      const nodeId = layers.get(layerKey)![0];
      const row = Math.floor(index / cols);
      const col = index % cols;
      positions[nodeId] = {
        x: START_X + col * COL_GAP,
        y: 95 + row * (ROW_GAP + 20),
      };
    });
    return positions;
  }

  // Layered left-to-right layout, vertically centered per column
  const maxRows = Math.max(1, maxLayerSize);
  const centerY = BASE_Y + ((maxRows - 1) * ROW_GAP) / 2;

  sortedLayerKeys.forEach((layerKey, colIdx) => {
    const ids = layers.get(layerKey)!;
    const colHeight = (ids.length - 1) * ROW_GAP;
    const topY = centerY - colHeight / 2;
    ids.forEach((id, rowIdx) => {
      positions[id] = {
        x: START_X + colIdx * COL_GAP,
        y: Math.round(topY + rowIdx * ROW_GAP),
      };
    });
  });

  return positions;
}

/**
 * Checks whether any intermediate node lies close to the straight chord between source and target.
 */
export function hasIntermediateNodeOnChord(
  sourceId: string,
  targetId: string,
  positions: Record<string, NodePoint>,
): boolean {
  const a = positions[sourceId];
  const b = positions[targetId];
  if (!a || !b) return false;

  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 1) return false;

  for (const [id, pt] of Object.entries(positions)) {
    if (id === sourceId || id === targetId) continue;
    const t = ((pt.x - a.x) * dx + (pt.y - a.y) * dy) / lenSq;
    if (t <= 0.08 || t >= 0.92) continue;
    const projX = a.x + t * dx;
    const projY = a.y + t * dy;
    const dist = Math.hypot(pt.x - projX, pt.y - projY);
    if (dist < OBSTACLE_THRESHOLD) {
      return true;
    }
  }

  return false;
}

/**
 * Resolves the perpendicular quadratic-Bezier control offset for a non-self-loop edge.
 * Guarantees separation for bidirectional pairs AND arches cleanly around intermediate nodes
 * in both forward and backward directions.
 */
export function computeEdgeCurveOffset(params: {
  sourceId: string;
  targetId: string;
  hasReverse: boolean;
  positions: Record<string, NodePoint>;
}): number {
  const { sourceId, targetId, hasReverse, positions } = params;
  const a = positions[sourceId];
  const b = positions[targetId];
  if (!a || !b) return hasReverse ? -50 : 0;

  const dx = b.x - a.x;
  const hasObstacle = hasIntermediateNodeOnChord(sourceId, targetId, positions);

  if (hasReverse) {
    return hasObstacle ? -160 : -52;
  }

  if (hasObstacle) {
    // Route single-direction skips cleanly below intermediate nodes (away from top self-loops)
    return dx < -10 ? -135 : 135;
  }

  return dx < -10 ? -78 : 0;
}
