import { describe, it, expect } from 'vitest';
import { isEpsilonToken, tokenizeRightHandSide } from '../src';

describe('isEpsilonToken', () => {
  it.each(['ε', 'λ', 'lambda', 'LAMBDA', "''", '', '  '])('reconoce "%s" como ε', (t) => {
    expect(isEpsilonToken(t)).toBe(true);
  });

  it.each(['a', 'S', 'eps', '(', 'ab'])('"%s" NO es ε', (t) => {
    expect(isEpsilonToken(t)).toBe(false);
  });
});

describe('tokenizeRightHandSide', () => {
  it('ε produce arreglo vacío', () => {
    expect(tokenizeRightHandSide('ε', ['S', 'a'])).toEqual([]);
  });

  it('separa símbolos de un carácter pegados', () => {
    expect(tokenizeRightHandSide('aSb', ['S', 'a', 'b'])).toEqual(['a', 'S', 'b']);
  });

  it('funciona con paréntesis (L2)', () => {
    expect(tokenizeRightHandSide('(S)', ['S', '(', ')'])).toEqual(['(', 'S', ')']);
  });

  it('respeta espacios como separadores', () => {
    expect(tokenizeRightHandSide('a A1 b', ['A1', 'a', 'b'])).toEqual(['a', 'A1', 'b']);
  });

  it('reconoce símbolos de varios caracteres sin espacios (el más largo primero)', () => {
    expect(tokenizeRightHandSide('aA1b', ['A', 'A1', 'a', 'b'])).toEqual(['a', 'A1', 'b']);
  });

  it('ignora espacios al inicio y al final', () => {
    expect(tokenizeRightHandSide('  aS  ', ['S', 'a'])).toEqual(['a', 'S']);
  });
});