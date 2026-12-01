import { describe, it, expect } from 'vitest';
import { parseProductionsFromText, inferDefinitionFromText } from '../src';

describe('parseProductionsFromText', () => {
  it('separa alternativas con | y reconoce ε', () => {
    const r = parseProductionsFromText('S -> aSb | ε', ['S']);
    expect(r.syntaxErrors).toEqual([]);
    expect(r.productions).toEqual([
      { left: 'S', right: ['a', 'S', 'b'] },
      { left: 'S', right: [] },
    ]);
  });

  it('acepta la flecha →, lambda y varias líneas', () => {
    const r = parseProductionsFromText('S → aA\nA -> b | lambda', ['S', 'A']);
    expect(r.productions).toEqual([
      { left: 'S', right: ['a', 'A'] },
      { left: 'A', right: ['b'] },
      { left: 'A', right: [] },
    ]);
  });

  it('ignora líneas vacías y comentarios', () => {
    const r = parseProductionsFromText('# L1\n\n// regla\nS -> a', ['S']);
    expect(r.productions).toHaveLength(1);
    expect(r.syntaxErrors).toEqual([]);
  });

  it('reporta línea sin flecha', () => {
    const r = parseProductionsFromText('S -> a\nS aSb', ['S']);
    expect(r.syntaxErrors).toHaveLength(1);
    expect(r.syntaxErrors[0]).toMatch(/Línea 2/);
  });

  it('reporta lado izquierdo o derecho vacío', () => {
    expect(parseProductionsFromText('-> a', []).syntaxErrors[0]).toMatch(/izquierda/);
    expect(parseProductionsFromText('S ->', ['S']).syntaxErrors[0]).toMatch(/lado derecho/);
  });

  it('reporta alternativa vacía junto a |', () => {
    const r = parseProductionsFromText('S -> a | | b', ['S']);
    expect(r.syntaxErrors).toHaveLength(1);
    expect(r.productions).toHaveLength(2);
  });

  it('reporta lado izquierdo con varios símbolos', () => {
    expect(parseProductionsFromText('S A -> a', []).syntaxErrors[0]).toMatch(/un solo no terminal/);
  });
});

describe('inferDefinitionFromText', () => {
  it('infiere L2 = { (^n )^n }', () => {
    const g = inferDefinitionFromText('S -> (S) | ε');
    expect(g.nonTerminals).toEqual(['S']);
    expect(g.terminals).toEqual(['(', ')']);
    expect(g.startSymbol).toBe('S');
    expect(g.productions).toHaveLength(2);
  });

  it('infiere L1 (termina en ab) con varios no terminales', () => {
    const g = inferDefinitionFromText('S -> aS | bS | aA\nA -> b');
    expect(g.nonTerminals).toEqual(['S', 'A']);
    expect(g.terminals).toEqual(['a', 'b']);
    expect(g.productions).toHaveLength(4);
  });

  it('reconoce no terminales de varios caracteres', () => {
    const g = inferDefinitionFromText('S -> aA1\nA1 -> b');
    expect(g.productions[0].right).toEqual(['a', 'A1']);
    expect(g.terminals).toEqual(['a', 'b']);
  });

  it('respeta el símbolo inicial elegido si existe en V', () => {
    expect(inferDefinitionFromText('S -> A\nA -> a', 'A').startSymbol).toBe('A');
    expect(inferDefinitionFromText('S -> A\nA -> a', 'X').startSymbol).toBe('S');
  });

  it('texto vacío produce gramática vacía sin errores', () => {
    const g = inferDefinitionFromText('');
    expect(g.nonTerminals).toEqual([]);
    expect(g.startSymbol).toBe('');
    expect(g.syntaxErrors).toEqual([]);
  });
});