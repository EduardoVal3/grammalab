import type {
  Grammar,
  GrammarValidationResult,
  NonRegularProductionDetail,
  Production,
  RegularLinearity,
} from '../types';
import { formatProduction } from './format';

/** A -> w B  o  A -> w   (w ∈ Σ*) */
function isRightLinear(p: Production, V: Set<string>): boolean {
  return p.right.every((s, i) => !V.has(s) || i === p.right.length - 1);
}

/** A -> B w  o  A -> w   (w ∈ Σ*) */
function isLeftLinear(p: Production, V: Set<string>): boolean {
  return p.right.every((s, i) => !V.has(s) || i === 0);
}

/** No terminales alcanzables desde S (búsqueda en anchura). */
function findReachable(g: Grammar, V: Set<string>, S: string): Set<string> {
  const reached = new Set([S]);
  const queue = [S];
  while (queue.length > 0) {
    const current = queue.shift()!;
    for (const p of g.productions) {
      if (p.left !== current) continue;
      for (const s of p.right) {
        if (V.has(s) && !reached.has(s)) {
          reached.add(s);
          queue.push(s);
        }
      }
    }
  }
  return reached;
}

/** No terminales que derivan alguna cadena de terminales (punto fijo). */
function findProductive(g: Grammar, V: Set<string>, T: Set<string>): Set<string> {
  const productive = new Set<string>();
  let changed = true;
  while (changed) {
    changed = false;
    for (const p of g.productions) {
      if (!V.has(p.left) || productive.has(p.left)) continue;
      if (p.right.every((s) => T.has(s) || productive.has(s))) {
        productive.add(p.left);
        changed = true;
      }
    }
  }
  return productive;
}

/**
 * Clasifica una gramática ya válida.
 * - Todas lineales derechas  → REGULAR / RIGHT_LINEAR
 * - Todas lineales izquierdas → REGULAR / LEFT_LINEAR
 * - Si no → CONTEXT_FREE, indicando qué producciones rompen la regularidad.
 */
function classify(g: Grammar, V: Set<string>): {
  linearity: RegularLinearity;
  nonRegular: NonRegularProductionDetail[];
} {
  const right = g.productions.map((p) => isRightLinear(p, V));
  const left = g.productions.map((p) => isLeftLinear(p, V));

  if (right.every(Boolean)) return { linearity: 'RIGHT_LINEAR', nonRegular: [] };
  if (left.every(Boolean)) return { linearity: 'LEFT_LINEAR', nonRegular: [] };

  const hasStrictlyRight = right.some((isRight, i) => isRight && !left[i]);
  const nonRegular: NonRegularProductionDetail[] = [];
  g.productions.forEach((p, index) => {
    if (right[index]) return;
    if (left[index] && !hasStrictlyRight) return;
    const reason = left[index]
      ? 'Es lineal izquierda, pero otras reglas son lineales derechas; mezclar ambas formas no garantiza un lenguaje regular.'
      : 'Tiene un no terminal que no está en el extremo del lado derecho (o tiene más de uno), lo que exige memoria tipo pila.';
    nonRegular.push({ index, rule: formatProduction(p), reason });
  });

  return { linearity: null, nonRegular };
}

/**
 * Valida G = (V, Σ, P, S) y la clasifica como Tipo 3 (regular) o Tipo 2 (libre de contexto).
 * `extraSyntaxErrors` permite sumar errores del parser de texto.
 */
export function validateAndClassifyGrammar(
  grammar: Grammar,
  extraSyntaxErrors: string[] = [],
): GrammarValidationResult {
  const errors = [...extraSyntaxErrors];
  const warnings: string[] = [];

  const V = new Set(grammar.nonTerminals.map((s) => s.trim()).filter(Boolean));
  const T = new Set(grammar.terminals.map((s) => s.trim()).filter(Boolean));
  const S = grammar.startSymbol.trim();

  // --- Estructura de la 4-tupla ---
  if (V.size === 0) errors.push('Debes declarar al menos un no terminal (V).');
  if (T.size === 0) warnings.push('Σ está vacío: la gramática solo puede generar ε.');

  const overlap = [...V].filter((s) => T.has(s));
  if (overlap.length > 0) {
    errors.push(`V ∩ Σ debe ser vacío. Símbolos en ambos conjuntos: ${overlap.join(', ')}.`);
  }

  if (!S) errors.push('Debes indicar el símbolo inicial (S).');
  else if (!V.has(S)) errors.push(`El símbolo inicial "${S}" debe pertenecer a V.`);

  if (grammar.productions.length === 0) errors.push('Debes definir al menos una producción (P).');

  // --- Producciones ---
  const seen = new Set<string>();
  grammar.productions.forEach((p, i) => {
    const rule = formatProduction(p);
    const n = i + 1;
    if (!V.has(p.left)) {
      errors.push(`Producción #${n} (${rule}): "${p.left}" no está en V; el lado izquierdo debe ser un solo no terminal.`);
    }
    for (const s of p.right) {
      if (!V.has(s) && !T.has(s)) {
        errors.push(`Producción #${n} (${rule}): el símbolo "${s}" no está declarado en V ni en Σ.`);
      }
    }
    const key = `${p.left}\u0000${p.right.join('\u0001')}`;
    if (seen.has(key)) warnings.push(`Producción #${n} (${rule}) está repetida.`);
    seen.add(key);
  });

  // --- Inalcanzables e improductivos (solo con S válido) ---
  let unreachableSymbols: string[] = [];
  let unproductiveSymbols: string[] = [];

  if (V.has(S)) {
    const reachable = findReachable(grammar, V, S);
    unreachableSymbols = [...V].filter((s) => !reachable.has(s));
    if (unreachableSymbols.length > 0) {
      warnings.push(`No terminales inalcanzables desde ${S}: ${unreachableSymbols.join(', ')}.`);
    }

    const productive = findProductive(grammar, V, T);
    unproductiveSymbols = [...V].filter((s) => !productive.has(s));
    if (unproductiveSymbols.length > 0) {
      warnings.push(`No terminales improductivos (nunca terminan en una cadena de terminales): ${unproductiveSymbols.join(', ')}.`);
    }
    if (!productive.has(S)) {
      warnings.push(`El símbolo inicial ${S} es improductivo: el lenguaje generado es vacío.`);
    }
  }

  if (errors.length > 0) {
    return {
      isValid: false,
      chomskyType: null,
      regularLinearity: null,
      errors,
      warnings,
      unreachableSymbols,
      unproductiveSymbols,
      nonRegularProductions: [],
    };
  }

  const { linearity, nonRegular } = classify(grammar, V);

  return {
    isValid: true,
    chomskyType: linearity ? 'REGULAR' : 'CONTEXT_FREE',
    regularLinearity: linearity,
    errors,
    warnings,
    unreachableSymbols,
    unproductiveSymbols,
    nonRegularProductions: nonRegular,
  };
}