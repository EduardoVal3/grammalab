// TODO(integracion): reemplazar este módulo temporal por las funciones reales
// de '@grammalab/formal-engine' (parser, validador y clasificador Chomsky)
// una vez que la Subfase 1.2 se fusione en desarrollo.

import type {
  GrammarDefinition,
  GrammarValidationResult,
  NonRegularProductionDetail,
  Production,
} from './types';

export const EPSILON_DISPLAY = 'ε';

const EPSILON_TOKENS = new Set(['ε', 'λ', 'lambda', 'epsilon', "''", '""']);

export function isEpsilonToken(token: string): boolean {
  const trimmed = token.trim();
  return trimmed === '' || EPSILON_TOKENS.has(trimmed.toLowerCase()) || trimmed === 'ε' || trimmed === 'λ';
}

export function normalizeSymbolList(raw: string): string[] {
  const tokens = raw
    .split(/[\s,]+/)
    .map((item) => item.trim())
    .filter(Boolean);

  return Array.from(new Set(tokens));
}

export function tokenizeRightHandSide(
  rawAlternative: string,
  knownSymbols: string[]
): string[] {
  const trimmed = rawAlternative.trim();
  if (isEpsilonToken(trimmed)) {
    return [];
  }

  if (/\s/.test(trimmed)) {
    const parts = trimmed.split(/\s+/).filter(Boolean);
    if (parts.length === 1 && isEpsilonToken(parts[0])) {
      return [];
    }
    return parts;
  }

  // Coincidencia voraz por símbolo declarado más largo primero (soporta tanto `aSb` como `A1`).
  const sortedKnown = [...knownSymbols]
    .filter(Boolean)
    .sort((a, b) => b.length - a.length);

  const tokens: string[] = [];
  let cursor = 0;

  while (cursor < trimmed.length) {
    const matched = sortedKnown.find((symbol) =>
      trimmed.startsWith(symbol, cursor)
    );

    if (matched) {
      tokens.push(matched);
      cursor += matched.length;
    } else {
      tokens.push(trimmed[cursor]);
      cursor += 1;
    }
  }

  return tokens;
}

export function formatProductionRight(right: string[]): string {
  if (right.length === 0) {
    return EPSILON_DISPLAY;
  }
  const hasMultiChar = right.some((symbol) => symbol.length > 1);
  return hasMultiChar ? right.join(' ') : right.join('');
}

export function formatProduction(production: Production): string {
  return `${production.left} -> ${formatProductionRight(production.right)}`;
}

export function serializeProductionsToText(productions: Production[]): string {
  const grouped = new Map<string, string[]>();

  for (const production of productions) {
    const left = production.left.trim();
    if (!left) {
      continue;
    }
    const existing = grouped.get(left) ?? [];
    existing.push(formatProductionRight(production.right));
    grouped.set(left, existing);
  }

  return Array.from(grouped.entries())
    .map(([left, alternatives]) => `${left} -> ${alternatives.join(' | ')}`)
    .join('\n');
}

export interface ParsedTextResult {
  productions: Production[];
  syntaxErrors: string[];
}

export function parseProductionsFromText(
  text: string,
  knownSymbols: string[]
): ParsedTextResult {
  const productions: Production[] = [];
  const syntaxErrors: string[] = [];
  const lines = text.split(/\r?\n/);

  lines.forEach((rawLine, lineIndex) => {
    const line = rawLine.trim();
    if (!line || line.startsWith('//') || line.startsWith('#')) {
      return;
    }

    const arrowMatch = line.match(/^(.*?)(?:->|→)(.*)$/);
    if (!arrowMatch) {
      syntaxErrors.push(
        `Línea ${lineIndex + 1}: falta el separador "->" (ejemplo: S -> aSb | ε).`
      );
      return;
    }

    const left = arrowMatch[1].trim();
    const rightSection = arrowMatch[2].trim();

    if (!left) {
      syntaxErrors.push(
        `Línea ${lineIndex + 1}: falta el símbolo no terminal a la izquierda de "->".`
      );
      return;
    }

    if (!rightSection) {
      syntaxErrors.push(
        `Línea ${lineIndex + 1}: falta el lado derecho de la producción "${left} ->". Usa ε para cadena vacía.`
      );
      return;
    }

    const alternatives = rightSection.split('|');
    alternatives.forEach((alt) => {
      const trimmedAlt = alt.trim();
      if (!trimmedAlt) {
        syntaxErrors.push(
          `Línea ${lineIndex + 1}: alternativa vacía alrededor de "|" en la regla de "${left}".`
        );
        return;
      }

      const rightTokens = tokenizeRightHandSide(trimmedAlt, knownSymbols);
      productions.push({ left, right: rightTokens });
    });
  });

  return { productions, syntaxErrors };
}

export function inferDefinitionFromText(
  text: string,
  currentStartSymbol: string
): {
  nonTerminals: string[];
  terminals: string[];
  startSymbol: string;
  productions: Production[];
  syntaxErrors: string[];
} {
  const lhsSymbols: string[] = [];
  const lines = text.split(/\r?\n/);

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith('//') || line.startsWith('#')) {
      continue;
    }
    const match = line.match(/^(.*?)(?:->|→)/);
    if (match && match[1].trim()) {
      lhsSymbols.push(match[1].trim());
    }
  }

  const nonTerminals = Array.from(new Set(lhsSymbols));
  const { productions, syntaxErrors } = parseProductionsFromText(
    text,
    nonTerminals
  );

  const nonTerminalSet = new Set(nonTerminals);
  const terminals: string[] = [];

  for (const prod of productions) {
    for (const symbol of prod.right) {
      if (!nonTerminalSet.has(symbol) && !terminals.includes(symbol)) {
        terminals.push(symbol);
      }
    }
  }

  const startSymbol = nonTerminalSet.has(currentStartSymbol)
    ? currentStartSymbol
    : (nonTerminals[0] ?? '');

  return {
    nonTerminals,
    terminals,
    startSymbol,
    productions,
    syntaxErrors,
  };
}

function isRightLinearProduction(
  production: Production,
  nonTerminals: Set<string>,
  terminals: Set<string>
): boolean {
  const { right } = production;
  if (right.length === 0) {
    return true;
  }

  for (let i = 0; i < right.length - 1; i += 1) {
    if (!terminals.has(right[i])) {
      return false;
    }
  }

  const last = right[right.length - 1];
  return terminals.has(last) || nonTerminals.has(last);
}

function isLeftLinearProduction(
  production: Production,
  nonTerminals: Set<string>,
  terminals: Set<string>
): boolean {
  const { right } = production;
  if (right.length === 0) {
    return true;
  }

  const first = right[0];
  if (!terminals.has(first) && !nonTerminals.has(first)) {
    return false;
  }

  for (let i = 1; i < right.length; i += 1) {
    if (!terminals.has(right[i])) {
      return false;
    }
  }

  return true;
}

export function validateAndClassifyGrammar(
  definition: GrammarDefinition,
  extraSyntaxErrors: string[] = []
): GrammarValidationResult {
  const errors: string[] = [...extraSyntaxErrors];
  const warnings: string[] = [];

  const nonTerminals = definition.nonTerminals
    .map((s) => s.trim())
    .filter(Boolean);
  const terminals = definition.terminals
    .map((s) => s.trim())
    .filter(Boolean);
  const startSymbol = definition.startSymbol.trim();

  const nonTerminalSet = new Set(nonTerminals);
  const terminalSet = new Set(terminals);

  if (nonTerminals.length === 0) {
    errors.push('Debes declarar al menos un símbolo no terminal (V).');
  }

  if (terminals.length === 0) {
    warnings.push(
      'El conjunto de terminales (Σ) está vacío; la gramática solo podrá derivar ε.'
    );
  }

  const overlap = nonTerminals.filter((symbol) => terminalSet.has(symbol));
  if (overlap.length > 0) {
    errors.push(
      `V ∩ Σ debe ser vacío. Símbolos repetidos en ambos conjuntos: ${Array.from(
        new Set(overlap)
      ).join(', ')}.`
    );
  }

  if (!startSymbol) {
    errors.push('Debes seleccionar un símbolo inicial (S).');
  } else if (!nonTerminalSet.has(startSymbol)) {
    errors.push(
      `El símbolo inicial "${startSymbol}" debe pertenecer al conjunto de no terminales V.`
    );
  }

  if (definition.productions.length === 0) {
    errors.push('Debes definir al menos una producción en P.');
  }

  const seenRules = new Set<string>();
  const duplicateRules = new Set<string>();

  definition.productions.forEach((production, index) => {
    const left = production.left.trim();
    const ruleLabel = formatProduction(production);

    if (!left) {
      errors.push(`Producción #${index + 1}: el lado izquierdo está vacío.`);
    } else if (!nonTerminalSet.has(left)) {
      errors.push(
        `Producción #${index + 1} (${ruleLabel}): "${left}" no está declarado en V (en gramáticas Tipo 2/3 el lado izquierdo debe ser un único no terminal).`
      );
    }

    for (const symbol of production.right) {
      if (!nonTerminalSet.has(symbol) && !terminalSet.has(symbol)) {
        errors.push(
          `Producción #${index + 1} (${ruleLabel}): el símbolo "${symbol}" no está declarado ni en V ni en Σ.`
        );
      }
    }

    const signature = `${left}->${production.right.join('\u0001')}`;
    if (seenRules.has(signature)) {
      duplicateRules.add(ruleLabel);
    } else {
      seenRules.add(signature);
    }
  });

  if (duplicateRules.size > 0) {
    warnings.push(
      `Producciones duplicadas detectadas: ${Array.from(duplicateRules).join(', ')}.`
    );
  }

  // Símbolos inalcanzables desde S
  const unreachableSymbols: string[] = [];
  if (startSymbol && nonTerminalSet.has(startSymbol)) {
    const reachable = new Set<string>([startSymbol]);
    const queue: string[] = [startSymbol];

    while (queue.length > 0) {
      const current = queue.shift()!;
      for (const prod of definition.productions) {
        if (prod.left.trim() !== current) {
          continue;
        }
        for (const sym of prod.right) {
          if (nonTerminalSet.has(sym) && !reachable.has(sym)) {
            reachable.add(sym);
            queue.push(sym);
          }
        }
      }
    }

    for (const nt of nonTerminalSet) {
      if (!reachable.has(nt)) {
        unreachableSymbols.push(nt);
      }
    }

    if (unreachableSymbols.length > 0) {
      warnings.push(
        `Símbolos no terminales inalcanzables desde ${startSymbol}: ${unreachableSymbols.join(', ')}.`
      );
    }
  }

  // Símbolos improductivos (no derivan ninguna cadena de terminales)
  const unproductiveSymbols: string[] = [];
  if (nonTerminalSet.size > 0 && definition.productions.length > 0) {
    const generating = new Set<string>();
    let changed = true;

    while (changed) {
      changed = false;
      for (const prod of definition.productions) {
        const left = prod.left.trim();
        if (!nonTerminalSet.has(left) || generating.has(left)) {
          continue;
        }
        const canGenerate = prod.right.every(
          (sym) => terminalSet.has(sym) || generating.has(sym)
        );
        if (canGenerate) {
          generating.add(left);
          changed = true;
        }
      }
    }

    for (const nt of nonTerminalSet) {
      if (!generating.has(nt)) {
        unproductiveSymbols.push(nt);
      }
    }

    if (unproductiveSymbols.length > 0) {
      warnings.push(
        `Símbolos improductivos (no derivan cadenas terminales): ${unproductiveSymbols.join(', ')}.`
      );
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

  // Clasificación estructural: Tipo 3 (Regular) vs. Tipo 2 (Libre de Contexto)
  const rightFlags = definition.productions.map((p) =>
    isRightLinearProduction(p, nonTerminalSet, terminalSet)
  );
  const leftFlags = definition.productions.map((p) =>
    isLeftLinearProduction(p, nonTerminalSet, terminalSet)
  );

  const allRightLinear = rightFlags.every(Boolean);
  const allLeftLinear = leftFlags.every(Boolean);

  if (allRightLinear) {
    return {
      isValid: true,
      chomskyType: 'REGULAR',
      regularLinearity: 'RIGHT_LINEAR',
      errors,
      warnings,
      unreachableSymbols,
      unproductiveSymbols,
      nonRegularProductions: [],
    };
  }

  if (allLeftLinear) {
    return {
      isValid: true,
      chomskyType: 'REGULAR',
      regularLinearity: 'LEFT_LINEAR',
      errors,
      warnings,
      unreachableSymbols,
      unproductiveSymbols,
      nonRegularProductions: [],
    };
  }

  const nonRegularProductions: NonRegularProductionDetail[] = [];

  definition.productions.forEach((production, index) => {
    const isRight = rightFlags[index];
    const isLeft = leftFlags[index];

    if (!isRight && !isLeft) {
      const ntCount = production.right.filter((sym) =>
        nonTerminalSet.has(sym)
      ).length;

      const reason =
        ntCount > 1
          ? 'Contiene más de un no terminal en el lado derecho.'
          : 'Coloca un no terminal en el interior de la cadena (no al extremo).';

      nonRegularProductions.push({
        index,
        rule: formatProduction(production),
        reason,
      });
    }
  });

  if (nonRegularProductions.length === 0) {
    // Mezcla de reglas lineales derechas y lineales izquierdas en la misma gramática.
    definition.productions.forEach((production, index) => {
      if (rightFlags[index] !== leftFlags[index]) {
        nonRegularProductions.push({
          index,
          rule: formatProduction(production),
          reason: rightFlags[index]
            ? 'Es lineal derecha, pero la gramática mezcla reglas lineales izquierdas.'
            : 'Es lineal izquierda, pero la gramática mezcla reglas lineales derechas.',
        });
      }
    });
  }

  return {
    isValid: true,
    chomskyType: 'CONTEXT_FREE',
    regularLinearity: null,
    errors,
    warnings,
    unreachableSymbols,
    unproductiveSymbols,
    nonRegularProductions,
  };
}
