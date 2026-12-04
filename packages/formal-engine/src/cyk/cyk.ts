import { MAX_CYK_INPUT } from '../types';
import type { CYKResult, DerivationNode, Grammar, SimulationStep } from '../types';
import { tokenizeInput, showSymbols } from '../common/input';
import { toCNF } from './cnf';

type Back = { kind: 'terminal'; symbol: string } | { kind: 'binary'; split: number; B: string; C: string };

/**
 * Algoritmo CYK sobre la FNC de cualquier GLC válida.
 * - `table[len - 1][i]`: no terminales que derivan la subcadena w[i … i+len-1].
 * - Si se acepta, reconstruye el árbol de derivación (quitando los auxiliares de la FNC;
 *   las cadenas de producciones unitarias quedan resumidas en un solo paso).
 */
export function cykParse(grammar: Grammar, input: string | string[]): CYKResult {
  const cnf = toCNF(grammar);
  const g = cnf.grammar;
  const original = grammar.startSymbol;
  const { symbols: w, invalidAt, invalidSymbol } = tokenizeInput(input, grammar.terminals);
  const n = w.length;

  const base = { engine: 'CYK' as const, input: w };
  const initialStep: SimulationStep = {
    step: 0,
    state: g.startSymbol,
    position: 0,
    symbol: null,
    transition: null,
    description: `Gramática convertida a FNC (${g.productions.length} producciones). Entrada "${showSymbols(w)}".`,
  };

  if (invalidAt !== null) {
    return {
      ...base,
      accepted: false,
      halt: 'INVALID_SYMBOL',
      steps: [initialStep],
      table: [],
      tree: null,
      failure: {
        reason: 'INVALID_SYMBOL',
        position: invalidAt,
        symbol: invalidSymbol,
        state: null,
        message: `El símbolo "${invalidSymbol}" (posición ${invalidAt}) no pertenece a Σ = {${grammar.terminals.join(', ')}}.`,
      },
    };
  }

  if (n > MAX_CYK_INPUT) {
    return {
      ...base,
      accepted: false,
      halt: 'MAX_STEPS',
      steps: [initialStep],
      table: [],
      tree: null,
      failure: {
        reason: 'MAX_STEPS',
        position: MAX_CYK_INPUT,
        symbol: w[MAX_CYK_INPUT],
        state: null,
        message: `CYK admite como máximo ${MAX_CYK_INPUT} símbolos de entrada.`,
      },
    };
  }

  if (n === 0) {
    const accepted = cnf.acceptsEmpty;
    return {
      ...base,
      accepted,
      halt: accepted ? 'ACCEPTED' : 'NOT_DERIVABLE',
      steps: [initialStep],
      table: [],
      tree: accepted ? { symbol: original, children: [{ symbol: 'ε', children: [] }] } : null,
      failure: accepted
        ? null
        : { reason: 'NOT_DERIVABLE', position: 0, symbol: null, state: null, message: `${original} no deriva la cadena vacía ε.` },
    };
  }

  const unary = g.productions.filter((p) => p.right.length === 1);
  const binary = g.productions.filter((p) => p.right.length === 2);
  const table: Set<string>[][] = [];
  const back = new Map<string, Back>();
  const steps: SimulationStep[] = [initialStep];

  for (let len = 1; len <= n; len++) {
    const row: Set<string>[] = [];
    for (let i = 0; i + len <= n; i++) {
      const cell = new Set<string>();
      if (len === 1) {
        for (const p of unary) {
          if (p.right[0] === w[i]) {
            cell.add(p.left);
            back.set(`${len},${i},${p.left}`, { kind: 'terminal', symbol: w[i] });
          }
        }
      } else {
        for (let s = 1; s < len; s++) {
          const L = table[s - 1][i];
          const R = table[len - s - 1][i + s];
          for (const p of binary) {
            if (!cell.has(p.left) && L.has(p.right[0]) && R.has(p.right[1])) {
              cell.add(p.left);
              back.set(`${len},${i},${p.left}`, { kind: 'binary', split: s, B: p.right[0], C: p.right[1] });
            }
          }
        }
      }
      row.push(cell);
    }
    table.push(row);
    steps.push({
      step: len,
      state: `longitud ${len}`,
      position: len,
      symbol: null,
      transition: null,
      description: row
        .map((cell, i) => `"${w.slice(i, i + len).join('')}": {${[...cell].join(', ') || '∅'}}`)
        .join('; '),
    });
  }

  const accepted = table[n - 1][0].has(g.startSymbol);
  const plainTable = table.map((row) => row.map((cell) => [...cell]));

  if (!accepted) {
    return {
      ...base,
      accepted: false,
      halt: 'NOT_DERIVABLE',
      steps,
      table: plainTable,
      tree: null,
      failure: {
        reason: 'NOT_DERIVABLE',
        position: n,
        symbol: null,
        state: null,
        message: `${original} no aparece en la celda superior de la tabla CYK: la cadena no se puede derivar.`,
      },
    };
  }

  const build = (A: string, len: number, i: number): DerivationNode => {
    const b = back.get(`${len},${i},${A}`)!;
    if (b.kind === 'terminal') return { symbol: A, children: [{ symbol: b.symbol, children: [] }] };
    return { symbol: A, children: [build(b.B, b.split, i), build(b.C, len - b.split, i + b.split)] };
  };

  return {
    ...base,
    accepted: true,
    halt: 'ACCEPTED',
    steps,
    table: plainTable,
    tree: simplifyTree(build(g.startSymbol, n, 0), cnf.helpers, original)[0],
    failure: null,
  };
}

/** Quita del árbol los auxiliares de la FNC (T_a, X1…) y renombra S0 como el inicial original. */
function simplifyTree(node: DerivationNode, helpers: Record<string, string>, original: string): DerivationNode[] {
  const kind = helpers[node.symbol];
  if (node.children.length === 0) return [node];
  const children = node.children.flatMap((c) => simplifyTree(c, helpers, original));
  if (kind === 'binary') return children;
  if (kind?.startsWith('terminal:')) return children;
  return [{ symbol: kind === 'start' ? original : node.symbol, children }];
}
