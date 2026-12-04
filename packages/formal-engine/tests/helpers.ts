import { inferDefinitionFromText } from '../src';
import type { Grammar } from '../src';

/** Texto → Grammar (falla el test si hay errores de sintaxis). */
export function g(text: string): Grammar {
  const { syntaxErrors, ...grammar } = inferDefinitionFromText(text);
  if (syntaxErrors.length > 0) throw new Error(syntaxErrors.join('\n'));
  return grammar;
}

/** L1 = { w ∈ {a,b}* | w termina en ab } */
export const L1 = 'S -> aS | bS | aA\nA -> b';
/** L2 = { (^n )^n | n ≥ 0 } */
export const L2 = 'S -> (S) | ε';
