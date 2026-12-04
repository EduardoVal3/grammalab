import { describe, it, expect } from 'vitest';
import type { Grammar } from '../src';

// L2 = { (^n )^n | n >= 0 }  con  S -> (S) | ε
const L2: Grammar = {
  nonTerminals: ['S'],
  terminals: ['(', ')'],
  startSymbol: 'S',
  productions: [
    { left: 'S', right: ['(', 'S', ')'] },
    { left: 'S', right: [] }, // ε
  ],
};

describe('tipos del motor formal', () => {
  it('representa L2 con 2 producciones', () => {
    expect(L2.productions).toHaveLength(2);
  });

  it('representa ε como lado derecho vacío', () => {
    expect(L2.productions[1].right).toEqual([]);
  });

  it('el símbolo inicial pertenece a V', () => {
    expect(L2.nonTerminals).toContain(L2.startSymbol);
  });

  it('V y Σ no comparten símbolos', () => {
    const comunes = L2.nonTerminals.filter((s) => L2.terminals.includes(s));
    expect(comunes).toEqual([]);
  });
});