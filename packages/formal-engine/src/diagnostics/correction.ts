import type {
  DFA,
  Grammar,
  HaltReason,
  MinimalCorrectionSuggestion,
  PDA,
} from '../types';
import { showSymbols, tokenizeInput } from '../common/input';
import {
  createMembershipChecker,
  editDistance,
  formatSymbolsText,
  type MembershipChecker,
} from '../common/membership';
import { generateValidStrings } from '../generator/strings';

export interface MinimalCorrectionOptions {
  dfa?: DFA;
  pda?: PDA;
  failureReason?: HaltReason;
  failureIndex?: number | null;
  failureState?: string | null;
}

interface CandidateEdit {
  symbols: string[];
  distance: number;
  explanation: string;
}

/** BFS sobre el AFD desde `fromState` buscando el sufijo más corto hacia un estado de aceptación. */
export function shortestAcceptingSuffixDFA(dfa: DFA, fromState: string): string[] | null {
  const accepting = new Set(dfa.accepting);
  if (accepting.has(fromState)) return [];

  const visited = new Set<string>([fromState]);
  const queue: Array<{ state: string; path: string[] }> = [{ state: fromState, path: [] }];

  while (queue.length > 0) {
    const current = queue.shift()!;
    for (const t of dfa.transitions) {
      if (t.from !== current.state || visited.has(t.to)) continue;
      const nextPath = [...current.path, t.symbol];
      if (accepting.has(t.to)) return nextPath;
      visited.add(t.to);
      queue.push({ state: t.to, path: nextPath });
    }
  }
  return null;
}

/** Genera candidatos a distancia de edición 1 priorizados según la causa exacta del rechazo. */
function buildDistanceOneCandidates(
  symbols: string[],
  terminals: string[],
  reason?: HaltReason,
  failureIndex?: number | null,
): CandidateEdit[] {
  const n = symbols.length;
  const deletions: CandidateEdit[] = [];
  const substitutions: CandidateEdit[] = [];
  const insertions: CandidateEdit[] = [];

  const targetIdx =
    failureIndex !== null && failureIndex !== undefined
      ? Math.max(0, Math.min(n, failureIndex))
      : n;

  // Ordenar índices priorizando la cercanía al punto de fallo.
  const posIndices = Array.from({ length: n }, (_, i) => i).sort((a, b) => {
    const da = Math.abs(a - Math.min(targetIdx, Math.max(0, n - 1)));
    const db = Math.abs(b - Math.min(targetIdx, Math.max(0, n - 1)));
    return da !== db ? da - db : b - a;
  });

  const insIndices = Array.from({ length: n + 1 }, (_, i) => i).sort((a, b) => {
    const da = Math.abs(a - targetIdx);
    const db = Math.abs(b - targetIdx);
    return da !== db ? da - db : b - a;
  });

  for (const i of posIndices) {
    const next = [...symbols.slice(0, i), ...symbols.slice(i + 1)];
    deletions.push({
      symbols: next,
      distance: 1,
      explanation: `Elimina "${symbols[i]}" en la posición ${i} para obtener "${showSymbols(next)}".`,
    });
  }

  for (const i of posIndices) {
    for (const t of terminals) {
      if (t === symbols[i]) continue;
      const next = [...symbols];
      next[i] = t;
      substitutions.push({
        symbols: next,
        distance: 1,
        explanation: `Reemplaza "${symbols[i]}" por "${t}" en la posición ${i} para obtener "${showSymbols(next)}".`,
      });
    }
  }

  for (const i of insIndices) {
    for (const t of terminals) {
      const next = [...symbols.slice(0, i), t, ...symbols.slice(i)];
      const where = i === n ? 'al final' : `en la posición ${i}`;
      insertions.push({
        symbols: next,
        distance: 1,
        explanation: `Inserta "${t}" ${where} para obtener "${showSymbols(next)}".`,
      });
    }
  }

  // Prioridad pedagógica según la causa de rechazo.
  if (reason === 'STACK_NOT_EMPTY') {
    return [...insertions, ...deletions, ...substitutions];
  }
  if (reason === 'STACK_UNDERFLOW' || reason === 'INVALID_SYMBOL') {
    return [...deletions, ...substitutions, ...insertions];
  }
  return [...deletions, ...substitutions, ...insertions];
}

/** Búsqueda acotada de distancia de edición 2 si no existe corrección a distancia 1. */
function searchDistanceTwo(
  symbols: string[],
  terminals: string[],
  checker: MembershipChecker,
): MinimalCorrectionSuggestion | null {
  // simplificacion: búsqueda a distancia 2 acotada a 600 candidatos y entradas de longitud <= 12;
  // suficiente para ejercicios interactivos sin latencia, luego recurre al generador de cadenas válidas.
  if (symbols.length > 12 || terminals.length === 0) return null;

  const MAX_CHECKS = 600;
  let checks = 0;
  const seen = new Set<string>([symbols.join('\u0001')]);
  const level1 = buildDistanceOneCandidates(symbols, terminals);

  for (const first of level1) {
    if (checks >= MAX_CHECKS) break;
    const level2 = buildDistanceOneCandidates(first.symbols, terminals);
    for (const second of level2) {
      if (checks >= MAX_CHECKS) break;
      const key = second.symbols.join('\u0001');
      if (seen.has(key)) continue;
      seen.add(key);
      checks++;
      if (checker.accepts(second.symbols)) {
        return {
          symbols: second.symbols,
          text: formatSymbolsText(second.symbols),
          distance: 2,
          explanation: `Aplica 2 ajustes mínimos sobre "${showSymbols(symbols)}" para obtener la cadena válida "${showSymbols(second.symbols)}".`,
        };
      }
    }
  }

  return null;
}

/**
 * Encuentra una sugerencia determinista de corrección mínima válida w' ∈ L(G) para una entrada rechazada.
 * Devuelve `null` si la entrada ya es válida o si el lenguaje no tiene cadenas derivables en el límite.
 */
export function findMinimalCorrection(
  grammar: Grammar,
  input: string | string[],
  options: MinimalCorrectionOptions = {},
): MinimalCorrectionSuggestion | null {
  const checker = createMembershipChecker(grammar, { dfa: options.dfa, pda: options.pda });
  const { symbols } = tokenizeInput(input, grammar.terminals);

  if (checker.accepts(symbols)) return null;

  // 1. Buscar corrección exacta a distancia de edición 1.
  const dist1 = buildDistanceOneCandidates(
    symbols,
    grammar.terminals,
    options.failureReason,
    options.failureIndex,
  );
  for (const candidate of dist1) {
    if (checker.accepts(candidate.symbols)) {
      return {
        symbols: candidate.symbols,
        text: formatSymbolsText(candidate.symbols),
        distance: 1,
        explanation: candidate.explanation,
      };
    }
  }

  // 2. Para AFD en estado no aceptador, probar completar con el sufijo más corto a un estado final.
  let dfaSuffixSuggestion: MinimalCorrectionSuggestion | null = null;
  if (checker.dfa && options.failureState) {
    const suffix = shortestAcceptingSuffixDFA(checker.dfa, options.failureState);
    if (suffix && suffix.length > 0) {
      const completed = [...symbols, ...suffix];
      if (checker.accepts(completed)) {
        dfaSuffixSuggestion = {
          symbols: completed,
          text: formatSymbolsText(completed),
          distance: suffix.length,
          explanation: `Agrega el sufijo "${showSymbols(suffix)}" al final para alcanzar un estado de aceptación ("${showSymbols(completed)}").`,
        };
      }
    }
  }

  // 3. Buscar corrección a distancia de edición 2.
  const dist2 = searchDistanceTwo(symbols, grammar.terminals, checker);
  if (dist2 && (!dfaSuffixSuggestion || dist2.distance <= dfaSuffixSuggestion.distance)) {
    return dist2;
  }
  if (dfaSuffixSuggestion) return dfaSuffixSuggestion;

  // 4. Respaldo determinista: comparar contra cadenas válidas cortas del lenguaje.
  const validPool = generateValidStrings(grammar, {
    maxLength: Math.max(8, symbols.length + 4),
    validCount: 24,
    pda: options.pda,
  });

  let best: MinimalCorrectionSuggestion | null = null;
  for (const validText of validPool) {
    const validSyms = tokenizeInput(validText, grammar.terminals).symbols;
    const dist = editDistance(symbols, validSyms);
    if (!best || dist < best.distance) {
      best = {
        symbols: validSyms,
        text: validText,
        distance: dist,
        explanation: `Una cadena válida cercana en el lenguaje es "${showSymbols(validSyms)}" (distancia de edición: ${dist}).`,
      };
    }
  }

  return best;
}
