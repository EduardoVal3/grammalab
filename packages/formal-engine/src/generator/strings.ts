import { MAX_STEPS } from '../types';
import type { DFA, GenerateStringsOptions, GeneratedStringSet, Grammar } from '../types';
import { createMembershipChecker, formatSymbolsText } from '../common/membership';
import { tokenizeInput } from '../common/input';

/** Genera cadenas válidas mediante BFS sobre el AFD (garantiza orden por longitud y sin ciclos). */
function generateFromDFA(
  dfa: DFA,
  maxLength: number,
  validCount: number,
  includeEmpty: boolean,
  maxSteps: number,
): string[][] {
  const accepting = new Set(dfa.accepting);
  const outgoing = new Map<string, Array<{ symbol: string; to: string }>>();
  const reverse = new Map<string, string[]>();

  for (const t of dfa.transitions) {
    const out = outgoing.get(t.from) ?? [];
    out.push({ symbol: t.symbol, to: t.to });
    outgoing.set(t.from, out);

    const rev = reverse.get(t.to) ?? [];
    rev.push(t.from);
    reverse.set(t.to, rev);
  }

  // Estados desde los cuales existe al menos un camino a algún estado de aceptación.
  const productive = new Set(dfa.accepting);
  const revQueue = [...dfa.accepting];
  while (revQueue.length > 0) {
    const s = revQueue.shift()!;
    for (const prev of reverse.get(s) ?? []) {
      if (!productive.has(prev)) {
        productive.add(prev);
        revQueue.push(prev);
      }
    }
  }
  if (!productive.has(dfa.start)) return [];

  const results: string[][] = [];
  const seen = new Set<string>();
  const queue: Array<{ state: string; symbols: string[] }> = [{ state: dfa.start, symbols: [] }];
  let steps = 0;

  while (queue.length > 0 && results.length < validCount && steps < maxSteps) {
    const current = queue.shift()!;
    steps++;

    if (accepting.has(current.state) && (includeEmpty || current.symbols.length > 0)) {
      const key = current.symbols.join('\u0001');
      if (!seen.has(key)) {
        seen.add(key);
        results.push(current.symbols);
        if (results.length >= validCount) break;
      }
    }

    if (current.symbols.length >= maxLength) continue;
    for (const edge of outgoing.get(current.state) ?? []) {
      if (!productive.has(edge.to)) continue;
      queue.push({ state: edge.to, symbols: [...current.symbols, edge.symbol] });
    }
  }

  return results;
}

/**
 * Genera cadenas válidas para cualquier GLC mediante programación dinámica ascendente por longitud.
 * Expande progresivamente por longitud tope (`capLen = 0..maxLength`) priorizando reglas
 * no recursivas para que cadenas unitarias profundas (ej. S → I → E → T → F → U → n)
 * alcancen el símbolo inicial antes que reglas auto-recursivas (ej. S → S ; S).
 */
function generateFromCFG(
  grammar: Grammar,
  maxLength: number,
  validCount: number,
  includeEmpty: boolean,
  maxSteps: number,
): string[][] {
  const V = new Set(grammar.nonTerminals);
  // simplificacion: tope de 12 cadenas por (no terminal, longitud) para evitar explosión combinatoria;
  // suficiente para ejercicios y diagnósticos hasta longitud ~10, luego se podría usar muestreo estratificado.
  const MAX_PER_BUCKET = 12;

  // Ordenar producciones: base/no auto-recursivas primero, auto-recursivas al final.
  const orderedProductions = [...grammar.productions].sort((a, b) => {
    const aSelf = a.right.includes(a.left) ? 1 : 0;
    const bSelf = b.right.includes(b.left) ? 1 : 0;
    if (aSelf !== bSelf) return aSelf - bSelf;
    const aNts = a.right.filter((s) => V.has(s)).length;
    const bNts = b.right.filter((s) => V.has(s)).length;
    if (aNts !== bNts) return aNts - bNts;
    return a.right.length - b.right.length;
  });

  // buckets.get(A)!.get(len) = mapa key -> string[]
  const buckets = new Map<string, Map<number, Map<string, string[]>>>();
  for (const nt of grammar.nonTerminals) {
    buckets.set(nt, new Map());
  }

  const addDerived = (nt: string, symbols: string[]): boolean => {
    const len = symbols.length;
    if (len > maxLength) return false;
    const ntBuckets = buckets.get(nt);
    if (!ntBuckets) return false;
    let lenMap = ntBuckets.get(len);
    if (!lenMap) {
      lenMap = new Map();
      ntBuckets.set(len, lenMap);
    }
    const key = symbols.join('\u0001');
    if (lenMap.has(key) || lenMap.size >= MAX_PER_BUCKET) return false;
    lenMap.set(key, symbols);
    return true;
  };

  let steps = 0;

  for (let capLen = 0; capLen <= maxLength && steps < maxSteps; capLen++) {
    let changed = true;
    while (changed && steps < maxSteps) {
      changed = false;
      for (const prod of orderedProductions) {
        if (steps >= maxSteps) break;
        if (prod.right.length === 0) {
          if (capLen === 0) {
            steps++;
            if (addDerived(prod.left, [])) changed = true;
          }
          continue;
        }

        // Contar terminales fijos: si ya exceden capLen, omitir sin gastar pasos.
        let fixedTerminals = 0;
        for (const sym of prod.right) {
          if (!V.has(sym)) fixedTerminals++;
        }
        if (fixedTerminals > capLen) continue;

        let partials: string[][] = [[]];
        let possible = true;

        for (const sym of prod.right) {
          if (!V.has(sym)) {
            const next: string[][] = [];
            for (const prefix of partials) {
              if (prefix.length + 1 <= capLen) next.push([...prefix, sym]);
            }
            partials = next;
          } else {
            const ntBuckets = buckets.get(sym);
            if (!ntBuckets || ntBuckets.size === 0) {
              possible = false;
              break;
            }
            const next: string[][] = [];
            const sortedLens = [...ntBuckets.keys()].sort((a, b) => a - b);
            for (const prefix of partials) {
              for (const len of sortedLens) {
                if (prefix.length + len > capLen) break;
                for (const sub of ntBuckets.get(len)!.values()) {
                  steps++;
                  next.push([...prefix, ...sub]);
                  if (next.length >= MAX_PER_BUCKET * 2 || steps >= maxSteps) break;
                }
                if (next.length >= MAX_PER_BUCKET * 2 || steps >= maxSteps) break;
              }
              if (next.length >= MAX_PER_BUCKET * 2 || steps >= maxSteps) break;
            }
            partials = next;
          }
          if (partials.length === 0 || steps >= maxSteps) {
            possible = false;
            break;
          }
        }

        if (!possible) continue;
        for (const candidate of partials) {
          if (addDerived(prod.left, candidate)) changed = true;
        }
      }
    }
  }

  const startBuckets = buckets.get(grammar.startSymbol);
  if (!startBuckets) return [];

  const results: string[][] = [];
  const lens = [...startBuckets.keys()].sort((a, b) => a - b);
  for (const len of lens) {
    if (len === 0 && !includeEmpty) continue;
    const sorted = [...startBuckets.get(len)!.values()].sort((a, b) =>
      formatSymbolsText(a).localeCompare(formatSymbolsText(b)),
    );
    for (const symbols of sorted) {
      results.push(symbols);
      if (results.length >= validCount) return results;
    }
  }

  return results;
}

/**
 * Genera cadenas válidas w ∈ L(G) en orden determinista por longitud.
 * Respeta el tope `maxSteps` (default 2500 para GLC / MAX_STEPS para AFD) para evitar bloqueos.
 */
export function generateValidStrings(
  grammar: Grammar,
  options: GenerateStringsOptions = {},
): string[] {
  const maxLength = options.maxLength ?? 6;
  const validCount = options.validCount ?? 8;
  const includeEmpty = options.includeEmpty ?? true;
  const maxSteps = options.maxSteps ?? MAX_STEPS;

  const checker = createMembershipChecker(grammar, { pda: options.pda });
  const raw = checker.dfa
    ? generateFromDFA(checker.dfa, maxLength, validCount, includeEmpty, maxSteps)
    : generateFromCFG(
        grammar,
        maxLength,
        validCount,
        includeEmpty,
        options.maxSteps ?? Math.max(MAX_STEPS, 2500),
      );

  return raw
    .filter((syms) => checker.accepts(syms))
    .slice(0, validCount)
    .map(formatSymbolsText);
}

/**
 * Genera cadenas inválidas cercanas (near-miss) w ∉ L(G) perturbando cadenas válidas
 * (eliminaciones, inserciones, sustituciones, intercambios adyacentes y duplicación).
 * Todas las cadenas devueltas están verificadas determinísticamente como rechazadas por el motor.
 */
export function generateNearMissStrings(
  grammar: Grammar,
  validStrings: string[],
  options: GenerateStringsOptions = {},
): string[] {
  const maxLength = (options.maxLength ?? 6) + 2;
  const nearMissCount = options.nearMissCount ?? 8;
  const maxSteps = options.maxSteps ?? MAX_STEPS;

  const checker = createMembershipChecker(grammar, { pda: options.pda });
  const terminals = grammar.terminals;
  if (terminals.length === 0) return [];

  const seen = new Set<string>();
  const candidates: Array<{ symbols: string[]; priority: number }> = [];
  let checks = 0;

  const tryCandidate = (syms: string[], priority: number): boolean => {
    if (syms.length > maxLength || checks >= maxSteps) return false;
    const key = syms.join('\u0001');
    if (seen.has(key)) return false;
    seen.add(key);
    checks++;
    if (!checker.accepts(syms)) {
      candidates.push({ symbols: syms, priority });
      return true;
    }
    return false;
  };

  // Si la cadena vacía no pertenece al lenguaje, es un near-miss útil.
  if (options.includeEmpty !== false) {
    tryCandidate([], 3);
  }

  const parsedValids = validStrings
    .map((s) => tokenizeInput(s, terminals).symbols)
    .filter((s) => s.length > 0);

  // 1. Trampas estructurales: duplicación de cadenas cortas válidas (ej. "()()" para L2).
  for (const base of parsedValids.slice(0, 3)) {
    if (base.length * 2 <= maxLength) {
      tryCandidate([...base, ...base], 0);
    }
  }

  // 2. Perturbaciones de distancia 1 sobre cadenas válidas (del más corto al más largo).
  for (const base of parsedValids) {
    if (checks >= maxSteps || candidates.length >= nearMissCount * 4) break;
    const tier = base.length >= 2 ? 1 : 2;

    // Intercambio adyacente (ej. "ab" -> "ba", "()" -> ")(")
    for (let i = 0; i + 1 < base.length; i++) {
      if (base[i] === base[i + 1]) continue;
      const swapped = [...base];
      [swapped[i], swapped[i + 1]] = [swapped[i + 1], swapped[i]];
      tryCandidate(swapped, tier);
    }

    // Eliminación de 1 símbolo (ej. "(())" -> "(()", "())")
    for (let i = base.length - 1; i >= 0; i--) {
      const next = [...base.slice(0, i), ...base.slice(i + 1)];
      tryCandidate(next, next.length >= 2 ? tier : 2);
    }

    // Inserción de 1 terminal al final y al inicio (ej. "ab" -> "aba", "()" -> "(()")
    for (const t of terminals) {
      tryCandidate([...base, t], tier);
      tryCandidate([t, ...base], tier);
    }

    // Sustitución de 1 símbolo por otro terminal
    for (let i = base.length - 1; i >= 0; i--) {
      for (const t of terminals) {
        if (t === base[i]) continue;
        const next = [...base];
        next[i] = t;
        tryCandidate(next, tier);
      }
    }
  }

  // 3. Respaldo si no hubo suficientes perturbaciones (ej. lenguaje vacío o muy pequeño).
  if (candidates.length < nearMissCount) {
    for (const a of terminals) {
      tryCandidate([a], 2);
      for (const b of terminals) {
        if (candidates.length >= nearMissCount || checks >= maxSteps) break;
        tryCandidate([a, b], 2);
      }
    }
  }

  return candidates
    .sort((a, b) => {
      if (a.priority !== b.priority) return a.priority - b.priority;
      const lenDiff = a.symbols.length - b.symbols.length;
      return lenDiff !== 0
        ? lenDiff
        : formatSymbolsText(a.symbols).localeCompare(formatSymbolsText(b.symbols));
    })
    .slice(0, nearMissCount)
    .map((c) => formatSymbolsText(c.symbols));
}

/** Genera en una sola llamada un conjunto balanceado de cadenas válidas y near-miss. */
export function generateStringSet(
  grammar: Grammar,
  options: GenerateStringsOptions = {},
): GeneratedStringSet {
  const valid = generateValidStrings(grammar, options);
  const nearMiss = generateNearMissStrings(grammar, valid, options);
  return { valid, nearMiss };
}
