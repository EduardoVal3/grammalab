import type { Production } from '../types';

export const EPSILON_DISPLAY = 'ε';

/** "S -> ( S )" ; ε cuando el lado derecho está vacío. */
export function formatProduction(p: Production): string {
  const right = p.right.length === 0 ? EPSILON_DISPLAY : p.right.join(' ');
  return `${p.left} -> ${right}`;
}