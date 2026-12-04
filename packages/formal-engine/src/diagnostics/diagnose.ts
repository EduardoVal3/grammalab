import type {
  Counterexample,
  CYKResult,
  DFA,
  DiagnosticResult,
  Grammar,
  PDA,
  SimulationEngine,
  SimulationResult,
} from '../types';
import { showSymbols, tokenizeInput } from '../common/input';
import { createMembershipChecker, formatSymbolsText } from '../common/membership';
import { grammarToDFA } from '../dfa/construction';
import { simulateDFA } from '../dfa/simulate';
import { simulateGrammarPDA } from '../pda/construction';
import { simulatePDA } from '../pda/simulate';
import { cykParse } from '../cyk/cyk';
import { generateNearMissStrings, generateValidStrings } from '../generator/strings';
import { findMinimalCorrection, shortestAcceptingSuffixDFA } from './correction';

export interface DiagnoseOptions {
  engine?: SimulationEngine;
  dfa?: DFA;
  pda?: PDA;
}

export interface CounterexampleOptions {
  /** false (default): busca una cadena rechazada (∉ L(G)). true: busca una cadena válida (∈ L(G)). */
  targetAccepted?: boolean;
  /** Cadena a evitar repetir como contraejemplo. */
  exclude?: string;
  pda?: PDA;
}

/**
 * Genera un contraejemplo o testigo concreto de la gramática (válido o inválido según `targetAccepted`).
 */
export function generateCounterexample(
  grammar: Grammar,
  options: CounterexampleOptions = {},
): Counterexample | null {
  const targetAccepted = options.targetAccepted ?? false;
  const exclude = options.exclude;
  const validStrings = generateValidStrings(grammar, {
    maxLength: 8,
    validCount: 10,
    pda: options.pda,
  });

  if (targetAccepted) {
    const nonEmpty = validStrings.filter((s) => s !== '' && s !== exclude);
    const chosen = nonEmpty[0] ?? validStrings.find((s) => s !== exclude);
    if (chosen === undefined) return null;
    const symbols = tokenizeInput(chosen, grammar.terminals).symbols;
    return {
      symbols,
      text: chosen,
      accepted: true,
      reason: `Ejemplo válido en L(G): "${showSymbols(symbols)}" es aceptada por la gramática.`,
    };
  }

  const nearMisses = generateNearMissStrings(grammar, validStrings, {
    maxLength: 6,
    nearMissCount: 10,
    pda: options.pda,
  });
  const chosen = nearMisses.find((s) => s !== exclude);
  if (chosen === undefined) return null;

  const symbols = tokenizeInput(chosen, grammar.terminals).symbols;
  return {
    symbols,
    text: chosen,
    accepted: false,
    reason: `Contraejemplo fuera de L(G): "${showSymbols(symbols)}" no pertenece al lenguaje.`,
  };
}

/** Inspecciona una tabla CYK rechazada para hallar la subcadena derivable desde S más larga. */
function findLongestDerivableSubstring(
  cyk: CYKResult,
  startSymbol: string,
): { text: string; start: number; end: number } | null {
  const table = cyk.table;
  for (let len = table.length; len >= 1; len--) {
    const row = table[len - 1];
    for (let i = 0; i < row.length; i++) {
      if (row[i].includes(startSymbol)) {
        const slice = cyk.input.slice(i, i + len);
        return { text: showSymbols(slice), start: i, end: i + len - 1 };
      }
    }
  }
  return null;
}

/**
 * Construye un diagnóstico formal enriquecido a partir de un `SimulationResult` existente.
 * Identifica índice, símbolo, estado, pila residual, detalles pedagógicos, corrección mínima y contraejemplo.
 */
export function diagnoseSimulation(
  simulation: SimulationResult,
  options: { grammar?: Grammar; dfa?: DFA; pda?: PDA } = {},
): DiagnosticResult {
  const inputText = formatSymbolsText(simulation.input);
  const displayInput = showSymbols(simulation.input);

  if (simulation.accepted || !simulation.failure) {
    const lastStep = simulation.steps[simulation.steps.length - 1];
    const summary =
      simulation.engine === 'DFA'
        ? `La cadena "${displayInput}" es aceptada por el AFD en el estado final ${lastStep?.state ?? ''}.`
        : simulation.engine === 'PDA'
          ? `La cadena "${displayInput}" es aceptada por el PDA en ${simulation.steps.length - 1} paso(s).`
          : `La cadena "${displayInput}" pertenece al lenguaje: es derivable según el análisis CYK.`;

    const counterexample = options.grammar
      ? generateCounterexample(options.grammar, {
          targetAccepted: false,
          exclude: inputText,
          pda: options.pda,
        })
      : null;

    return {
      engine: simulation.engine,
      input: simulation.input,
      inputText,
      accepted: true,
      halt: 'ACCEPTED',
      failureIndex: null,
      failureSymbol: null,
      failureState: null,
      summary,
      details: [`Simulación completada en ${Math.max(0, simulation.steps.length - 1)} paso(s).`],
      minimalCorrection: null,
      counterexample,
      simulation,
    };
  }

  const failure = simulation.failure;
  const details: string[] = [];
  let residualStack: string[] | undefined;

  // --- Detalles específicos por motor y motivo de fallo ---
  if (simulation.engine === 'DFA') {
    if (failure.reason === 'NO_TRANSITION' && options.dfa && failure.state) {
      const allowed = options.dfa.transitions
        .filter((t) => t.from === failure.state)
        .map((t) => t.symbol);
      details.push(
        allowed.length > 0
          ? `Desde ${failure.state} solo existen transiciones con: {${allowed.join(', ')}}.`
          : `El estado ${failure.state} no tiene transiciones salientes.`,
      );
    } else if (failure.reason === 'NON_ACCEPTING_STATE' && options.dfa && failure.state) {
      details.push(
        `Estados de aceptación del AFD: {${options.dfa.accepting.join(', ') || 'ninguno'}}.`,
      );
      const suffix = shortestAcceptingSuffixDFA(options.dfa, failure.state);
      if (suffix && suffix.length > 0) {
        details.push(
          `Desde ${failure.state}, el sufijo más corto hacia aceptación es "${showSymbols(suffix)}".`,
        );
      }
    }
  } else if (simulation.engine === 'PDA') {
    const bottom = options.pda?.initialStack ?? simulation.steps[0]?.stack?.[0];
    if (failure.stack) {
      residualStack = bottom
        ? failure.stack.filter((s, idx) => !(idx === 0 && s === bottom))
        : [...failure.stack];
    }
    if (failure.reason === 'STACK_UNDERFLOW') {
      details.push(
        `Subdesbordamiento de pila en índice ${failure.position} con "${failure.symbol ?? ''}": no había símbolo abierto pendiente por desapilar.`,
      );
    } else if (failure.reason === 'STACK_NOT_EMPTY') {
      const pending = residualStack && residualStack.length > 0 ? residualStack : (failure.stack ?? []);
      details.push(
        `Al concluir la cinta quedaron ${pending.length} símbolo(s) sin cerrar en la pila: [${pending.join(', ')}].`,
      );
    }
  } else if (simulation.engine === 'CYK' && failure.reason === 'NOT_DERIVABLE') {
    const cyk = simulation as CYKResult;
    if (Array.isArray(cyk.table) && cyk.table.length > 0 && options.grammar) {
      const sub = findLongestDerivableSubstring(cyk, options.grammar.startSymbol);
      if (sub) {
        details.push(
          `La subcadena derivable más larga desde ${options.grammar.startSymbol} es "${sub.text}" (posiciones ${sub.start}..${sub.end}).`,
        );
      } else {
        details.push(
          `Ninguna subcadena no vacía pudo derivarse desde ${options.grammar.startSymbol} en la tabla CYK.`,
        );
      }
    }
  }

  // --- Corrección mínima válida y contraejemplo ---
  const minimalCorrection = options.grammar
    ? findMinimalCorrection(options.grammar, simulation.input, {
        dfa: options.dfa,
        pda: options.pda,
        failureReason: failure.reason,
        failureIndex: failure.position,
        failureState: failure.state,
      })
    : null;

  if (minimalCorrection) {
    details.push(minimalCorrection.explanation);
  }

  const counterexample = options.grammar
    ? generateCounterexample(options.grammar, {
        targetAccepted: true,
        exclude: minimalCorrection?.text,
        pda: options.pda,
      }) ??
      generateCounterexample(options.grammar, {
        targetAccepted: true,
        pda: options.pda,
      })
    : null;

  return {
    engine: simulation.engine,
    input: simulation.input,
    inputText,
    accepted: false,
    halt: simulation.halt,
    failureIndex: failure.position,
    failureSymbol: failure.symbol,
    failureState: failure.state,
    ...(residualStack !== undefined ? { residualStack } : {}),
    summary: failure.message,
    details,
    minimalCorrection,
    counterexample,
    simulation,
  };
}

/**
 * Ejecuta la simulación apropiada sobre `(grammar, input)` y devuelve el diagnóstico formal completo.
 * Por defecto usa AFD para gramáticas regulares y PDA (con `options.pda` si existe) para GLC.
 */
export function diagnoseString(
  grammar: Grammar,
  input: string | string[],
  options: DiagnoseOptions = {},
): DiagnosticResult {
  const checker = createMembershipChecker(grammar, { dfa: options.dfa, pda: options.pda });
  const engine: SimulationEngine =
    options.engine ?? (checker.validation.chomskyType === 'REGULAR' ? 'DFA' : 'PDA');

  if (engine === 'DFA') {
    if (checker.validation.chomskyType !== 'REGULAR') {
      throw new Error('Solo las gramáticas regulares (Tipo 3) pueden diagnosticarse con AFD; usa PDA o CYK.');
    }
    const dfa = options.dfa ?? checker.dfa ?? grammarToDFA(grammar);
    const sim = simulateDFA(dfa, input);
    return diagnoseSimulation(sim, { grammar, dfa });
  }

  if (engine === 'PDA') {
    if (options.pda) {
      const sim = simulatePDA(options.pda, input);
      return diagnoseSimulation(sim, { grammar, pda: options.pda });
    }
    const sim = simulateGrammarPDA(grammar, input);
    return diagnoseSimulation(sim, { grammar });
  }

  const sim = cykParse(grammar, input);
  return diagnoseSimulation(sim, { grammar, pda: options.pda });
}
