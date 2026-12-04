import { describe, it, expect } from 'vitest';
import {
  cykParse,
  diagnoseString,
  findMinimalCorrection,
  generateCounterexample,
  generateValidStrings,
  grammarToDFA,
  grammarToNFA,
  L2_PARENTHESES_PDA,
  MAX_CYK_INPUT,
  MAX_STEPS,
  simulateDFA,
  simulateGrammarPDA,
  simulatePDA,
  toCNF,
  validateAndClassifyGrammar,
} from '../src';
import type { DerivationNode, Grammar, PDA } from '../src';
import { g, L1, L2 } from './helpers';

function yieldOf(node: DerivationNode): string {
  if (node.children.length === 0) return node.symbol === 'ε' ? '' : node.symbol;
  return node.children.map(yieldOf).join('');
}

function collectNodeSymbols(node: DerivationNode, acc: string[] = []): string[] {
  acc.push(node.symbol);
  for (const child of node.children) collectNodeSymbols(child, acc);
  return acc;
}

function isCNF(cnf: Grammar): boolean {
  const V = new Set(cnf.nonTerminals);
  const T = new Set(cnf.terminals);
  return cnf.productions.every(
    (p) =>
      (p.right.length === 2 &&
        V.has(p.right[0]) &&
        V.has(p.right[1]) &&
        p.right[0] !== cnf.startSymbol &&
        p.right[1] !== cnf.startSymbol) ||
      (p.right.length === 1 && T.has(p.right[0])) ||
      (p.right.length === 0 && p.left === cnf.startSymbol),
  );
}

function allBinaryWords(a: string, b: string, maxLen: number): string[] {
  const words: string[] = [''];
  for (let len = 1; len <= maxLen; len++) {
    for (let k = 0; k < 1 << len; k++) {
      words.push([...Array(len)].map((_, i) => ((k >> i) & 1 ? b : a)).join(''));
    }
  }
  return words;
}

describe('QA 4.1 — Gramáticas regulares (lineal derecha, izquierda, mezcla y casos borde)', () => {
  it('equivalencia exhaustiva entre lineal derecha e izquierda para L1, paridad de "a" e identificadores', () => {
    // 1. L1: termina en ab
    const l1Right = grammarToDFA(g(L1));
    const l1Left = grammarToDFA(g('S -> Aab | ab\nA -> Aa | Ab | a | b'));
    for (const w of allBinaryWords('a', 'b', 6)) {
      expect(simulateDFA(l1Right, w).accepted, `L1 right "${w}"`).toBe(w.endsWith('ab'));
      expect(simulateDFA(l1Left, w).accepted, `L1 left "${w}"`).toBe(w.endsWith('ab'));
    }

    // 2. Cantidad par de 'a' sobre {a, b} (incluye ε)
    const evenRightG = g('S -> aA | bS | ε\nA -> aS | bA');
    const evenLeftG = g('S -> Aa | Sb | ε\nA -> Sa | Ab');
    expect(validateAndClassifyGrammar(evenRightG).regularLinearity).toBe('RIGHT_LINEAR');
    expect(validateAndClassifyGrammar(evenLeftG).regularLinearity).toBe('LEFT_LINEAR');

    const evenRightDfa = grammarToDFA(evenRightG);
    const evenLeftDfa = grammarToDFA(evenLeftG);
    for (const w of allBinaryWords('a', 'b', 6)) {
      const expected = [...w].filter((c) => c === 'a').length % 2 === 0;
      expect(simulateDFA(evenRightDfa, w).accepted, `even right "${w}"`).toBe(expected);
      expect(simulateDFA(evenLeftDfa, w).accepted, `even left "${w}"`).toBe(expected);
    }

    // 3. Identificadores: l(l|d)*
    const idRight = grammarToDFA(g('I -> lR\nR -> lR | dR | ε'));
    const idLeft = grammarToDFA(g('I -> Il | Id | l'));
    for (const w of allBinaryWords('l', 'd', 5)) {
      const expected = /^[ld]+$/.test(w) && w.startsWith('l');
      expect(simulateDFA(idRight, w).accepted, `id right "${w}"`).toBe(expected);
      expect(simulateDFA(idLeft, w).accepted, `id left "${w}"`).toBe(expected);
    }
  });

  it('rechaza regularidad al mezclar lineal derecha e izquierda', () => {
    const mixedIndirect = g('S -> aA\nA -> Sb | b');
    const res1 = validateAndClassifyGrammar(mixedIndirect);
    expect(res1.isValid).toBe(true);
    expect(res1.chomskyType).toBe('CONTEXT_FREE');
    expect(res1.regularLinearity).toBeNull();
    expect(res1.nonRegularProductions).toHaveLength(1);
    expect(res1.nonRegularProductions[0].reason).toMatch(/mezclar/);
    expect(() => grammarToNFA(mixedIndirect)).toThrow(/regulares/);
    expect(() => grammarToDFA(mixedIndirect)).toThrow(/regulares/);

    const mixedSameNonTerminal = g('S -> aA | Sb | b\nA -> a');
    const res2 = validateAndClassifyGrammar(mixedSameNonTerminal);
    expect(res2.chomskyType).toBe('CONTEXT_FREE');
    expect(res2.nonRegularProductions.map((p) => p.rule)).toEqual(['S -> S b']);
    expect(res2.nonRegularProductions[0].reason).toMatch(/mezclar/);
  });

  it('no culpa a reglas lineales izquierdas cuando no hay ninguna regla estrictamente lineal derecha', () => {
    const leftPlusNested = g('S -> Sa | aSb | ε');
    const res = validateAndClassifyGrammar(leftPlusNested);
    expect(res.isValid).toBe(true);
    expect(res.chomskyType).toBe('CONTEXT_FREE');
    expect(res.nonRegularProductions).toHaveLength(1);
    expect(res.nonRegularProductions[0].rule).toBe('S -> a S b');
    expect(res.nonRegularProductions[0].reason).not.toMatch(/mezclar/);
  });
});

describe('QA 4.1 — ε-producciones, ciclos ε, símbolos inalcanzables e improductivos', () => {
  it('gramática que solo genera ε (con Σ vacío y con Σ no vacío)', () => {
    const onlyEps: Grammar = {
      nonTerminals: ['S'],
      terminals: [],
      startSymbol: 'S',
      productions: [{ left: 'S', right: [] }],
    };
    const valEmptyT = validateAndClassifyGrammar(onlyEps);
    expect(valEmptyT.isValid).toBe(true);
    expect(valEmptyT.chomskyType).toBe('REGULAR');
    expect(valEmptyT.warnings.some((w) => w.includes('Σ está vacío'))).toBe(true);

    const dfaEmpty = grammarToDFA(onlyEps);
    expect(simulateDFA(dfaEmpty, '').accepted).toBe(true);
    expect(simulateDFA(dfaEmpty, 'a').halt).toBe('INVALID_SYMBOL');
    expect(cykParse(onlyEps, '').accepted).toBe(true);

    const viaUnitEps = g('S -> A\nA -> ε');
    const dfaUnit = grammarToDFA(viaUnitEps);
    expect(simulateDFA(dfaUnit, '').accepted).toBe(true);
    expect(cykParse(viaUnitEps, '').accepted).toBe(true);
  });

  it('maneja ciclos ε de longitud 3 en gramáticas regulares sin colgarse', () => {
    const cycleG = g('S -> A | ε\nA -> B | a\nB -> S | b');
    const dfa = grammarToDFA(cycleG);
    expect(simulateDFA(dfa, '').accepted).toBe(true);
    expect(simulateDFA(dfa, 'a').accepted).toBe(true);
    expect(simulateDFA(dfa, 'b').accepted).toBe(true);
    expect(simulateDFA(dfa, 'ab').accepted).toBe(false);
  });

  it('detecta símbolos inalcanzables e improductivos y mantiene FNC/CYK válidos', () => {
    const unreachableG = g('S -> a | bA\nA -> a\nU -> cU | c');
    const valUnreach = validateAndClassifyGrammar(unreachableG);
    expect(valUnreach.isValid).toBe(true);
    expect(valUnreach.unreachableSymbols).toEqual(['U']);
    expect(valUnreach.unproductiveSymbols).toEqual([]);
    expect(simulateDFA(grammarToDFA(unreachableG), 'ba').accepted).toBe(true);
    expect(simulateDFA(grammarToDFA(unreachableG), 'c').accepted).toBe(false);

    const unproductiveG = g('S -> a | P\nP -> aP');
    const valUnprod = validateAndClassifyGrammar(unproductiveG);
    expect(valUnprod.isValid).toBe(true);
    expect(valUnprod.unproductiveSymbols).toEqual(['P']);
    expect(simulateDFA(grammarToDFA(unproductiveG), 'a').accepted).toBe(true);
    expect(simulateDFA(grammarToDFA(unproductiveG), 'aa').accepted).toBe(false);

    // No terminal improductivo sin reglas LHS (solo en RHS)
    const rhsOnlyUnprod: Grammar = {
      nonTerminals: ['S', 'U'],
      terminals: ['a'],
      startSymbol: 'S',
      productions: [
        { left: 'S', right: ['a', 'U'] },
        { left: 'S', right: ['a'] },
      ],
    };
    const valRhs = validateAndClassifyGrammar(rhsOnlyUnprod);
    expect(valRhs.isValid).toBe(true);
    expect(valRhs.unproductiveSymbols).toEqual(['U']);
    const cnf = toCNF(rhsOnlyUnprod);
    expect(validateAndClassifyGrammar(cnf.grammar).isValid).toBe(true);
    expect(isCNF(cnf.grammar)).toBe(true);
    expect(cykParse(rhsOnlyUnprod, 'a').accepted).toBe(true);
    expect(cykParse(rhsOnlyUnprod, 'aa').accepted).toBe(false);
  });

  it('lenguaje vacío (S -> aS): S improductivo, rechaza todo y no inventa correcciones', () => {
    const emptyLang = g('S -> aS');
    const val = validateAndClassifyGrammar(emptyLang);
    expect(val.isValid).toBe(true);
    expect(val.unproductiveSymbols).toEqual(['S']);
    expect(val.warnings.some((w) => w.includes('lenguaje generado es vacío'))).toBe(true);

    const dfa = grammarToDFA(emptyLang);
    expect(dfa.accepting).toEqual([]);
    expect(simulateDFA(dfa, '').accepted).toBe(false);
    expect(simulateDFA(dfa, 'aaa').accepted).toBe(false);
    expect(cykParse(emptyLang, '').accepted).toBe(false);
    expect(cykParse(emptyLang, 'a').accepted).toBe(false);
    expect(generateValidStrings(emptyLang, { maxLength: 5, validCount: 5 })).toEqual([]);
    expect(findMinimalCorrection(emptyLang, 'a')).toBeNull();
  });

  it('normaliza espacios externos en cadenas cuando el espacio no pertenece a Σ', () => {
    const dfa = grammarToDFA(g(L1));
    expect(simulateDFA(dfa, '  aab  ').accepted).toBe(true);
    expect(simulatePDA(L2_PARENTHESES_PDA, '  (())  ').accepted).toBe(true);
    expect(cykParse(g(L2), '  (())  ').accepted).toBe(true);
  });
});

describe('QA 4.1 — GLC, recursión izquierda, ambigüedad, CYK y cadena vacía', () => {
  const EXPR_LEFT_REC = g('E -> E+T | T\nT -> T*F | F\nF -> (E) | n');
  const EXPR_AMBIGUOUS = g('E -> E+E | E*E | (E) | a');
  const PAREN_AMBIGUOUS = g('S -> SS | (S) | ε');
  const PALINDROME = g('S -> aSa | bSb | a | b | ε');
  const ANBN_NO_EPS = g('S -> aSb | ab');
  const ANBN_WITH_EPS = g('S -> aSb | ε');

  it('expresiones aritméticas con recursión izquierda: FNC estricta, CYK y árbol sin auxiliares', () => {
    const cnf = toCNF(EXPR_LEFT_REC);
    expect(isCNF(cnf.grammar)).toBe(true);
    expect(cnf.acceptsEmpty).toBe(false);

    for (const valid of ['n', 'n+n', 'n+n*n', '(n+n)*n', '((n))*n+n']) {
      const res = cykParse(EXPR_LEFT_REC, valid);
      expect(res.accepted, `CYK expr valid "${valid}"`).toBe(true);
      expect(res.tree?.symbol).toBe('E');
      expect(yieldOf(res.tree!)).toBe(valid);
      const syms = collectNodeSymbols(res.tree!);
      expect(syms.some((s) => /^(T_|X\d|E0)/.test(s))).toBe(false);
    }

    for (const invalid of ['', '+n', 'n+', 'n+*n', '(n+n', '()']) {
      expect(cykParse(EXPR_LEFT_REC, invalid).accepted, `CYK expr invalid "${invalid}"`).toBe(false);
    }
  });

  it('gramáticas ambiguas (expresiones E -> E+E|E*E y paréntesis S -> SS|(S)|ε) son deterministas en CYK', () => {
    expect(isCNF(toCNF(EXPR_AMBIGUOUS).grammar)).toBe(true);
    const r1 = cykParse(EXPR_AMBIGUOUS, 'a+a*a+a');
    const r2 = cykParse(EXPR_AMBIGUOUS, 'a+a*a+a');
    expect(r1.accepted).toBe(true);
    expect(yieldOf(r1.tree!)).toBe('a+a*a+a');
    expect(r1).toEqual(r2);
    expect(cykParse(EXPR_AMBIGUOUS, 'a++a').accepted).toBe(false);

    expect(isCNF(toCNF(PAREN_AMBIGUOUS).grammar)).toBe(true);
    for (const valid of ['', '()', '()()', '(())()', '(()(()))']) {
      const r = cykParse(PAREN_AMBIGUOUS, valid);
      expect(r.accepted, `PAREN_AMBIGUOUS valid "${valid}"`).toBe(true);
      expect(yieldOf(r.tree!)).toBe(valid);
    }
    for (const invalid of ['(', ')', '(()', '())', ')(']) {
      expect(cykParse(PAREN_AMBIGUOUS, invalid).accepted, `PAREN_AMBIGUOUS invalid "${invalid}"`).toBe(
        false,
      );
    }
  });

  it('palíndromos sobre {a, b}: verificación exhaustiva hasta longitud 7 y corrección mínima', () => {
    for (const w of allBinaryWords('a', 'b', 7)) {
      const expected = w === [...w].reverse().join('');
      const res = cykParse(PALINDROME, w);
      expect(res.accepted, `pal "${w}"`).toBe(expected);
      if (expected) {
        expect(yieldOf(res.tree!)).toBe(w);
      }
    }

    for (const nonPal of ['ab', 'aabb', 'abbb']) {
      const diag = diagnoseString(PALINDROME, nonPal, { engine: 'CYK' });
      expect(diag.accepted).toBe(false);
      expect(diag.minimalCorrection).not.toBeNull();
      expect(cykParse(PALINDROME, diag.minimalCorrection!.text).accepted).toBe(true);
    }
  });

  it('a^n b^n (con y sin ε): exhaustiva hasta longitud 8 y diagnóstico de desbalance', () => {
    for (const w of allBinaryWords('a', 'b', 8)) {
      const h = w.length / 2;
      const isAnBn = w.length % 2 === 0 && w === 'a'.repeat(h) + 'b'.repeat(h);
      expect(cykParse(ANBN_WITH_EPS, w).accepted, `anbn_eps "${w}"`).toBe(isAnBn);
      expect(cykParse(ANBN_NO_EPS, w).accepted, `anbn_no_eps "${w}"`).toBe(w.length > 0 && isAnBn);
    }

    for (const bad of ['aabbb', 'aaabb', 'ba']) {
      const diag = diagnoseString(ANBN_WITH_EPS, bad, { engine: 'CYK' });
      expect(diag.accepted).toBe(false);
      expect(diag.minimalCorrection).not.toBeNull();
      expect(cykParse(ANBN_WITH_EPS, diag.minimalCorrection!.text).accepted).toBe(true);
    }
  });

  it('acepta todas las representaciones de cadena vacía ε en DFA, PDA, CYK y diagnoseString', () => {
    const emptyRepresentations: Array<string | string[]> = ['', 'ε', 'λ', 'lambda', "''", []];
    const dfaEven = grammarToDFA(g('S -> aA | bS | ε\nA -> aS | bA'));
    const l2 = g(L2);

    for (const rep of emptyRepresentations) {
      expect(simulateDFA(dfaEven, rep).accepted).toBe(true);
      expect(simulatePDA(L2_PARENTHESES_PDA, rep).accepted).toBe(true);
      expect(simulateGrammarPDA(l2, rep).accepted).toBe(true);
      expect(cykParse(l2, rep).accepted).toBe(true);
      expect(diagnoseString(l2, rep, { pda: L2_PARENTHESES_PDA }).accepted).toBe(true);
    }
  });
});

describe('QA 4.1 — PDA borde (cierres de más, aperturas sin cerrar, concatenación), contraejemplos y MAX_STEPS', () => {
  const l2 = g(L2);

  it('PDA L2 diagnostica cierres de más (STACK_UNDERFLOW), aperturas sin cerrar (STACK_NOT_EMPTY) y concatenación (NO_TRANSITION)', () => {
    // Cierres de más
    const extraCloseCases = [
      { input: '())', index: 2, expectedFix: '()' },
      { input: ')', index: 0, expectedFix: '' },
      { input: '(()))', index: 4, expectedFix: '(())' },
    ];
    for (const c of extraCloseCases) {
      const diag = diagnoseString(l2, c.input, { pda: L2_PARENTHESES_PDA });
      expect(diag.accepted).toBe(false);
      expect(diag.halt).toBe('STACK_UNDERFLOW');
      expect(diag.failureIndex).toBe(c.index);
      expect(diag.failureSymbol).toBe(')');
      expect(diag.minimalCorrection?.text).toBe(c.expectedFix);
      expect(simulatePDA(L2_PARENTHESES_PDA, diag.minimalCorrection!.text).accepted).toBe(true);
    }

    // Aperturas sin cerrar
    const unclosedCases = [
      { input: '(()', residual: ['('] },
      { input: '(', residual: ['('] },
      { input: '(((', residual: ['(', '(', '('] },
    ];
    for (const c of unclosedCases) {
      const diag = diagnoseString(l2, c.input, { pda: L2_PARENTHESES_PDA });
      expect(diag.accepted).toBe(false);
      expect(diag.halt).toBe('STACK_NOT_EMPTY');
      expect(diag.failureIndex).toBe(c.input.length);
      expect(diag.residualStack).toEqual(c.residual);
      expect(diag.minimalCorrection).not.toBeNull();
      expect(simulatePDA(L2_PARENTHESES_PDA, diag.minimalCorrection!.text).accepted).toBe(true);
    }

    // Concatenación fuera de L2 = { (^n )^n }
    const concatCases = [
      { input: '()()', index: 2 },
      { input: '(()())', index: 3 },
      { input: '()((()))', index: 2 },
    ];
    for (const c of concatCases) {
      const diag = diagnoseString(l2, c.input, { pda: L2_PARENTHESES_PDA });
      expect(diag.accepted).toBe(false);
      expect(diag.halt).toBe('NO_TRANSITION');
      expect(diag.failureIndex).toBe(c.index);
      expect(diag.failureSymbol).toBe('(');
      expect(diag.minimalCorrection).not.toBeNull();
      expect(simulatePDA(L2_PARENTHESES_PDA, diag.minimalCorrection!.text).accepted).toBe(true);
    }
  });

  it('contraejemplos y correcciones mínimas consistentes en múltiples gramáticas', () => {
    const grammars: Array<{ grammar: Grammar; valid: string; invalid: string; pda?: PDA }> = [
      { grammar: g(L1), valid: 'aab', invalid: 'aba' },
      { grammar: g('S -> Aab | ab\nA -> Aa | Ab | a | b'), valid: 'bab', invalid: 'aba' },
      { grammar: g(L2), valid: '(())', invalid: '(()', pda: L2_PARENTHESES_PDA },
      { grammar: g('S -> aSb | ε'), valid: 'aabb', invalid: 'aabbb' },
      { grammar: g('S -> aSa | bSb | a | b | ε'), valid: 'abba', invalid: 'ab' },
      { grammar: g('E -> E+T | T\nT -> T*F | F\nF -> (E) | n'), valid: 'n+n', invalid: 'n+*n' },
    ];

    for (const item of grammars) {
      expect(findMinimalCorrection(item.grammar, item.valid, { pda: item.pda })).toBeNull();

      const validWitness = generateCounterexample(item.grammar, {
        targetAccepted: true,
        pda: item.pda,
      });
      const invalidWitness = generateCounterexample(item.grammar, {
        targetAccepted: false,
        exclude: item.invalid,
        pda: item.pda,
      });

      expect(validWitness?.accepted).toBe(true);
      expect(invalidWitness?.accepted).toBe(false);
      expect(invalidWitness?.text).not.toBe(item.invalid);
      expect(
        diagnoseString(item.grammar, validWitness!.text, { pda: item.pda }).accepted,
      ).toBe(true);
      expect(
        diagnoseString(item.grammar, invalidWitness!.text, { pda: item.pda }).accepted,
      ).toBe(false);
    }
  });

  it('protección determinista MAX_STEPS ante bucles ε en PDA, GLC y topes de AFD/CYK', () => {
    const epsilonPushLoop: PDA = {
      states: ['q0', 'q1'],
      inputAlphabet: ['a'],
      stackAlphabet: ['Z', 'X'],
      start: 'q0',
      initialStack: 'Z',
      accepting: ['q1'],
      acceptBy: 'FINAL_STATE',
      transitions: [
        { from: 'q0', input: null, pop: null, push: ['X'], to: 'q0' },
        { from: 'q0', input: 'a', pop: 'X', push: [], to: 'q1' },
      ],
    };

    const customLoop = simulatePDA(epsilonPushLoop, '', { maxSteps: 25, maxConfigurations: 100 });
    expect(customLoop.accepted).toBe(false);
    expect(customLoop.halt).toBe('MAX_STEPS');
    expect(customLoop.steps.length).toBeLessThanOrEqual(26);

    const defaultLoop = simulatePDA(epsilonPushLoop, '');
    expect(defaultLoop.accepted).toBe(false);
    expect(defaultLoop.halt).toBe('MAX_STEPS');
    expect(defaultLoop.steps.length).toBeLessThanOrEqual(MAX_STEPS + 1);

    // GLC con ciclo ε vía recursión izquierda anulable (S -> SA | a; A -> ε)
    const nullableLeftRec = g('S -> SA | a\nA -> ε');
    expect(simulateGrammarPDA(nullableLeftRec, 'a').accepted).toBe(true);
    const rejectedNullable = simulateGrammarPDA(nullableLeftRec, 'aa');
    expect(rejectedNullable.accepted).toBe(false);
    expect(rejectedNullable.halt).toBe('MAX_STEPS');

    // AFD y CYK respetan sus topes máximos de entrada
    const dfaL1 = grammarToDFA(g(L1));
    expect(simulateDFA(dfaL1, 'a'.repeat(MAX_STEPS) + 'b').halt).toBe('MAX_STEPS');
    expect(cykParse(g(L2), '('.repeat(MAX_CYK_INPUT + 1)).halt).toBe('MAX_STEPS');
  });
});
