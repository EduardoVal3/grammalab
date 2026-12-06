import { MAX_CONFIGURATIONS, MAX_STEPS } from '../types';
import type {
  HaltReason,
  PDA,
  PDATransition,
  SimulationFailure,
  SimulationResult,
  SimulationStep,
  StackOperation,
} from '../types';
import { tokenizeInput, showSymbols } from '../common/input';

export interface PDASimulationOptions {
  /** Poda opcional: devuelve true si la configuración ya no puede llevar a aceptar. */
  prune?: (stack: string[], remaining: number, nextSymbol: string | null) => boolean;
  /** Prioriza configuraciones con mayor avance de entrada para evitar explosión en recursión izquierda. */
  preferProgress?: boolean;
  maxSteps?: number;
  maxConfigurations?: number;
}

interface Config {
  state: string;
  pos: number;
  stack: string[];
  depth: number;
  parent: Config | null;
  via: PDATransition | null;
}

function stackOperation(t: PDATransition): StackOperation {
  if (t.pop === null) return t.push.length > 0 ? 'push' : 'noop';
  if (t.push.length === 0) return 'pop';
  if (t.push[0] === t.pop) return t.push.length > 1 ? 'push' : 'noop';
  return 'replace';
}

function describeTransition(t: PDATransition): string {
  return `δ(${t.from}, ${t.input ?? 'ε'}, ${t.pop ?? 'ε'}) = (${t.to}, ${showSymbols([...t.push].reverse())})`;
}

function describeStep(t: PDATransition): string {
  const read = t.input === null ? 'Movimiento ε (no lee entrada)' : `Lee "${t.input}"`;
  const op = stackOperation(t);
  const pushed = t.pop !== null && t.push[0] === t.pop ? t.push.slice(1) : t.push;
  const stackText =
    op === 'push'
      ? `apila ${pushed.join(' ')}`
      : op === 'pop'
        ? `desapila ${t.pop}`
        : op === 'replace'
          ? `reemplaza ${t.pop} por ${t.push.length ? t.push.join(' ') : 'ε'}`
          : 'la pila no cambia';
  return `${read}, ${stackText} y pasa de ${t.from} a ${t.to}.`;
}

/**
 * Simula un PDA (posiblemente no determinista) buscando en anchura un camino de aceptación.
 * Devuelve la traza del camino que acepta o, si se rechaza, la del camino que más entrada
 * consumió (para diagnosticar el punto exacto de fallo).
 * Protegido contra ciclos ε con `MAX_STEPS` (largo del camino) y `MAX_CONFIGURATIONS`.
 */
export function simulatePDA(pda: PDA, input: string | string[], options: PDASimulationOptions = {}): SimulationResult {
  const maxSteps = options.maxSteps ?? MAX_STEPS;
  const maxConfigs = options.maxConfigurations ?? MAX_CONFIGURATIONS;
  const { symbols, invalidAt, invalidSymbol } = tokenizeInput(input, pda.inputAlphabet);
  const n = symbols.length;
  const accepting = new Set(pda.accepting);

  const root: Config = { state: pda.start, pos: 0, stack: [pda.initialStack], depth: 0, parent: null, via: null };

  const toSteps = (end: Config): SimulationStep[] => {
    const path: Config[] = [];
    for (let c: Config | null = end; c; c = c.parent) path.unshift(c);
    return path.map((c, i) => ({
      step: i,
      state: c.state,
      position: c.pos,
      symbol: c.via?.input ?? null,
      transition: c.via ? describeTransition(c.via) : null,
      stack: [...c.stack],
      stackOperation: c.via ? stackOperation(c.via) : undefined,
      description: c.via
        ? describeStep(c.via)
        : `Inicio en ${c.state} con la pila [${c.stack.join(' ')}] y la entrada "${showSymbols(symbols)}".`,
    }));
  };

  const isAccepting = (c: Config) =>
    c.pos === n && (pda.acceptBy === 'EMPTY_STACK' ? c.stack.length === 0 : accepting.has(c.state));

  if (invalidAt !== null) {
    return {
      engine: 'PDA',
      input: symbols,
      accepted: false,
      halt: 'INVALID_SYMBOL',
      steps: toSteps(root),
      failure: {
        reason: 'INVALID_SYMBOL',
        position: invalidAt,
        symbol: invalidSymbol,
        state: pda.start,
        stack: [pda.initialStack],
        message: `El símbolo "${invalidSymbol}" (posición ${invalidAt}) no pertenece al alfabeto {${pda.inputAlphabet.join(', ')}}.`,
      },
    };
  }

  // Mejor configuración para diagnóstico: más entrada consumida; a igualdad, pila más corta.
  let best = root;
  const better = (c: Config) => c.pos > best.pos || (c.pos === best.pos && c.stack.length < best.stack.length);

  const visited = new Set<string>();
  const preferProgress = Boolean(options.preferProgress);
  const queue: Config[] = preferProgress ? [] : [root];
  const buckets: Config[][] = preferProgress ? Array.from({ length: n + 1 }, () => []) : [];
  let maxBucketPos = 0;
  let queuedCount = 1;
  if (preferProgress) buckets[0].push(root);

  const enqueue = (cfg: Config) => {
    if (preferProgress) {
      buckets[cfg.pos].push(cfg);
      if (cfg.pos > maxBucketPos) maxBucketPos = cfg.pos;
    } else {
      queue.push(cfg);
    }
    queuedCount++;
  };

  const dequeue = (): Config | undefined => {
    if (!preferProgress) {
      const next = queue.shift();
      if (next) queuedCount--;
      return next;
    }
    while (maxBucketPos >= 0 && buckets[maxBucketPos].length === 0) {
      maxBucketPos--;
    }
    if (maxBucketPos < 0) return undefined;
    const next = buckets[maxBucketPos].shift();
    if (next) queuedCount--;
    return next;
  };

  let explored = 0;
  let truncated = false;

  while (queuedCount > 0) {
    const c = dequeue();
    if (!c) break;
    const key = `${c.state}\u0000${c.pos}\u0000${c.stack.join('\u0001')}`;
    if (visited.has(key)) continue;
    visited.add(key);

    if (isAccepting(c)) {
      return { engine: 'PDA', input: symbols, accepted: true, halt: 'ACCEPTED', steps: toSteps(c), failure: null };
    }
    if (better(c)) best = c;

    if (++explored > maxConfigs || c.depth >= maxSteps) {
      truncated = true;
      if (explored > maxConfigs) break;
      continue;
    }

    const top = c.stack[c.stack.length - 1];
    for (const t of pda.transitions) {
      if (t.from !== c.state) continue;
      if (t.input !== null && t.input !== symbols[c.pos]) continue;
      if (t.pop !== null && t.pop !== top) continue;
      const stack = t.pop !== null ? c.stack.slice(0, -1) : [...c.stack];
      stack.push(...t.push);
      const pos = t.input !== null ? c.pos + 1 : c.pos;
      if (options.prune?.(stack, n - pos, symbols[pos] ?? null)) continue;
      enqueue({ state: t.to, pos, stack, depth: c.depth + 1, parent: c, via: t });
    }
  }

  const { halt, failure } = diagnose(pda, best, symbols, truncated);
  return { engine: 'PDA', input: symbols, accepted: false, halt, steps: toSteps(best), failure };
}

function diagnose(
  pda: PDA,
  c: Config,
  symbols: string[],
  truncated: boolean,
): { halt: HaltReason; failure: SimulationFailure } {
  const base = { state: c.state, stack: [...c.stack] };
  const top = c.stack[c.stack.length - 1];
  const residual = c.stack.filter((s) => s !== pda.initialStack);

  if (truncated) {
    const f: SimulationFailure = {
      ...base,
      reason: 'MAX_STEPS',
      position: c.pos,
      symbol: symbols[c.pos] ?? null,
      message: 'Se alcanzó el tope de seguridad de pasos (posible ciclo ε) sin encontrar un camino de aceptación.',
    };
    return { halt: 'MAX_STEPS', failure: f };
  }

  if (c.pos === symbols.length) {
    const leftover = pda.acceptBy === 'EMPTY_STACK' ? c.stack : residual;
    if (leftover.length > 0) {
      return {
        halt: 'STACK_NOT_EMPTY',
        failure: {
          ...base,
          reason: 'STACK_NOT_EMPTY',
          position: c.pos,
          symbol: null,
          message: `Se terminó la entrada pero la pila aún contiene [${leftover.join(' ')}]: hay ${leftover.length} símbolo(s) sin cerrar.`,
        },
      };
    }
    return {
      halt: 'NON_ACCEPTING_STATE',
      failure: {
        ...base,
        reason: 'NON_ACCEPTING_STATE',
        position: c.pos,
        symbol: null,
        message: `Se consumió toda la entrada pero el autómata quedó en ${c.state}, que no es de aceptación.`,
      },
    };
  }

  const symbol = symbols[c.pos];
  const wouldPop = pda.transitions.some(
    (t) => t.from === c.state && t.input === symbol && t.pop !== null && t.pop !== pda.initialStack,
  );
  if ((top === undefined || top === pda.initialStack) && wouldPop) {
    return {
      halt: 'STACK_UNDERFLOW',
      failure: {
        ...base,
        reason: 'STACK_UNDERFLOW',
        position: c.pos,
        symbol,
        message: `Se lee "${symbol}" (posición ${c.pos}) pero la pila no tiene nada que cerrar: hay un cierre sin apertura.`,
      },
    };
  }
  return {
    halt: 'NO_TRANSITION',
    failure: {
      ...base,
      reason: 'NO_TRANSITION',
      position: c.pos,
      symbol,
      message: `Desde ${c.state} con tope "${top ?? 'vacío'}" no hay transición que lea "${symbol}" (posición ${c.pos}).`,
    },
  };
}
