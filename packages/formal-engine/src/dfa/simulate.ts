import { MAX_STEPS } from '../types';
import type { DFA, SimulationFailure, SimulationResult, SimulationStep } from '../types';
import { tokenizeInput, showSymbols } from '../common/input';

/**
 * Simula un AFD paso a paso.
 * La traza incluye la configuración inicial (paso 0) y un paso por símbolo leído.
 */
export function simulateDFA(dfa: DFA, input: string | string[]): SimulationResult {
  const { symbols, invalidAt, invalidSymbol } = tokenizeInput(input, dfa.alphabet);
  const accepting = new Set(dfa.accepting);
  const delta = new Map(dfa.transitions.map((t) => [`${t.from}\u0000${t.symbol}`, t.to]));

  let state = dfa.start;
  const steps: SimulationStep[] = [
    {
      step: 0,
      state,
      position: 0,
      symbol: null,
      transition: null,
      description: `Inicio en ${state} con la entrada "${showSymbols(symbols)}".`,
    },
  ];

  const fail = (failure: Omit<SimulationFailure, 'state'>, halt = failure.reason): SimulationResult => ({
    engine: 'DFA',
    input: symbols,
    accepted: false,
    halt,
    steps,
    failure: { ...failure, state },
  });

  for (let i = 0; i < symbols.length; i++) {
    if (i >= MAX_STEPS) {
      return fail({ reason: 'MAX_STEPS', position: i, symbol: symbols[i], message: `Se alcanzó el tope de ${MAX_STEPS} pasos.` });
    }
    const symbol = symbols[i];
    if (i === invalidAt) {
      return fail({
        reason: 'INVALID_SYMBOL',
        position: i,
        symbol: invalidSymbol,
        message: `El símbolo "${invalidSymbol}" (posición ${i}) no pertenece al alfabeto {${dfa.alphabet.join(', ')}}.`,
      });
    }
    const next = delta.get(`${state}\u0000${symbol}`);
    if (next === undefined) {
      return fail({
        reason: 'NO_TRANSITION',
        position: i,
        symbol,
        message: `Desde ${state} no hay transición con "${symbol}" (posición ${i}); la cadena se rechaza.`,
      });
    }
    steps.push({
      step: i + 1,
      state: next,
      position: i + 1,
      symbol,
      transition: `δ(${state}, ${symbol}) = ${next}`,
      description: `Lee "${symbol}" y pasa de ${state} a ${next}.`,
    });
    state = next;
  }

  if (!accepting.has(state)) {
    return fail({
      reason: 'NON_ACCEPTING_STATE',
      position: symbols.length,
      symbol: null,
      message: `Se consumió toda la entrada pero ${state} no es un estado de aceptación.`,
    });
  }

  return { engine: 'DFA', input: symbols, accepted: true, halt: 'ACCEPTED', steps, failure: null };
}
