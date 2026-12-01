import { describe, it, expect } from 'vitest';
import { grammarToNFA, grammarToDFA, nfaToDFA, simulateDFA, automatonToGraph, epsilonClosure } from '../src';
import type { DFA } from '../src';
import { g, L1, L2 } from './helpers';

describe('gramática regular → AFN-ε → AFD', () => {
  it('L1 produce un AFD de 3 estados con un estado final', () => {
    const dfa = grammarToDFA(g(L1));
    expect(dfa.states).toHaveLength(3);
    expect(dfa.accepting).toHaveLength(1);
    expect(dfa.start).toBe('q0');
    // determinista: a lo sumo una transición por (estado, símbolo)
    const keys = dfa.transitions.map((t) => `${t.from}-${t.symbol}`);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it('el AFN de L1 tiene estado final F y transiciones por cada producción', () => {
    const nfa = grammarToNFA(g(L1));
    expect(nfa.accepting).toEqual(['F']);
    expect(nfa.transitions).toContainEqual({ from: 'A', symbol: 'b', to: 'F' });
    expect(nfa.transitions).toContainEqual({ from: 'S', symbol: 'a', to: 'A' });
  });

  it('cadenas de varios terminales crean estados intermedios', () => {
    const nfa = grammarToNFA(g('S -> abS | c'));
    expect(nfa.states.length).toBeGreaterThan(2);
    const dfa = nfaToDFA(nfa);
    expect(simulateDFA(dfa, 'ababc').accepted).toBe(true);
    expect(simulateDFA(dfa, 'abc').accepted).toBe(true);
    expect(simulateDFA(dfa, 'ac').accepted).toBe(false);
  });

  it('producciones unitarias y ε generan transiciones ε', () => {
    const nfa = grammarToNFA(g('S -> A | ε\nA -> aA | a'));
    expect(nfa.transitions.some((t) => t.symbol === null)).toBe(true);
    expect(epsilonClosure(nfa, ['S']).has('A')).toBe(true);
    const dfa = nfaToDFA(nfa);
    expect(simulateDFA(dfa, '').accepted).toBe(true);
    expect(simulateDFA(dfa, 'aaa').accepted).toBe(true);
  });

  it('ciclos ε (S -> A, A -> S) no cuelgan la construcción', () => {
    const dfa = grammarToDFA(g('S -> A | a\nA -> S | b'));
    expect(simulateDFA(dfa, 'a').accepted).toBe(true);
    expect(simulateDFA(dfa, 'b').accepted).toBe(true);
    expect(simulateDFA(dfa, 'ab').accepted).toBe(false);
  });

  it('gramática lineal izquierda equivalente a L1', () => {
    const grammar = g('S -> Aab | ab\nA -> Aa | Ab | a | b');
    const nfa = grammarToNFA(grammar);
    expect(nfa.accepting).toEqual(['S']);
    const dfa = nfaToDFA(nfa);
    for (const w of ['ab', 'aab', 'bab', 'abab', 'bbab']) expect(simulateDFA(dfa, w).accepted).toBe(true);
    for (const w of ['', 'a', 'b', 'ba', 'abb', 'aba']) expect(simulateDFA(dfa, w).accepted).toBe(false);
  });

  it('rechaza convertir una gramática libre de contexto', () => {
    expect(() => grammarToNFA(g(L2))).toThrow(/regulares/);
  });

  it('rechaza convertir una gramática inválida', () => {
    expect(() => grammarToNFA({ nonTerminals: ['S'], terminals: ['a'], startSymbol: 'X', productions: [] })).toThrow(/inválida/);
  });
});

describe('simulateDFA', () => {
  const dfa = grammarToDFA(g(L1));

  it('acepta "aab" y deja la traza completa', () => {
    const r = simulateDFA(dfa, 'aab');
    expect(r.accepted).toBe(true);
    expect(r.halt).toBe('ACCEPTED');
    expect(r.steps).toHaveLength(4); // inicial + 3 símbolos
    expect(r.steps[3].transition).toMatch(/^δ\(q\d, b\) = q\d$/);
    expect(dfa.accepting).toContain(r.steps[3].state);
  });

  it('rechaza "aba" al terminar en un estado no final', () => {
    const r = simulateDFA(dfa, 'aba');
    expect(r.accepted).toBe(false);
    expect(r.halt).toBe('NON_ACCEPTING_STATE');
    expect(r.failure).toMatchObject({ position: 3, symbol: null });
    expect(r.steps).toHaveLength(4);
  });

  it('cadena vacía: rechazada en L1', () => {
    const r = simulateDFA(dfa, '');
    expect(r.input).toEqual([]);
    expect(r.halt).toBe('NON_ACCEPTING_STATE');
  });

  it('símbolo fuera del alfabeto: INVALID_SYMBOL en la posición exacta', () => {
    const r = simulateDFA(dfa, 'abc');
    expect(r.halt).toBe('INVALID_SYMBOL');
    expect(r.failure).toMatchObject({ position: 2, symbol: 'c' });
    expect(r.steps).toHaveLength(3); // se simuló el prefijo "ab"
  });

  it('AFD parcial: NO_TRANSITION con estado y símbolo', () => {
    const partial: DFA = {
      states: ['q0', 'q1'],
      alphabet: ['a', 'b'],
      start: 'q0',
      accepting: ['q1'],
      transitions: [{ from: 'q0', symbol: 'a', to: 'q1' }],
    };
    const r = simulateDFA(partial, 'ab');
    expect(r.halt).toBe('NO_TRANSITION');
    expect(r.failure).toMatchObject({ position: 1, symbol: 'b', state: 'q1' });
  });

  it('acepta la entrada como arreglo de símbolos', () => {
    expect(simulateDFA(dfa, ['a', 'b']).accepted).toBe(true);
  });

  it('respeta el tope MAX_STEPS', () => {
    const r = simulateDFA(dfa, 'a'.repeat(600) + 'b');
    expect(r.halt).toBe('MAX_STEPS');
  });

  it('coincide con la definición de L1 en todas las cadenas hasta largo 6', () => {
    const words: string[] = [''];
    for (let len = 1; len <= 6; len++) {
      for (let k = 0; k < 1 << len; k++) words.push([...Array(len)].map((_, i) => ((k >> i) & 1 ? 'b' : 'a')).join(''));
    }
    for (const w of words) expect(simulateDFA(dfa, w).accepted).toBe(w.endsWith('ab'));
  });
});

describe('automatonToGraph', () => {
  it('genera nodos y agrupa aristas con el mismo origen y destino', () => {
    const graph = automatonToGraph(grammarToDFA(g(L1)));
    expect(graph.nodes).toHaveLength(3);
    expect(graph.nodes.filter((n) => n.isStart)).toHaveLength(1);
    expect(graph.nodes.filter((n) => n.isAccepting)).toHaveLength(1);
    expect(graph.nodes[0].label).toMatch(/^q0 \{/);
    const ids = graph.edges.map((e) => e.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(graph.edges.every((e) => e.label === e.symbols.join(', '))).toBe(true);
  });

  it('muestra ε en las aristas del AFN', () => {
    const graph = automatonToGraph(grammarToNFA(g('S -> A\nA -> a')));
    expect(graph.edges.some((e) => e.symbols.includes('ε'))).toBe(true);
  });
});
