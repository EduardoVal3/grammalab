import type { Production } from '../types';
import { tokenizeRightHandSide } from './tokenizer';

/** Resultado de leer producciones desde texto. */
export interface ParsedTextResult {
  productions: Production[];
  syntaxErrors: string[];
}

/** Resultado de inferir la gramática completa (V, Σ, P, S) desde texto. */
export interface InferredGrammarResult extends ParsedTextResult {
  nonTerminals: string[];
  terminals: string[];
  startSymbol: string;
}

/** Separa "S -> aSb | ε" en lado izquierdo y derecho. Acepta "->" y "→". */
const ARROW = /^(.*?)(?:->|→)(.*)$/;

/** Líneas vacías o comentarios (// o #) se ignoran. */
function isIgnorable(line: string): boolean {
  return line === '' || line.startsWith('//') || line.startsWith('#');
}

/**
 * Convierte texto en producciones. Una regla por línea; alternativas con "|".
 * Ejemplo: "S -> aSb | ε" → [{ left: 'S', right: ['a','S','b'] }, { left: 'S', right: [] }]
 */
export function parseProductionsFromText(text: string, knownSymbols: string[]): ParsedTextResult {
  const productions: Production[] = [];
  const syntaxErrors: string[] = [];

  text.split(/\r?\n/).forEach((rawLine, index) => {
    const line = rawLine.trim();
    const n = index + 1;
    if (isIgnorable(line)) return;

    const match = line.match(ARROW);
    if (!match) {
      syntaxErrors.push(`Línea ${n}: falta el separador "->" (ejemplo: S -> aSb | ε).`);
      return;
    }

    const left = match[1].trim();
    const rightSection = match[2].trim();

    if (!left) {
      syntaxErrors.push(`Línea ${n}: falta el no terminal a la izquierda de "->".`);
      return;
    }
    if (/\s/.test(left)) {
      syntaxErrors.push(`Línea ${n}: el lado izquierdo "${left}" debe ser un solo no terminal.`);
      return;
    }
    if (!rightSection) {
      syntaxErrors.push(`Línea ${n}: falta el lado derecho de "${left} ->". Usa ε para la cadena vacía.`);
      return;
    }

    for (const alt of rightSection.split('|')) {
      if (!alt.trim()) {
        syntaxErrors.push(`Línea ${n}: alternativa vacía junto a "|" en la regla de "${left}". Usa ε.`);
        continue;
      }
      productions.push({ left, right: tokenizeRightHandSide(alt, knownSymbols) });
    }
  });

  return { productions, syntaxErrors };
}

/**
 * Infiere G = (V, Σ, P, S) desde texto:
 * - V: símbolos que aparecen a la izquierda de "->".
 * - Σ: todo símbolo del lado derecho que no esté en V.
 * - S: `currentStartSymbol` si está en V; si no, el lado izquierdo de la primera regla.
 */
export function inferDefinitionFromText(text: string, currentStartSymbol = ''): InferredGrammarResult {
  const lefts: string[] = [];
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (isIgnorable(line)) continue;
    const left = line.match(ARROW)?.[1].trim();
    if (left && !/\s/.test(left)) lefts.push(left);
  }

  const nonTerminals = [...new Set(lefts)];
  const { productions, syntaxErrors } = parseProductionsFromText(text, nonTerminals);

  const vSet = new Set(nonTerminals);
  const terminals: string[] = [];
  for (const p of productions) {
    for (const s of p.right) {
      if (!vSet.has(s) && !terminals.includes(s)) terminals.push(s);
    }
  }

  const startSymbol = vSet.has(currentStartSymbol) ? currentStartSymbol : (nonTerminals[0] ?? '');

  return { nonTerminals, terminals, startSymbol, productions, syntaxErrors };
}