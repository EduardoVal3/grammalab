import type { AutomatonGraph, AutomatonGraphEdge, DFA, NFA } from '../types';

/** Convierte un AFD o AFN en nodos/aristas para React Flow (agrupa símbolos con mismo origen y destino). */
export function automatonToGraph(automaton: DFA | NFA): AutomatonGraph {
  const accepting = new Set(automaton.accepting);
  const nodes = automaton.states.map((id) => ({
    id,
    label: 'subsets' in automaton && automaton.subsets?.[id] ? `${id} {${automaton.subsets[id].join(',')}}` : id,
    isStart: id === automaton.start,
    isAccepting: accepting.has(id),
  }));

  const grouped = new Map<string, AutomatonGraphEdge>();
  for (const t of automaton.transitions) {
    const key = `${t.from}\u0000${t.to}`;
    const symbol = t.symbol ?? 'ε';
    const edge = grouped.get(key);
    if (edge) {
      if (!edge.symbols.includes(symbol)) edge.symbols.push(symbol);
    } else {
      grouped.set(key, { id: `${t.from}->${t.to}`, source: t.from, target: t.to, label: '', symbols: [symbol] });
    }
  }
  const edges = [...grouped.values()].map((e) => ({ ...e, label: e.symbols.join(', ') }));
  return { nodes, edges };
}
