import {
  automatonToGraph,
  cykParse,
  diagnoseSimulation,
  generateNearMissStrings,
  generateValidStrings,
  grammarToDFA,
  grammarToPDA,
  simulateDFA,
  simulateGrammarPDA,
  simulatePDA,
  toCNF,
  validateAndClassifyGrammar,
  type AutomatonGraph,
  type CNFResult,
  type CYKResult,
  type DFA,
  type DiagnosticResult,
  type Grammar,
  type GrammarValidationResult,
  type PDA,
  type SimulationEngine,
  type SimulationResult,
} from '@grammalab/formal-engine';
import type { GrammarRecord, StoredGrammarDefinition } from '../grammars/grammarService';

export interface SimulatorBundle {
  engine: SimulationEngine;
  validation: GrammarValidationResult;
  simulation: SimulationResult;
  diagnostic: DiagnosticResult;
  dfa?: DFA;
  graph?: AutomatonGraph;
  pda?: PDA;
  cyk?: CYKResult;
  cnf?: CNFResult;
}

export interface SimulatorLocationState {
  grammarId?: string;
  grammar?: StoredGrammarDefinition;
  title?: string;
  description?: string;
  input?: string;
  engine?: SimulationEngine;
}

const SUBSCRIPT_DIGITS: Record<string, string> = {
  '0': '₀',
  '1': '₁',
  '2': '₂',
  '3': '₃',
  '4': '₄',
  '5': '₅',
  '6': '₆',
  '7': '₇',
  '8': '₈',
  '9': '₉',
};

export function formatStateLabel(state: string): string {
  return state.replace(/([a-zA-Z])(\d+)/g, (_, prefix: string, digits: string) => {
    const sub = digits
      .split('')
      .map((d) => SUBSCRIPT_DIGITS[d] ?? d)
      .join('');
    return `${prefix}${sub}`;
  });
}

export function formatFormalNotation(text: string): string {
  return text
    .replace(/\b([qQpPsS])(\d+)\b/g, (_, prefix: string, digits: string) => {
      const sub = digits
        .split('')
        .map((d) => SUBSCRIPT_DIGITS[d] ?? d)
        .join('');
      return `${prefix}${sub}`;
    })
    .replace(/\[Z\]/g, '⊥')
    .replace(/\bZ\b/g, '⊥');
}

export function translateStackAction(op?: string): string {
  if (op === 'push') return 'apilar';
  if (op === 'pop') return 'desapilar';
  if (op === 'replace') return 'sustituir';
  if (op === 'noop') return 'mantener';
  return 'inicio';
}

export function stripBottomSentinel(stack?: string[]): string[] {
  return (stack ?? []).filter((sym) => sym !== 'Z');
}

export function resolveSupportedEngines(validation: GrammarValidationResult): SimulationEngine[] {
  if (!validation.isValid) return [];
  if (validation.chomskyType === 'REGULAR') {
    return ['DFA', 'PDA', 'CYK'];
  }
  return ['PDA', 'CYK'];
}

export function runLocalSimulation(
  definition: StoredGrammarDefinition,
  input: string,
  requestedEngine: SimulationEngine,
): SimulatorBundle {
  const grammar: Grammar = {
    nonTerminals: [...definition.nonTerminals],
    terminals: [...definition.terminals],
    startSymbol: definition.startSymbol,
    productions: definition.productions.map((p) => ({ left: p.left, right: [...p.right] })),
  };

  const validation = validateAndClassifyGrammar(grammar);
  if (!validation.isValid) {
    throw new Error(
      validation.errors[0] || 'La gramática actual contiene errores y no puede simularse.',
    );
  }

  const supported = resolveSupportedEngines(validation);
  const engine: SimulationEngine = supported.includes(requestedEngine)
    ? requestedEngine
    : supported[0] ?? 'CYK';

  if (engine === 'DFA') {
    const dfa = grammarToDFA(grammar);
    const graph = automatonToGraph(dfa);
    const simulation = simulateDFA(dfa, input);
    const diagnostic = diagnoseSimulation(simulation, { grammar, dfa });
    return { engine, validation, simulation, diagnostic, dfa, graph };
  }

  if (engine === 'PDA') {
    if (definition.pdaConfig) {
      const pda = definition.pdaConfig;
      const simulation = simulatePDA(pda, input);
      const diagnostic = diagnoseSimulation(simulation, { grammar, pda });
      return { engine, validation, simulation, diagnostic, pda };
    }
    const pda = grammarToPDA(grammar);
    const simulation = simulateGrammarPDA(grammar, input);
    // Sin pdaConfig propio, el diagnóstico usa pertenencia exacta (CYK) para correcciones y contraejemplos.
    const diagnostic = diagnoseSimulation(simulation, { grammar });
    return { engine, validation, simulation, diagnostic, pda };
  }

  const cnf = toCNF(grammar);
  const cyk = cykParse(grammar, input);
  const diagnostic = diagnoseSimulation(cyk, { grammar });
  return { engine: 'CYK', validation, simulation: cyk, diagnostic, cyk, cnf };
}

export function getSampleStringsForGrammar(record: GrammarRecord | null, grammar: Grammar): string[] {
  if (record) {
    switch (record.id) {
      case 'a0000000-0000-4000-8000-000000000001':
        return ['aab', 'aba', 'bbab', ''];
      case 'a0000000-0000-4000-8000-000000000002':
        return ['(())', '(()', '())', '((()))'];
      case 'a0000000-0000-4000-8000-000000000003':
        return ['aabb', 'aabbb', 'ab', ''];
      case 'a0000000-0000-4000-8000-000000000004':
        return ['lld', 'dl', 'l', 'ldd'];
      case 'a0000000-0000-4000-8000-000000000005':
        return ['abba', 'abab', 'aba', ''];
      case 'a0000000-0000-4000-8000-000000000006':
        return ['(n+n)*n', 'n+*n', 'n+n', '(n)'];
      default:
        break;
    }
  }
  try {
    const valid = generateValidStrings(grammar, {
      maxLength: 5,
      validCount: 24,
      includeEmpty: true,
    });
    const nonEmpty = valid.filter((s) => s.length > 0);
    // Preferir ejemplos diversos con símbolos alfanuméricos o paréntesis antes que repeticiones de separadores.
    const rich = nonEmpty.filter((s) => /[a-zA-Z0-9()[\]]/.test(s));
    const pool = rich.length > 0 ? rich : nonEmpty;

    const picked: string[] = [];
    const pushUnique = (value: string | undefined) => {
      if (value !== undefined && !picked.includes(value)) picked.push(value);
    };

    // Elegir una cadena corta, una mediana y una más larga/rica del lenguaje real.
    const byLength = [...pool].sort((a, b) => a.length - b.length);
    const shortValid = byLength[0];
    const mediumValid = byLength.find((s) => s.length >= 3) ?? byLength[1];
    const longerValid =
      [...byLength].reverse().find((s) => s.length >= 4 && s !== mediumValid) ??
      byLength[byLength.length - 1];

    pushUnique(mediumValid);
    pushUnique(longerValid);
    pushUnique(shortValid);

    const nearMiss = generateNearMissStrings(grammar, pool.slice(0, 6), {
      maxLength: 5,
      nearMissCount: 2,
      includeEmpty: false,
    });
    pushUnique(nearMiss[0]);

    if (valid.includes('') && picked.length < 4) {
      pushUnique('');
    }
    if (picked.length > 0) return picked.slice(0, 4);
  } catch {
    // Respaldo solo si la gramática no es válida todavía
  }

  const t = grammar.terminals;
  if (t.length >= 1) return [t[0], ''];
  return [''];
}
