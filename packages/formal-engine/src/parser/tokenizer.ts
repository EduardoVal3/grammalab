/** Textos aceptados como cadena vacía (ε). Se comparan en minúsculas. */
const EPSILON_TOKENS = new Set(['ε', 'λ', 'lambda', "''"]);

/** Indica si un token representa la cadena vacía (ε, λ, lambda, '' o vacío). */
export function isEpsilonToken(token: string): boolean {
  const t = token.trim();
  return t === '' || EPSILON_TOKENS.has(t.toLowerCase());
}

/**
 * Convierte un lado derecho en lista de símbolos.
 * - ε → []
 * - Con espacios: "a A1 b" → ['a', 'A1', 'b']
 * - Sin espacios: coincidencia voraz con el símbolo conocido más largo primero
 *   ("aA1b" → ['a', 'A1', 'b']); si nada coincide, toma un solo carácter.
 */
export function tokenizeRightHandSide(raw: string, knownSymbols: string[]): string[] {
  const text = raw.trim();
  if (isEpsilonToken(text)) return [];

  if (/\s/.test(text)) return text.split(/\s+/);

  const known = [...knownSymbols].sort((a, b) => b.length - a.length);
  const out: string[] = [];
  let i = 0;

  while (i < text.length) {
    const match = known.find((s) => s && text.startsWith(s, i)) ?? text[i];
    out.push(match);
    i += match.length;
  }

  return out;
}