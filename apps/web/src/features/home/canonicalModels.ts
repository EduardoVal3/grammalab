import {
  L2_PARENTHESES_PDA,
  diagnoseString,
  grammarToDFA,
  simulateDFA,
  simulatePDA,
  type DiagnosticResult,
  type Grammar,
  type SimulationResult,
} from '@grammalab/formal-engine';

export const L1_TEMPLATE_ID = 'a0000000-0000-4000-8000-000000000001';
export const L2_TEMPLATE_ID = 'a0000000-0000-4000-8000-000000000002';

export const L1_GRAMMAR: Grammar = {
  nonTerminals: ['S', 'A', 'B'],
  terminals: ['a', 'b'],
  startSymbol: 'S',
  productions: [
    { left: 'S', right: ['a', 'S'] },
    { left: 'S', right: ['b', 'S'] },
    { left: 'S', right: ['a', 'A'] },
    { left: 'A', right: ['b', 'B'] },
    { left: 'B', right: [] },
  ],
};

export const L2_GRAMMAR: Grammar = {
  nonTerminals: ['S'],
  terminals: ['(', ')'],
  startSymbol: 'S',
  productions: [
    { left: 'S', right: ['(', 'S', ')'] },
    { left: 'S', right: [] },
  ],
};

export const L1_DFA = grammarToDFA(L1_GRAMMAR);

export interface OfficialTemplateItem {
  id: string;
  shortName: string;
  title: string;
  chomskyLabel: 'Tipo 3 · Regular' | 'Tipo 2 · Libre de contexto';
  type: 'REGULAR' | 'CONTEXT_FREE';
  formula: string;
  sampleInput: string;
  defaultEngine: 'DFA' | 'PDA' | 'CYK';
}

export const OFFICIAL_TEMPLATES: OfficialTemplateItem[] = [
  {
    id: L1_TEMPLATE_ID,
    shortName: 'L₁ · Terminación ab',
    title: 'Cadenas sobre {a, b} que terminan en ab',
    chomskyLabel: 'Tipo 3 · Regular',
    type: 'REGULAR',
    formula: 'S → aS | bS | aA,  A → bB,  B → ε',
    sampleInput: 'aab',
    defaultEngine: 'DFA',
  },
  {
    id: L2_TEMPLATE_ID,
    shortName: 'L₂ · Paréntesis balanceados',
    title: 'Paréntesis anidados { (ⁿ )ⁿ | n ≥ 0 }',
    chomskyLabel: 'Tipo 2 · Libre de contexto',
    type: 'CONTEXT_FREE',
    formula: 'S → (S) | ε',
    sampleInput: '(())',
    defaultEngine: 'PDA',
  },
  {
    id: 'a0000000-0000-4000-8000-000000000003',
    shortName: 'aⁿbⁿ',
    title: 'Igual número de a seguidas de b',
    chomskyLabel: 'Tipo 2 · Libre de contexto',
    type: 'CONTEXT_FREE',
    formula: 'S → aSb | ε',
    sampleInput: 'aabb',
    defaultEngine: 'CYK',
  },
  {
    id: 'a0000000-0000-4000-8000-000000000004',
    shortName: 'Identificadores',
    title: 'Letra inicial seguida de letras o dígitos',
    chomskyLabel: 'Tipo 3 · Regular',
    type: 'REGULAR',
    formula: 'I → lR,  R → lR | dR | ε',
    sampleInput: 'lld',
    defaultEngine: 'DFA',
  },
  {
    id: 'a0000000-0000-4000-8000-000000000005',
    shortName: 'Palíndromos simples',
    title: 'Cadenas simétricas sobre {a, b}',
    chomskyLabel: 'Tipo 2 · Libre de contexto',
    type: 'CONTEXT_FREE',
    formula: 'S → aSa | bSb | a | b | ε',
    sampleInput: 'abba',
    defaultEngine: 'CYK',
  },
  {
    id: 'a0000000-0000-4000-8000-000000000006',
    shortName: 'Expresiones aritméticas',
    title: 'Sumas, productos y paréntesis con n',
    chomskyLabel: 'Tipo 2 · Libre de contexto',
    type: 'CONTEXT_FREE',
    formula: 'E → E+T | T,  T → T*F | F,  F → (E) | n',
    sampleInput: '(n+n)*n',
    defaultEngine: 'CYK',
  },
];

export function simulateCanonicalL1(input: string): SimulationResult {
  return simulateDFA(L1_DFA, input);
}

export function simulateCanonicalL2(input: string): SimulationResult {
  return simulatePDA(L2_PARENTHESES_PDA, input);
}

export function diagnoseCanonicalL2Sample(input = '(()'): DiagnosticResult {
  return diagnoseString(L2_GRAMMAR, input, {
    engine: 'PDA',
    pda: L2_PARENTHESES_PDA,
  });
}

export function diagnoseCanonicalL1Sample(input = 'aba'): DiagnosticResult {
  return diagnoseString(L1_GRAMMAR, input, {
    engine: 'DFA',
  });
}
