import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it, expect } from 'vitest';
import {
  cykParse,
  diagnoseSimulation,
  diagnoseString,
  grammarToDFA,
  grammarToPDA,
  L2_PARENTHESES_PDA,
  simulateDFA,
  simulateGrammarPDA,
  simulatePDA,
  validateAndClassifyGrammar,
} from '../src';
import type { Grammar, GrammarType, PDA } from '../src';
import { g } from './helpers';

interface CanonicalFixture {
  id: string;
  title: string;
  expectedType: GrammarType;
  grammar: Grammar;
  pda?: PDA;
  validInputs: string[];
  invalidInputs: string[];
}

// Catálogo compartido alineado exactamente con las 6 plantillas oficiales de apps/api/prisma/seed.ts
// más el equivalente lineal izquierdo de L1.
const CANONICAL_CATALOG: CanonicalFixture[] = [
  {
    id: 'a0000000-0000-4000-8000-000000000001',
    title: 'L1 — Cadenas sobre {a, b} que terminan en ab',
    expectedType: 'REGULAR',
    grammar: g('S -> aS | bS | aA\nA -> bB\nB -> ε'),
    validInputs: ['ab', 'aab', 'bab', 'abab', 'bbab'],
    invalidInputs: ['', 'a', 'b', 'ba', 'aba', 'axb'],
  },
  {
    id: 'l1-left-linear',
    title: 'L1 equivalente lineal izquierda',
    expectedType: 'REGULAR',
    grammar: g('S -> Aab | ab\nA -> Aa | Ab | a | b'),
    validInputs: ['ab', 'aab', 'bab', 'abab'],
    invalidInputs: ['', 'a', 'ba', 'aba'],
  },
  {
    id: 'a0000000-0000-4000-8000-000000000002',
    title: 'L2 — Paréntesis balanceados',
    expectedType: 'CONTEXT_FREE',
    grammar: g('S -> (S) | ε'),
    pda: L2_PARENTHESES_PDA,
    validInputs: ['', '()', '(())', '((()))'],
    invalidInputs: ['(', ')', '(()', '())', '()()', '(x)'],
  },
  {
    id: 'a0000000-0000-4000-8000-000000000003',
    title: 'a^n b^n',
    expectedType: 'CONTEXT_FREE',
    grammar: g('S -> aSb | ε'),
    validInputs: ['', 'ab', 'aabb', 'aaabbb'],
    invalidInputs: ['a', 'b', 'ba', 'aab', 'abb', 'aabbb'],
  },
  {
    id: 'a0000000-0000-4000-8000-000000000004',
    title: 'Identificadores (regular)',
    expectedType: 'REGULAR',
    grammar: g('I -> lR\nR -> lR | dR | ε'),
    validInputs: ['l', 'll', 'ld', 'lldd'],
    invalidInputs: ['', 'd', 'dl', '1'],
  },
  {
    id: 'a0000000-0000-4000-8000-000000000005',
    title: 'Palíndromos simples sobre {a, b}',
    expectedType: 'CONTEXT_FREE',
    grammar: g('S -> aSa | bSb | a | b | ε'),
    validInputs: ['', 'a', 'b', 'aa', 'aba', 'abba', 'babab'],
    invalidInputs: ['ab', 'ba', 'aabb', 'abab'],
  },
  {
    id: 'a0000000-0000-4000-8000-000000000006',
    title: 'Expresiones aritméticas básicas',
    expectedType: 'CONTEXT_FREE',
    grammar: g('E -> E+T | T\nT -> T*F | F\nF -> (E) | n'),
    validInputs: ['n', 'n+n', 'n*n', 'n+n*n', '(n+n)*n'],
    invalidInputs: ['', '+n', 'n+', 'n+*n', '(n'],
  },
];

describe('QA 4.1 — Consistencia cliente-servidor sobre catálogo canónico compartido', () => {
  it('mantiene aislamiento estricto del paquete sin dependencias de UI, backend ni red', () => {
    const pkgPath = join(__dirname, '..', 'package.json');
    const pkg = JSON.parse(readFileSync(pkgPath, 'utf8')) as {
      dependencies?: Record<string, string>;
    };
    expect(pkg.dependencies ?? {}).toEqual({});
  });

  it('clasifica exactamente las 6 plantillas oficiales y su equivalente lineal izquierda', () => {
    for (const fixture of CANONICAL_CATALOG) {
      const validation = validateAndClassifyGrammar(fixture.grammar);
      expect(validation.isValid, fixture.title).toBe(true);
      expect(validation.chomskyType, fixture.title).toBe(fixture.expectedType);
      expect(validation.errors).toEqual([]);
    }
  });

  it('produce resultados idénticos entre simulateDFA, simulatePDA, cykParse, diagnoseString y diagnoseSimulation', () => {
    for (const fixture of CANONICAL_CATALOG) {
      const allInputs = [
        ...fixture.validInputs.map((input) => ({ input, expectedAccepted: true })),
        ...fixture.invalidInputs.map((input) => ({ input, expectedAccepted: false })),
      ];

      const dfa = fixture.expectedType === 'REGULAR' ? grammarToDFA(fixture.grammar) : null;

      for (const { input, expectedAccepted } of allInputs) {
        const cyk = cykParse(fixture.grammar, input);
        const grammarPda = simulateGrammarPDA(fixture.grammar, input);

        expect(cyk.accepted, `${fixture.title} CYK "${input}"`).toBe(expectedAccepted);
        expect(grammarPda.accepted, `${fixture.title} grammarPDA "${input}"`).toBe(
          expectedAccepted,
        );

        if (dfa) {
          const dfaSim = simulateDFA(dfa, input);
          const dfaDiag = diagnoseString(fixture.grammar, input, { engine: 'DFA', dfa });
          const dfaFromSim = diagnoseSimulation(dfaSim, { grammar: fixture.grammar, dfa });
          const cykDiag = diagnoseString(fixture.grammar, input, { engine: 'CYK' });

          expect(dfaSim.accepted, `${fixture.title} DFA "${input}"`).toBe(expectedAccepted);
          expect(dfaDiag.accepted).toBe(expectedAccepted);
          expect(cykDiag.accepted).toBe(expectedAccepted);
          expect(dfaDiag).toEqual(dfaFromSim);

          if (!expectedAccepted && dfaDiag.minimalCorrection) {
            expect(simulateDFA(dfa, dfaDiag.minimalCorrection.text).accepted).toBe(true);
            expect(cykParse(fixture.grammar, dfaDiag.minimalCorrection.text).accepted).toBe(true);
          }
        }

        if (fixture.pda) {
          const pdaSim = simulatePDA(fixture.pda, input);
          const pdaDiag = diagnoseString(fixture.grammar, input, {
            engine: 'PDA',
            pda: fixture.pda,
          });
          const pdaFromSim = diagnoseSimulation(pdaSim, {
            grammar: fixture.grammar,
            pda: fixture.pda,
          });

          expect(pdaSim.accepted, `${fixture.title} canonical PDA "${input}"`).toBe(
            expectedAccepted,
          );
          expect(pdaDiag.accepted).toBe(expectedAccepted);
          expect(pdaDiag).toEqual(pdaFromSim);

          if (!expectedAccepted && pdaDiag.minimalCorrection) {
            expect(simulatePDA(fixture.pda, pdaDiag.minimalCorrection.text).accepted).toBe(true);
            expect(cykParse(fixture.grammar, pdaDiag.minimalCorrection.text).accepted).toBe(true);
          }
        } else {
          const defaultDiag = diagnoseString(fixture.grammar, input);
          const pdaFromGrammar = grammarToPDA(fixture.grammar);
          expect(pdaFromGrammar.states).toEqual(['q0', 'q', 'f']);
          expect(defaultDiag.accepted).toBe(expectedAccepted);

          if (!expectedAccepted && defaultDiag.minimalCorrection) {
            expect(
              cykParse(fixture.grammar, defaultDiag.minimalCorrection.text).accepted,
            ).toBe(true);
            expect(
              simulateGrammarPDA(fixture.grammar, defaultDiag.minimalCorrection.text).accepted,
            ).toBe(true);
          }
        }
      }
    }
  });

  it('garantiza determinismo puro entre ejecuciones repetidas (cliente vs. servidor)', () => {
    for (const fixture of CANONICAL_CATALOG) {
      const sampleInputs = [...fixture.validInputs.slice(0, 2), ...fixture.invalidInputs.slice(0, 2)];
      for (const input of sampleInputs) {
        const clientRun = diagnoseString(fixture.grammar, input, { pda: fixture.pda });
        const serverRun = diagnoseString(fixture.grammar, input, { pda: fixture.pda });
        expect(clientRun).toEqual(serverRun);

        const cyk1 = cykParse(fixture.grammar, input);
        const cyk2 = cykParse(fixture.grammar, input);
        expect(cyk1).toEqual(cyk2);
      }
    }
  });
});
