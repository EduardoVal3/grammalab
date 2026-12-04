import type { DFA, Grammar, GrammarValidationResult, PDA } from '../types';
import { validateAndClassifyGrammar } from '../parser/validator';
import { grammarToDFA } from '../dfa/construction';
import { simulateDFA } from '../dfa/simulate';
import { simulatePDA } from '../pda/simulate';
import { toCNF, type CNFResult } from '../cyk/cnf';
import { tokenizeInput } from './input';

export interface MembershipChecker {
  grammar: Grammar;
  validation: GrammarValidationResult & { chomskyType: 'REGULAR' | 'CONTEXT_FREE' };
  dfa: DFA | null;
  pda: PDA | null;
  accepts: (input: string | string[]) => boolean;
}

/** Formatea símbolos como cadena de entrada ("" para ε; espacios solo si hay símbolos multi-carácter). */
export function formatSymbolsText(symbols: string[]): string {
  if (symbols.length === 0) return '';
  return symbols.some((s) => s.length > 1) ? symbols.join(' ') : symbols.join('');
}

/** Distancia de edición de Levenshtein entre dos secuencias de símbolos. */
export function editDistance(a: string[], b: string[]): number {
  const m = a.length;
  const n = b.length;
  let prev = Array.from({ length: n + 1 }, (_, j) => j);
  let curr = new Array<number>(n + 1);

  for (let i = 1; i <= m; i++) {
    curr[0] = i;
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
    }
    [prev, curr] = [curr, prev];
  }
  return prev[n];
}

/** CYK rápido solo de pertenencia (sin reconstruir árbol ni pasos) reutilizando la FNC precalculada. */
function cykAcceptsCNF(cnf: CNFResult, symbols: string[]): boolean {
  const n = symbols.length;
  if (n === 0) return cnf.acceptsEmpty;

  const g = cnf.grammar;
  const unary = g.productions.filter((p) => p.right.length === 1);
  const binary = g.productions.filter((p) => p.right.length === 2);
  const table: Set<string>[][] = [];

  for (let len = 1; len <= n; len++) {
    const row: Set<string>[] = [];
    for (let i = 0; i + len <= n; i++) {
      const cell = new Set<string>();
      if (len === 1) {
        for (const p of unary) {
          if (p.right[0] === symbols[i]) cell.add(p.left);
        }
      } else {
        for (let s = 1; s < len; s++) {
          const L = table[s - 1][i];
          const R = table[len - s - 1][i + s];
          if (L.size === 0 || R.size === 0) continue;
          for (const p of binary) {
            if (!cell.has(p.left) && L.has(p.right[0]) && R.has(p.right[1])) {
              cell.add(p.left);
            }
          }
        }
      }
      row.push(cell);
    }
    table.push(row);
  }
  return table[n - 1][0].has(g.startSymbol);
}

/**
 * Crea un verificador de pertenencia con autómata/FNC precompilado.
 * Reutilizable para búsquedas de correcciones mínimas y generación de cadenas near-miss.
 */
export function createMembershipChecker(
  grammar: Grammar,
  options: { dfa?: DFA; pda?: PDA } = {},
): MembershipChecker {
  const validation = validateAndClassifyGrammar(grammar);
  if (!validation.isValid || !validation.chomskyType) {
    throw new Error(`Gramática inválida: ${validation.errors.join(' ')}`);
  }

  const typedValidation = validation as GrammarValidationResult & {
    chomskyType: 'REGULAR' | 'CONTEXT_FREE';
  };

  if (typedValidation.chomskyType === 'REGULAR') {
    const dfa = options.dfa ?? grammarToDFA(grammar);
    return {
      grammar,
      validation: typedValidation,
      dfa,
      pda: options.pda ?? null,
      accepts: (input) => simulateDFA(dfa, input).accepted,
    };
  }

  if (options.pda) {
    const pda = options.pda;
    return {
      grammar,
      validation: typedValidation,
      dfa: null,
      pda,
      accepts: (input) => simulatePDA(pda, input).accepted,
    };
  }

  const cnf = toCNF(grammar);
  return {
    grammar,
    validation: typedValidation,
    dfa: null,
    pda: null,
    accepts: (input) => {
      const { symbols, invalidAt } = tokenizeInput(input, grammar.terminals);
      if (invalidAt !== null) return false;
      return cykAcceptsCNF(cnf, symbols);
    },
  };
}
