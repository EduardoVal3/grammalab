import { isEpsilonToken } from '../parser/tokenizer';

export interface TokenizedInput {
  symbols: string[];
  /** Índice (en símbolos ya leídos) del primer carácter fuera del alfabeto, o null. */
  invalidAt: number | null;
  /** Carácter inválido encontrado, o null. */
  invalidSymbol: string | null;
}

/**
 * Convierte la cadena de entrada en símbolos del alfabeto.
 * - Si ya es un arreglo, se usa tal cual (se valida contra el alfabeto).
 * - "", "ε", "λ", "lambda" → cadena vacía.
 * - Si tiene espacios, cada parte es un símbolo ("a A1 b").
 * - Si no, coincidencia voraz con el símbolo más largo del alfabeto.
 */
export function tokenizeInput(input: string | string[], alphabet: string[]): TokenizedInput {
  const known = new Set(alphabet);

  let raw: string[];
  if (Array.isArray(input)) {
    raw = input;
  } else if (isEpsilonToken(input)) {
    raw = [];
  } else {
    const text = known.has(' ') ? input : input.trim();
    if (/\s/.test(text) && !known.has(' ')) {
      raw = text.split(/\s+/);
    } else {
      const sorted = [...alphabet].filter(Boolean).sort((a, b) => b.length - a.length);
      raw = [];
      let i = 0;
      while (i < text.length) {
        const match = sorted.find((s) => text.startsWith(s, i)) ?? text[i];
        raw.push(match);
        i += match.length;
      }
    }
  }

  const invalidAt = raw.findIndex((s) => !known.has(s));
  return {
    symbols: raw,
    invalidAt: invalidAt === -1 ? null : invalidAt,
    invalidSymbol: invalidAt === -1 ? null : raw[invalidAt],
  };
}

/** Genera un nombre que no choque con los existentes: base, base1, base2, ... */
export function freshName(base: string, taken: Set<string>): string {
  let name = base;
  let n = 1;
  while (taken.has(name)) name = `${base}${n++}`;
  taken.add(name);
  return name;
}

/** Muestra una lista de símbolos como texto; ε si está vacía. */
export function showSymbols(symbols: string[]): string {
  return symbols.length === 0 ? 'ε' : symbols.join('');
}
