import { describe, it, expect } from 'vitest';
import { inferDefinitionFromText, validateAndClassifyGrammar, formatProduction } from '../src';
import type { Grammar } from '../src';

/** Atajo: texto → validación. */
function check(text: string) {
  const { syntaxErrors, ...g } = inferDefinitionFromText(text);
  return validateAndClassifyGrammar(g, syntaxErrors);
}

describe('formatProduction', () => {
  it('muestra ε cuando el lado derecho está vacío', () => {
    expect(formatProduction({ left: 'S', right: [] })).toBe('S -> ε');
    expect(formatProduction({ left: 'S', right: ['(', 'S', ')'] })).toBe('S -> ( S )');
  });
});

describe('clasificación Chomsky', () => {
  it('L1 (termina en ab) es REGULAR lineal derecha', () => {
    const r = check('S -> aS | bS | aA\nA -> b');
    expect(r.isValid).toBe(true);
    expect(r.chomskyType).toBe('REGULAR');
    expect(r.regularLinearity).toBe('RIGHT_LINEAR');
    expect(r.nonRegularProductions).toEqual([]);
  });

  it('gramática lineal izquierda es REGULAR', () => {
    const r = check('S -> Sa | Sb | Aab\nA -> ε');
    expect(r.chomskyType).toBe('REGULAR');
    expect(r.regularLinearity).toBe('LEFT_LINEAR');
  });

  it('solo terminales y ε también es regular', () => {
    expect(check('S -> ab | ε').chomskyType).toBe('REGULAR');
  });

  it('L2 = (^n )^n es LIBRE DE CONTEXTO y señala la regla culpable', () => {
    const r = check('S -> (S) | ε');
    expect(r.isValid).toBe(true);
    expect(r.chomskyType).toBe('CONTEXT_FREE');
    expect(r.regularLinearity).toBeNull();
    expect(r.nonRegularProductions).toHaveLength(1);
    expect(r.nonRegularProductions[0]).toMatchObject({ index: 0, rule: 'S -> ( S )' });
  });

  it('a^n b^n (S -> aSb) es libre de contexto', () => {
    expect(check('S -> aSb | ab').chomskyType).toBe('CONTEXT_FREE');
  });

  it('mezclar lineal derecha e izquierda es libre de contexto', () => {
    const r = check('S -> aA\nA -> Sb | b');
    expect(r.chomskyType).toBe('CONTEXT_FREE');
    expect(r.nonRegularProductions.map((d) => d.rule)).toEqual(['A -> S b']);
    expect(r.nonRegularProductions[0].reason).toMatch(/mezclar/);
  });

  it('dos no terminales en el lado derecho es libre de contexto', () => {
    expect(check('S -> AB\nA -> a\nB -> b').chomskyType).toBe('CONTEXT_FREE');
  });
});

describe('validación estructural', () => {
  const base: Grammar = {
    nonTerminals: ['S'],
    terminals: ['a'],
    startSymbol: 'S',
    productions: [{ left: 'S', right: ['a'] }],
  };

  it('gramática mínima válida sin errores ni advertencias', () => {
    const r = validateAndClassifyGrammar(base);
    expect(r.errors).toEqual([]);
    expect(r.warnings).toEqual([]);
  });

  it('error si V ∩ Σ no es vacío', () => {
    const r = validateAndClassifyGrammar({ ...base, terminals: ['a', 'S'] });
    expect(r.isValid).toBe(false);
    expect(r.chomskyType).toBeNull();
    expect(r.errors.join()).toMatch(/V ∩ Σ/);
  });

  it('error si S no está en V o falta', () => {
    expect(validateAndClassifyGrammar({ ...base, startSymbol: 'X' }).errors.join()).toMatch(/pertenecer a V/);
    expect(validateAndClassifyGrammar({ ...base, startSymbol: '' }).errors.join()).toMatch(/símbolo inicial/);
  });

  it('error si un símbolo no está declarado', () => {
    const r = validateAndClassifyGrammar({ ...base, productions: [{ left: 'S', right: ['a', 'b'] }] });
    expect(r.errors.join()).toMatch(/"b" no está declarado/);
  });

  it('error si el lado izquierdo no está en V', () => {
    const r = validateAndClassifyGrammar({ ...base, productions: [{ left: 'a', right: ['a'] }] });
    expect(r.errors.join()).toMatch(/"a" no está en V/);
  });

  it('error si no hay producciones o V está vacío', () => {
    expect(validateAndClassifyGrammar({ ...base, productions: [] }).errors.join()).toMatch(/al menos una producción/);
    expect(validateAndClassifyGrammar({ ...base, nonTerminals: [] }).errors.join()).toMatch(/al menos un no terminal/);
  });

  it('propaga errores de sintaxis del parser', () => {
    const r = check('S -> a\nS aSb');
    expect(r.isValid).toBe(false);
    expect(r.errors[0]).toMatch(/Línea 2/);
  });

  it('advierte producciones repetidas', () => {
    expect(check('S -> a | a').warnings.join()).toMatch(/repetida/);
  });
});

describe('símbolos inalcanzables e improductivos', () => {
  it('detecta inalcanzables', () => {
    const r = check('S -> a\nB -> b');
    expect(r.isValid).toBe(true);
    expect(r.unreachableSymbols).toEqual(['B']);
  });

  it('detecta improductivos (A -> aA nunca termina)', () => {
    const r = check('S -> a | A\nA -> aA');
    expect(r.unproductiveSymbols).toEqual(['A']);
    expect(r.unreachableSymbols).toEqual([]);
  });

  it('advierte si S es improductivo (lenguaje vacío)', () => {
    const r = check('S -> aS');
    expect(r.unproductiveSymbols).toEqual(['S']);
    expect(r.warnings.join()).toMatch(/lenguaje generado es vacío/);
  });

  it('ε cuenta como productivo', () => {
    expect(check('S -> (S) | ε').unproductiveSymbols).toEqual([]);
  });
});