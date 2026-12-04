import { describe, it, expect } from 'vitest';
import { simulatePDA, grammarToPDA, simulateGrammarPDA, L2_PARENTHESES_PDA, MAX_STEPS } from '../src';
import type { PDA } from '../src';
import { g, L2 } from './helpers';

/** PDA de a^n b^n (n ≥ 1) que acepta por pila vacía. */
const ANBN_EMPTY_STACK: PDA = {
  states: ['p', 'r'],
  inputAlphabet: ['a', 'b'],
  stackAlphabet: ['Z', 'A'],
  start: 'p',
  initialStack: 'Z',
  accepting: [],
  acceptBy: 'EMPTY_STACK',
  transitions: [
    { from: 'p', input: 'a', pop: 'Z', push: ['Z', 'A'], to: 'p' },
    { from: 'p', input: 'a', pop: 'A', push: ['A', 'A'], to: 'p' },
    { from: 'p', input: 'b', pop: 'A', push: [], to: 'r' },
    { from: 'r', input: 'b', pop: 'A', push: [], to: 'r' },
    { from: 'r', input: null, pop: 'Z', push: [], to: 'r' },
  ],
};

describe('PDA de L2 = (^n )^n', () => {
  it('acepta "(())" y vacía la pila hasta el fondo', () => {
    const r = simulatePDA(L2_PARENTHESES_PDA, '(())');
    expect(r.accepted).toBe(true);
    expect(r.halt).toBe('ACCEPTED');
    const last = r.steps[r.steps.length - 1];
    expect(last.state).toBe('q2');
    expect(last.stack).toEqual(['Z']);
  });

  it('la traza muestra push y pop con la pila en cada paso', () => {
    const r = simulatePDA(L2_PARENTHESES_PDA, '(())');
    expect(r.steps[0].stack).toEqual(['Z']);
    expect(r.steps[1]).toMatchObject({ symbol: '(', stackOperation: 'push', stack: ['Z', '('] });
    expect(r.steps[2]).toMatchObject({ symbol: '(', stackOperation: 'push', stack: ['Z', '(', '('] });
    expect(r.steps[3]).toMatchObject({ symbol: ')', stackOperation: 'pop', stack: ['Z', '('] });
    expect(r.steps[5]).toMatchObject({ symbol: null, stackOperation: 'noop' }); // ε hacia q2
    expect(r.steps[1].transition).toBe('δ(q0, (, Z) = (q0, (Z)');
  });

  it('acepta la cadena vacía (n = 0)', () => {
    expect(simulatePDA(L2_PARENTHESES_PDA, '').accepted).toBe(true);
    expect(simulatePDA(L2_PARENTHESES_PDA, 'ε').accepted).toBe(true);
  });

  it('"(()" → STACK_NOT_EMPTY con un "(" residual', () => {
    const r = simulatePDA(L2_PARENTHESES_PDA, '(()');
    expect(r.accepted).toBe(false);
    expect(r.halt).toBe('STACK_NOT_EMPTY');
    expect(r.failure).toMatchObject({ position: 3, symbol: null, stack: ['Z', '('] });
    expect(r.failure?.message).toMatch(/1 símbolo/);
  });

  it('"())" → STACK_UNDERFLOW en el último ")"', () => {
    const r = simulatePDA(L2_PARENTHESES_PDA, '())');
    expect(r.halt).toBe('STACK_UNDERFLOW');
    expect(r.failure).toMatchObject({ position: 2, symbol: ')', stack: ['Z'] });
  });

  it('")" → STACK_UNDERFLOW en la posición 0', () => {
    expect(simulatePDA(L2_PARENTHESES_PDA, ')').failure).toMatchObject({ reason: 'STACK_UNDERFLOW', position: 0 });
  });

  it('"()()" no pertenece a L2 → NO_TRANSITION al reabrir', () => {
    const r = simulatePDA(L2_PARENTHESES_PDA, '()()');
    expect(r.halt).toBe('NO_TRANSITION');
    expect(r.failure).toMatchObject({ position: 2, symbol: '(' });
  });

  it('símbolo inválido', () => {
    const r = simulatePDA(L2_PARENTHESES_PDA, '(a)');
    expect(r.halt).toBe('INVALID_SYMBOL');
    expect(r.failure).toMatchObject({ position: 1, symbol: 'a' });
  });

  it('coincide con L2 para todas las cadenas de "(" y ")" hasta largo 8', () => {
    for (let len = 0; len <= 8; len++) {
      for (let k = 0; k < 1 << len; k++) {
        const w = [...Array(len)].map((_, i) => ((k >> i) & 1 ? ')' : '(')).join('');
        const h = len / 2;
        const expected = len % 2 === 0 && w === '('.repeat(h) + ')'.repeat(h);
        expect(simulatePDA(L2_PARENTHESES_PDA, w).accepted, w).toBe(expected);
      }
    }
  });
});

describe('PDA por pila vacía (a^n b^n)', () => {
  it('acepta aabb y rechaza aab / abb', () => {
    expect(simulatePDA(ANBN_EMPTY_STACK, 'aabb').accepted).toBe(true);
    expect(simulatePDA(ANBN_EMPTY_STACK, 'aab').halt).toBe('STACK_NOT_EMPTY');
    expect(simulatePDA(ANBN_EMPTY_STACK, 'abb').halt).toBe('STACK_UNDERFLOW');
  });
});

describe('protección contra ciclos ε', () => {
  it('un PDA que apila en ciclo ε se detiene con MAX_STEPS', () => {
    const loop: PDA = {
      states: ['q'],
      inputAlphabet: ['a'],
      stackAlphabet: ['Z', 'X'],
      start: 'q',
      initialStack: 'Z',
      accepting: [],
      acceptBy: 'FINAL_STATE',
      transitions: [
        { from: 'q', input: null, pop: null, push: ['X'], to: 'q' },
        { from: 'q', input: 'b', pop: 'X', push: [], to: 'q' },
      ],
    };
    const r = simulatePDA(loop, '');
    expect(r.accepted).toBe(false);
    expect(r.halt).toBe('MAX_STEPS');
    expect(r.steps.length).toBeLessThanOrEqual(MAX_STEPS + 1);
  });

  it('un ciclo ε sin crecimiento de pila termina por estados visitados', () => {
    const cycle: PDA = {
      states: ['p', 'q'],
      inputAlphabet: ['a'],
      stackAlphabet: ['Z'],
      start: 'p',
      initialStack: 'Z',
      accepting: [],
      acceptBy: 'FINAL_STATE',
      transitions: [
        { from: 'p', input: null, pop: null, push: [], to: 'q' },
        { from: 'q', input: null, pop: null, push: [], to: 'p' },
      ],
    };
    expect(simulatePDA(cycle, 'a').halt).toBe('NO_TRANSITION');
  });
});

describe('GLC → PDA (análisis descendente)', () => {
  it('construye el PDA estándar de L2', () => {
    const pda = grammarToPDA(g(L2));
    expect(pda.states).toEqual(['q0', 'q', 'f']);
    expect(pda.transitions).toContainEqual({ from: 'q', input: null, pop: 'S', push: [')', 'S', '('], to: 'q' });
    expect(pda.transitions).toContainEqual({ from: 'q', input: '(', pop: '(', push: [], to: 'q' });
  });

  it('simula L2 desde la gramática', () => {
    const grammar = g(L2);
    expect(simulateGrammarPDA(grammar, '(())').accepted).toBe(true);
    expect(simulateGrammarPDA(grammar, '').accepted).toBe(true);
    expect(simulateGrammarPDA(grammar, '(()').accepted).toBe(false);
  });

  it('soporta recursión izquierda gracias a la poda', () => {
    const expr = g('E -> E+T | T\nT -> T*F | F\nF -> (E) | a');
    expect(simulateGrammarPDA(expr, 'a+a*a').accepted).toBe(true);
    expect(simulateGrammarPDA(expr, '(a+a)*a').accepted).toBe(true);
    const bad = simulateGrammarPDA(expr, 'a+*a');
    expect(bad.accepted).toBe(false);
    expect(bad.halt).not.toBe('MAX_STEPS');
  });

  it('a^n b^n desde la gramática S -> aSb | ab', () => {
    const grammar = g('S -> aSb | ab');
    expect(simulateGrammarPDA(grammar, 'aaabbb').accepted).toBe(true);
    expect(simulateGrammarPDA(grammar, 'aabbb').accepted).toBe(false);
  });

  it('rechaza construir el PDA de una gramática inválida', () => {
    expect(() => grammarToPDA({ nonTerminals: [], terminals: ['a'], startSymbol: 'S', productions: [] })).toThrow(/inválida/);
  });
});
