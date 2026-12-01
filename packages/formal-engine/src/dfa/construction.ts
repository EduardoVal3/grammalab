import type { DFA, DFATransition, Grammar, NFA, NFATransition } from '../types';
import { validateAndClassifyGrammar } from '../parser/validator';
import { freshName } from '../common/input';

/**
 * Gramática regular → AFN-ε.
 *
 * Lineal derecha (A → w B | w):
 *   estados = V ∪ {F}; inicio = S; final = F.
 *   A → a1…ak B   ⇒  A -a1-> · -a2-> … -ak-> B   (k = 0 ⇒ A -ε-> B)
 *   A → a1…ak     ⇒  A -a1-> … -ak-> F            (ε ⇒ A -ε-> F)
 *
 * Lineal izquierda (A → B w | w):
 *   estados = V ∪ {I}; inicio = I; final = S.
 *   A → B a1…ak   ⇒  B -a1-> … -ak-> A
 *   A → a1…ak     ⇒  I -a1-> … -ak-> A
 *
 * Lanza un Error si la gramática no es válida o no es regular.
 */
export function grammarToNFA(grammar: Grammar): NFA {
  const check = validateAndClassifyGrammar(grammar);
  if (!check.isValid) {
    throw new Error(`Gramática inválida: ${check.errors.join(' ')}`);
  }
  if (check.chomskyType !== 'REGULAR') {
    throw new Error('Solo las gramáticas regulares (Tipo 3) se convierten a AFN/AFD; usa PDA o CYK.');
  }

  const V = new Set(grammar.nonTerminals);
  const taken = new Set([...grammar.nonTerminals, ...grammar.terminals]);
  const states = [...grammar.nonTerminals];
  const transitions: NFATransition[] = [];

  /** Encadena `from -w1-> … -wk-> to` creando estados intermedios. */
  const chain = (from: string, word: string[], to: string, hint: string) => {
    if (word.length === 0) {
      transitions.push({ from, symbol: null, to });
      return;
    }
    let current = from;
    word.forEach((symbol, i) => {
      const next = i === word.length - 1 ? to : freshName(`${hint}_${i + 1}`, taken);
      if (next !== to) states.push(next);
      transitions.push({ from: current, symbol, to: next });
      current = next;
    });
  };

  if (check.regularLinearity === 'RIGHT_LINEAR') {
    const final = freshName('F', taken);
    states.push(final);
    grammar.productions.forEach((p, idx) => {
      const last = p.right[p.right.length - 1];
      const endsInVar = last !== undefined && V.has(last);
      const word = endsInVar ? p.right.slice(0, -1) : p.right;
      chain(p.left, word, endsInVar ? last : final, `${p.left}${idx}`);
    });
    return { states, alphabet: [...grammar.terminals], start: grammar.startSymbol, accepting: [final], transitions };
  }

  // LEFT_LINEAR
  const initial = freshName('I', taken);
  states.unshift(initial);
  grammar.productions.forEach((p, idx) => {
    const first = p.right[0];
    const startsWithVar = first !== undefined && V.has(first);
    const word = startsWithVar ? p.right.slice(1) : p.right;
    chain(startsWithVar ? first : initial, word, p.left, `${p.left}${idx}`);
  });
  return { states, alphabet: [...grammar.terminals], start: initial, accepting: [grammar.startSymbol], transitions };
}

/** Cerradura ε de un conjunto de estados. */
export function epsilonClosure(nfa: NFA, states: Iterable<string>): Set<string> {
  const closure = new Set(states);
  const stack = [...closure];
  while (stack.length > 0) {
    const s = stack.pop()!;
    for (const t of nfa.transitions) {
      if (t.from === s && t.symbol === null && !closure.has(t.to)) {
        closure.add(t.to);
        stack.push(t.to);
      }
    }
  }
  return closure;
}

/** Estados alcanzables desde `states` leyendo `symbol` (sin cerradura). */
function move(nfa: NFA, states: Set<string>, symbol: string): Set<string> {
  const out = new Set<string>();
  for (const t of nfa.transitions) {
    if (t.symbol === symbol && states.has(t.from)) out.add(t.to);
  }
  return out;
}

/**
 * AFN-ε → AFD por construcción de subconjuntos.
 * Los estados se nombran q0, q1, … en orden de descubrimiento; `subsets` guarda qué
 * estados del AFN representa cada uno. El conjunto vacío no se crea (AFD parcial).
 */
export function nfaToDFA(nfa: NFA): DFA {
  const order = new Map(nfa.states.map((s, i) => [s, i]));
  const keyOf = (set: Set<string>) =>
    [...set].sort((a, b) => (order.get(a) ?? 0) - (order.get(b) ?? 0)).join(',');

  const startSet = epsilonClosure(nfa, [nfa.start]);
  const names = new Map<string, string>([[keyOf(startSet), 'q0']]);
  const subsets: Record<string, string[]> = { q0: keyOf(startSet).split(',').filter(Boolean) };
  const queue: Set<string>[] = [startSet];
  const transitions: DFATransition[] = [];

  while (queue.length > 0) {
    const current = queue.shift()!;
    const from = names.get(keyOf(current))!;
    for (const symbol of nfa.alphabet) {
      const target = epsilonClosure(nfa, move(nfa, current, symbol));
      if (target.size === 0) continue;
      const key = keyOf(target);
      if (!names.has(key)) {
        const name = `q${names.size}`;
        names.set(key, name);
        subsets[name] = key.split(',');
        queue.push(target);
      }
      transitions.push({ from, symbol, to: names.get(key)! });
    }
  }

  const accepting = new Set(nfa.accepting);
  const states = [...names.values()];
  return {
    states,
    alphabet: [...nfa.alphabet],
    start: 'q0',
    accepting: states.filter((q) => subsets[q].some((s) => accepting.has(s))),
    transitions,
    subsets,
  };
}

/** Atajo: gramática regular → AFD. */
export function grammarToDFA(grammar: Grammar): DFA {
  return nfaToDFA(grammarToNFA(grammar));
}
