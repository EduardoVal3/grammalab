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

/**
 * Simula una GLC con su PDA de análisis descendente.
 * Poda: los terminales en la pila deben caber en la entrada restante, lo que corta la
 * recursión izquierda infinita (E → E + T) sin perder caminos válidos.
 */
export function simulateGrammarPDA(grammar: Grammar, input: string | string[]): SimulationResult {
  const pda = grammarToPDA(grammar);
  const T = new Set(grammar.terminals);
  return simulatePDA(pda, input, {
    prune: (stack, remaining) => stack.filter((s) => T.has(s)).length > remaining,
  });
}
