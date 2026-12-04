import { describe, it, expect } from 'vitest';
import { toCNF, nullableSymbols, cykParse, MAX_CYK_INPUT } from '../src';
import type { DerivationNode, Grammar } from '../src';
import { g, L1, L2 } from './helpers';

/** Concatena las hojas del árbol (sin ε). */
function yieldOf(node: DerivationNode): string {
  if (node.children.length === 0) return node.symbol === 'ε' ? '' : node.symbol;
  return node.children.map(yieldOf).join('');
}

/** Verifica que la gramática cumpla la FNC. */
function isCNF(cnf: Grammar): boolean {
  const V = new Set(cnf.nonTerminals);
  const T = new Set(cnf.terminals);
  return cnf.productions.every(
    (p) =>
      (p.right.length === 2 && V.has(p.right[0]) && V.has(p.right[1]) && p.right[0] !== cnf.startSymbol && p.right[1] !== cnf.startSymbol) ||
      (p.right.length === 1 && T.has(p.right[0])) ||
      (p.right.length === 0 && p.left === cnf.startSymbol),
  );
}

const EXPR = 'E -> E+T | T\nT -> T*F | F\nF -> (E) | a';

describe('Forma Normal de Chomsky', () => {
  it('L2 queda en FNC con S0 → ε porque ε ∈ L2', () => {
    const r = toCNF(g(L2));
    expect(isCNF(r.grammar)).toBe(true);
    expect(r.acceptsEmpty).toBe(true);
    expect(r.grammar.startSymbol).toBe('S0');
    expect(r.helpers.S0).toBe('start');
    expect(r.grammar.productions).toContainEqual({ left: 'S0', right: [] });
  });

  it('expresiones aritméticas (recursión izquierda + unitarias) quedan en FNC', () => {
    const r = toCNF(g(EXPR));
    expect(isCNF(r.grammar)).toBe(true);
    expect(r.acceptsEmpty).toBe(false);
    expect(Object.values(r.helpers)).toContain('terminal:+');
  });

  it('elimina cadenas unitarias y ε anidadas', () => {
    const r = toCNF(g('S -> AB | C\nA -> a | ε\nB -> b | ε\nC -> c'));
    expect(isCNF(r.grammar)).toBe(true);
    expect(r.acceptsEmpty).toBe(true);
  });

  it('no inventa nombres que choquen con los existentes', () => {
    const r = toCNF(g('S -> aSb | T_a\nT_a -> c'));
    const names = r.grammar.nonTerminals;
    expect(new Set(names).size).toBe(names.length);
    expect(isCNF(r.grammar)).toBe(true);
  });

  it('nullableSymbols detecta anulables indirectos', () => {
    expect([...nullableSymbols(g('S -> AB\nA -> ε\nB -> A'))].sort()).toEqual(['A', 'B', 'S']);
  });

  it('rechaza una gramática inválida', () => {
    expect(() => toCNF({ nonTerminals: ['S'], terminals: ['S'], startSymbol: 'S', productions: [] })).toThrow(/inválida/);
  });
});

describe('CYK', () => {
  it('acepta "(())" en L2 y reconstruye el árbol original', () => {
    const r = cykParse(g(L2), '(())');
    expect(r.accepted).toBe(true);
    expect(r.halt).toBe('ACCEPTED');
    expect(r.tree?.symbol).toBe('S');
    expect(yieldOf(r.tree!)).toBe('(())');
    // sin auxiliares de la FNC en el árbol
    const symbols: string[] = [];
    const walk = (n: DerivationNode) => { symbols.push(n.symbol); n.children.forEach(walk); };
    walk(r.tree!);
    expect(symbols.some((s) => /^(T_|X\d|S0)/.test(s))).toBe(false);
  });

  it('rechaza "(()" con NOT_DERIVABLE y deja la tabla triangular', () => {
    const r = cykParse(g(L2), '(()');
    expect(r.accepted).toBe(false);
    expect(r.halt).toBe('NOT_DERIVABLE');
    expect(r.table).toHaveLength(3);
    expect(r.table.map((row) => row.length)).toEqual([3, 2, 1]);
    expect(r.tree).toBeNull();
  });

  it('cadena vacía en L2 → aceptada con árbol S → ε', () => {
    const r = cykParse(g(L2), '');
    expect(r.accepted).toBe(true);
    expect(r.tree).toEqual({ symbol: 'S', children: [{ symbol: 'ε', children: [] }] });
  });

  it('cadena vacía fuera del lenguaje', () => {
    expect(cykParse(g(L1), '').halt).toBe('NOT_DERIVABLE');
  });

  it('GLC general con recursión izquierda: a+a*a', () => {
    const r = cykParse(g(EXPR), 'a+a*a');
    expect(r.accepted).toBe(true);
    expect(r.tree?.symbol).toBe('E');
    expect(yieldOf(r.tree!)).toBe('a+a*a');
    expect(cykParse(g(EXPR), '(a+a)*a').accepted).toBe(true);
    expect(cykParse(g(EXPR), 'a+*a').accepted).toBe(false);
    expect(cykParse(g(EXPR), '(a').accepted).toBe(false);
  });

  it('también funciona con gramáticas regulares (L1)', () => {
    expect(cykParse(g(L1), 'bab').accepted).toBe(true);
    expect(cykParse(g(L1), 'aba').accepted).toBe(false);
  });

  it('a^n b^n: coincide con la definición hasta largo 8', () => {
    const grammar = g('S -> aSb | ab');
    for (let len = 0; len <= 8; len++) {
      for (let k = 0; k < 1 << len; k++) {
        const w = [...Array(len)].map((_, i) => ((k >> i) & 1 ? 'b' : 'a')).join('');
        const h = len / 2;
        const expected = len > 0 && len % 2 === 0 && w === 'a'.repeat(h) + 'b'.repeat(h);
        expect(cykParse(grammar, w).accepted, w).toBe(expected);
      }
    }
  });

  it('una fila de pasos por longitud', () => {
    const r = cykParse(g(L2), '()');
    expect(r.steps).toHaveLength(3); // FNC + longitudes 1 y 2
    expect(r.steps[1].description).toMatch(/"\(": \{/);
  });

  it('símbolo inválido y tope de longitud', () => {
    expect(cykParse(g(L2), '(x)').failure).toMatchObject({ reason: 'INVALID_SYMBOL', position: 1, symbol: 'x' });
    expect(cykParse(g(L2), '('.repeat(MAX_CYK_INPUT + 1)).halt).toBe('MAX_STEPS');
  });
});
