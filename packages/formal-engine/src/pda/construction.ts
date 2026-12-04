import type { Grammar, PDA, PDATransition, SimulationResult } from '../types';
import { validateAndClassifyGrammar } from '../parser/validator';
import { freshName } from '../common/input';
import { simulatePDA } from './simulate';

/**
 * GLC → PDA (construcción estándar de análisis descendente):
 *   q0 --ε, Z / Z S--> q          (apila el símbolo inicial)
 *   q  --ε, A / α--> q            por cada A → α (expande; el 1er símbolo de α queda en el tope)
 *   q  --a, a / ε--> q            por cada terminal a (empareja)
 *   q  --ε, Z / Z--> f            (acepta al vaciar todo salvo el fondo)
 * Lanza un Error si la gramática no es válida.
 */
export function grammarToPDA(grammar: Grammar): PDA {
  const check = validateAndClassifyGrammar(grammar);
  if (!check.isValid) throw new Error(`Gramática inválida: ${check.errors.join(' ')}`);

  const taken = new Set([...grammar.nonTerminals, ...grammar.terminals]);
  const Z = freshName('Z', taken);
  const [q0, q, f] = ['q0', 'q', 'f'];

  const transitions: PDATransition[] = [
    { from: q0, input: null, pop: Z, push: [Z, grammar.startSymbol], to: q },
    ...grammar.productions.map((p) => ({ from: q, input: null, pop: p.left, push: [...p.right].reverse(), to: q })),
    ...grammar.terminals.map((a) => ({ from: q, input: a, pop: a, push: [], to: q })),
    { from: q, input: null, pop: Z, push: [Z], to: f },
  ];

  return {
    states: [q0, q, f],
    inputAlphabet: [...grammar.terminals],
    stackAlphabet: [Z, ...grammar.nonTerminals, ...grammar.terminals],
    start: q0,
    initialStack: Z,
    accepting: [f],
    acceptBy: 'FINAL_STATE',
    transitions,
  };
}

/** Calcula la longitud mínima de derivación terminal por símbolo (0 si es anulable). */
function computeMinDerivationLengths(grammar: Grammar): Map<string, number> {
  const minLen = new Map<string, number>();
  for (const t of grammar.terminals) minLen.set(t, 1);
  for (const nt of grammar.nonTerminals) minLen.set(nt, Infinity);

  let changed = true;
  while (changed) {
    changed = false;
    for (const prod of grammar.productions) {
      let sum = 0;
      for (const sym of prod.right) {
        const val = minLen.get(sym) ?? Infinity;
        if (!Number.isFinite(val)) {
          sum = Infinity;
          break;
        }
        sum += val;
      }
      if (sum < (minLen.get(prod.left) ?? Infinity)) {
        minLen.set(prod.left, sum);
        changed = true;
      }
    }
  }
  return minLen;
}

/** Calcula los conjuntos FIRST(A) exactos para cada no terminal de la gramática. */
function computeFirstSets(
  grammar: Grammar,
  minLen: Map<string, number>,
): Map<string, Set<string>> {
  const V = new Set(grammar.nonTerminals);
  const first = new Map<string, Set<string>>();
  for (const nt of grammar.nonTerminals) first.set(nt, new Set());

  let changed = true;
  while (changed) {
    changed = false;
    for (const prod of grammar.productions) {
      const target = first.get(prod.left);
      if (!target) continue;
      for (const sym of prod.right) {
        if (!V.has(sym)) {
          if (!target.has(sym)) {
            target.add(sym);
            changed = true;
          }
          break;
        }
        const symFirst = first.get(sym);
        if (symFirst) {
          for (const t of symFirst) {
            if (!target.has(t)) {
              target.add(t);
              changed = true;
            }
          }
        }
        if ((minLen.get(sym) ?? 1) > 0) break;
      }
    }
  }
  return first;
}

/**
 * Simula una GLC con su PDA de análisis descendente.
 * Poda exacta:
 *  - Suma de longitudes mínimas derivables en pila <= entrada restante.
 *  - Coincidencia de terminal en tope o pertenencia a FIRST(tope) si el tope no es anulable.
 *  - Prioridad por avance de lectura (`preferProgress`) para atravesar cadenas unitarias
 *    profundas sin explotar en reglas recursivas a la izquierda (ej. S → S ; S, E → E + T).
 */
export function simulateGrammarPDA(grammar: Grammar, input: string | string[]): SimulationResult {
  const pda = grammarToPDA(grammar);
  const T = new Set(grammar.terminals);
  const V = new Set(grammar.nonTerminals);
  const minLen = computeMinDerivationLengths(grammar);
  const firstSets = computeFirstSets(grammar, minLen);
  const Z = pda.initialStack;

  return simulatePDA(pda, input, {
    preferProgress: true,
    prune: (stack, remaining, nextSymbol) => {
      let minNeeded = 0;
      for (let i = 0; i < stack.length; i++) {
        const sym = stack[i];
        if (sym === Z) continue;
        const len = minLen.get(sym) ?? 1;
        if (!Number.isFinite(len)) return true;
        minNeeded += len;
        if (minNeeded > remaining) return true;
      }

      const top = stack[stack.length - 1];
      if (top === undefined || top === Z) return false;
      if (T.has(top)) {
        return nextSymbol === null || top !== nextSymbol;
      }
      if (V.has(top)) {
        const topMin = minLen.get(top) ?? 1;
        if (topMin > 0) {
          if (nextSymbol === null) return true;
          if (!firstSets.get(top)?.has(nextSymbol)) return true;
        }
      }
      return false;
    },
  });
}
