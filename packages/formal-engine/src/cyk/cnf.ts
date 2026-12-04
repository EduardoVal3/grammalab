import type { Grammar, Production } from '../types';
import { validateAndClassifyGrammar } from '../parser/validator';
import { freshName } from '../common/input';

/** Resultado de convertir a Forma Normal de Chomsky. */
export interface CNFResult {
  /** Gramática en FNC: A → B C | A → a (y S0 → ε solo si ε ∈ L). */
  grammar: Grammar;
  /** true si ε pertenece al lenguaje (existe S0 → ε). */
  acceptsEmpty: boolean;
  /**
   * No terminales creados por la conversión y qué representan:
   * - "start": nuevo símbolo inicial (equivale al original)
   * - "terminal:<a>": T_a → a
   * - "binary": auxiliar de binarización
   */
  helpers: Record<string, string>;
}

const keyOf = (p: Production) => `${p.left}\u0000${p.right.join('\u0001')}`;

function dedupe(productions: Production[]): Production[] {
  const seen = new Set<string>();
  return productions.filter((p) => {
    const k = keyOf(p);
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

/** No terminales anulables (A ⇒* ε). */
export function nullableSymbols(grammar: Grammar): Set<string> {
  const nullable = new Set<string>();
  let changed = true;
  while (changed) {
    changed = false;
    for (const p of grammar.productions) {
      if (!nullable.has(p.left) && p.right.every((s) => nullable.has(s))) {
        nullable.add(p.left);
        changed = true;
      }
    }
  }
  return nullable;
}

/**
 * GLC → Forma Normal de Chomsky en 5 pasos:
 * 1. START: nuevo inicial S0 → S si S aparece en algún lado derecho.
 * 2. DEL:   elimina producciones ε (salvo S0 → ε si ε ∈ L).
 * 3. UNIT:  elimina producciones unitarias A → B.
 * 4. TERM:  en reglas de largo ≥ 2 reemplaza cada terminal a por T_a (T_a → a).
 * 5. BIN:   divide A → X1 X2 … Xk (k > 2) en reglas binarias.
 */
export function toCNF(grammar: Grammar): CNFResult {
  const check = validateAndClassifyGrammar(grammar);
  if (!check.isValid) throw new Error(`Gramática inválida: ${check.errors.join(' ')}`);

  const T = new Set(grammar.terminals);
  const taken = new Set([...grammar.nonTerminals, ...grammar.terminals]);
  const helpers: Record<string, string> = {};
  let productions = grammar.productions.map((p) => ({ left: p.left, right: [...p.right] }));

  // 1. START
  let start = grammar.startSymbol;
  if (productions.some((p) => p.right.includes(start))) {
    const s0 = freshName(`${start}0`, taken);
    helpers[s0] = 'start';
    productions.unshift({ left: s0, right: [start] });
    start = s0;
  }

  // 2. DEL
  const nullable = nullableSymbols({ ...grammar, productions });
  const acceptsEmpty = nullable.has(start);
  const withoutEps: Production[] = [];
  for (const p of productions) {
    const positions = p.right.map((s, i) => (nullable.has(s) ? i : -1)).filter((i) => i >= 0);
    for (let mask = 0; mask < 1 << positions.length; mask++) {
      const drop = new Set(positions.filter((_, b) => mask & (1 << b)));
      const right = p.right.filter((_, i) => !drop.has(i));
      if (right.length > 0) withoutEps.push({ left: p.left, right });
    }
  }
  productions = dedupe(withoutEps);

  // 3. UNIT
  const isUnit = (p: Production) => p.right.length === 1 && !T.has(p.right[0]);
  const lefts = [...new Set([start, ...grammar.nonTerminals, ...productions.map((p) => p.left)])];
  const unitClosure = new Map<string, Set<string>>();
  for (const A of lefts) {
    const reach = new Set([A]);
    const stack = [A];
    while (stack.length > 0) {
      const X = stack.pop()!;
      for (const p of productions) {
        if (p.left === X && isUnit(p) && !reach.has(p.right[0])) {
          reach.add(p.right[0]);
          stack.push(p.right[0]);
        }
      }
    }
    unitClosure.set(A, reach);
  }
  const nonUnit: Production[] = [];
  for (const A of lefts) {
    for (const B of unitClosure.get(A)!) {
      for (const p of productions) {
        if (p.left === B && !isUnit(p)) nonUnit.push({ left: A, right: [...p.right] });
      }
    }
  }
  productions = dedupe(nonUnit);

  // 4. TERM
  const termVar = new Map<string, string>();
  const varFor = (a: string) => {
    if (!termVar.has(a)) {
      const v = freshName(`T_${a}`, taken);
      termVar.set(a, v);
      helpers[v] = `terminal:${a}`;
    }
    return termVar.get(a)!;
  };
  productions = productions.map((p) =>
    p.right.length >= 2 ? { left: p.left, right: p.right.map((s) => (T.has(s) ? varFor(s) : s)) } : p,
  );
  for (const [a, v] of termVar) productions.push({ left: v, right: [a] });

  // 5. BIN
  const binary: Production[] = [];
  let counter = 1;
  for (const p of productions) {
    if (p.right.length <= 2) {
      binary.push(p);
      continue;
    }
    let left = p.left;
    const rest = [...p.right];
    while (rest.length > 2) {
      const first = rest.shift()!;
      const y = freshName(`X${counter++}`, taken);
      helpers[y] = 'binary';
      binary.push({ left, right: [first, y] });
      left = y;
    }
    binary.push({ left, right: rest });
  }
  productions = dedupe(binary);
  if (acceptsEmpty) productions.unshift({ left: start, right: [] });

  const nonTerminals = [
    ...new Set([
      start,
      ...productions.flatMap((p) => [p.left, ...p.right.filter((s) => !T.has(s))]),
    ]),
  ];
  return {
    grammar: { nonTerminals, terminals: [...grammar.terminals], startSymbol: start, productions },
    acceptsEmpty,
    helpers,
  };
}
