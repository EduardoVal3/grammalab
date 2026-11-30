import { ApiError, apiRequest } from '../../api/client';
import { isEpsilonToken } from './formalEngineStub';
import type {
  GrammarDefinition,
  GrammarJsonExport,
  GrammarRecord,
  GrammarType,
  SaveGrammarInput,
} from './types';

// TODO(integracion): eliminar las plantillas y persistencia local de respaldo
// cuando Subfase 1.4 (seeds) y Subfase 2.2 (/api/grammars/*) estén fusionadas en desarrollo.
const LOCAL_GRAMMARS_KEY = 'grammalab.localGrammars';

export const OFFICIAL_TEMPLATE_GRAMMARS: GrammarRecord[] = [
  {
    id: 'template-l1-ends-ab',
    title: 'L1: Cadenas sobre {a, b} terminadas en "ab"',
    description:
      'Lenguaje regular canónico (Tipo 3). Reconocible mediante un AFD de 3 estados sin memoria auxiliar.',
    type: 'REGULAR',
    isTemplate: true,
    isPublic: true,
    ownerId: null,
    definitionJson: {
      nonTerminals: ['S', 'A'],
      terminals: ['a', 'b'],
      startSymbol: 'S',
      productions: [
        { left: 'S', right: ['a', 'S'] },
        { left: 'S', right: ['b', 'S'] },
        { left: 'S', right: ['a', 'A'] },
        { left: 'A', right: ['b'] },
      ],
    },
  },
  {
    id: 'template-l2-balanced-parens',
    title: 'L2: Paréntesis balanceados {(ⁿ)ⁿ | n ≥ 0}',
    description:
      'Lenguaje libre de contexto canónico (Tipo 2). Requiere pila (PDA) o CYK para contar anidamientos.',
    type: 'CONTEXT_FREE',
    isTemplate: true,
    isPublic: true,
    ownerId: null,
    definitionJson: {
      nonTerminals: ['S'],
      terminals: ['(', ')'],
      startSymbol: 'S',
      productions: [
        { left: 'S', right: ['(', 'S', ')'] },
        { left: 'S', right: [] },
      ],
    },
  },
  {
    id: 'template-anbn',
    title: 'Lenguaje aⁿbⁿ (n ≥ 1)',
    description:
      'Ejemplo clásico Tipo 2 que exige igual número de símbolos "a" seguidos por la misma cantidad de "b".',
    type: 'CONTEXT_FREE',
    isTemplate: true,
    isPublic: true,
    ownerId: null,
    definitionJson: {
      nonTerminals: ['S'],
      terminals: ['a', 'b'],
      startSymbol: 'S',
      productions: [
        { left: 'S', right: ['a', 'S', 'b'] },
        { left: 'S', right: ['a', 'b'] },
      ],
    },
  },
  {
    id: 'template-regular-identifiers',
    title: 'Identificadores regulares simples',
    description:
      'Cadenas que inician con una letra (a, b) seguida de cero o más letras o dígitos (a, b, 0, 1).',
    type: 'REGULAR',
    isTemplate: true,
    isPublic: true,
    ownerId: null,
    definitionJson: {
      nonTerminals: ['S', 'R'],
      terminals: ['a', 'b', '0', '1'],
      startSymbol: 'S',
      productions: [
        { left: 'S', right: ['a', 'R'] },
        { left: 'S', right: ['b', 'R'] },
        { left: 'S', right: ['a'] },
        { left: 'S', right: ['b'] },
        { left: 'R', right: ['a', 'R'] },
        { left: 'R', right: ['b', 'R'] },
        { left: 'R', right: ['0', 'R'] },
        { left: 'R', right: ['1', 'R'] },
        { left: 'R', right: ['a'] },
        { left: 'R', right: ['b'] },
        { left: 'R', right: ['0'] },
        { left: 'R', right: ['1'] },
      ],
    },
  },
  {
    id: 'template-palindromes',
    title: 'Palíndromos sobre {a, b}',
    description:
      'Cadenas que se leen igual de izquierda a derecha y de derecha a izquierda (incluye ε).',
    type: 'CONTEXT_FREE',
    isTemplate: true,
    isPublic: true,
    ownerId: null,
    definitionJson: {
      nonTerminals: ['S'],
      terminals: ['a', 'b'],
      startSymbol: 'S',
      productions: [
        { left: 'S', right: ['a', 'S', 'a'] },
        { left: 'S', right: ['b', 'S', 'b'] },
        { left: 'S', right: ['a'] },
        { left: 'S', right: ['b'] },
        { left: 'S', right: [] },
      ],
    },
  },
];

export interface GrammarServiceListResult {
  grammars: GrammarRecord[];
  source: 'api' | 'local-stub';
}

export interface GrammarServiceMutationResult {
  grammar: GrammarRecord;
  source: 'api' | 'local-stub';
}

function isGrammarEndpointUnavailable(error: unknown): boolean {
  if (error instanceof ApiError) {
    return error.status === 404;
  }
  return true;
}

function readLocalCustomGrammars(): GrammarRecord[] {
  const raw = localStorage.getItem(LOCAL_GRAMMARS_KEY);
  if (!raw) {
    return [];
  }
  try {
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as GrammarRecord[]) : [];
  } catch {
    return [];
  }
}

function writeLocalCustomGrammars(grammars: GrammarRecord[]): void {
  localStorage.setItem(LOCAL_GRAMMARS_KEY, JSON.stringify(grammars));
}

export async function listGrammars(
  currentUserId: string | null
): Promise<GrammarServiceListResult> {
  try {
    const grammars = await apiRequest<GrammarRecord[]>('/grammars');
    return { grammars, source: 'api' };
  } catch (error) {
    if (isGrammarEndpointUnavailable(error)) {
      const localCustom = readLocalCustomGrammars().filter(
        (item) => item.isPublic || (currentUserId && item.ownerId === currentUserId)
      );
      return {
        grammars: [...OFFICIAL_TEMPLATE_GRAMMARS, ...localCustom],
        source: 'local-stub',
      };
    }
    throw error;
  }
}

export async function createGrammar(
  payload: SaveGrammarInput,
  currentUserId: string
): Promise<GrammarServiceMutationResult> {
  try {
    const grammar = await apiRequest<GrammarRecord>('/grammars', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return { grammar, source: 'api' };
  } catch (error) {
    if (isGrammarEndpointUnavailable(error)) {
      const now = new Date().toISOString();
      const newRecord: GrammarRecord = {
        id: crypto.randomUUID(),
        title: payload.title.trim(),
        description: payload.description?.trim() || null,
        type: payload.type,
        definitionJson: payload.definitionJson,
        isTemplate: false,
        isPublic: payload.isPublic,
        ownerId: currentUserId,
        createdAt: now,
        updatedAt: now,
      };
      const existing = readLocalCustomGrammars();
      writeLocalCustomGrammars([newRecord, ...existing]);
      return { grammar: newRecord, source: 'local-stub' };
    }
    throw error;
  }
}

export async function updateGrammar(
  id: string,
  payload: SaveGrammarInput
): Promise<GrammarServiceMutationResult> {
  try {
    const grammar = await apiRequest<GrammarRecord>(`/grammars/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
    return { grammar, source: 'api' };
  } catch (error) {
    if (isGrammarEndpointUnavailable(error)) {
      const existing = readLocalCustomGrammars();
      const index = existing.findIndex((item) => item.id === id);
      if (index === -1) {
        throw new ApiError('No se encontró la gramática a actualizar.', 404);
      }
      if (existing[index].isTemplate) {
        throw new ApiError(
          'Las plantillas oficiales no pueden modificarse.',
          403
        );
      }

      const updated: GrammarRecord = {
        ...existing[index],
        title: payload.title.trim(),
        description: payload.description?.trim() || null,
        type: payload.type,
        definitionJson: payload.definitionJson,
        isPublic: payload.isPublic,
        updatedAt: new Date().toISOString(),
      };

      const next = [...existing];
      next[index] = updated;
      writeLocalCustomGrammars(next);
      return { grammar: updated, source: 'local-stub' };
    }
    throw error;
  }
}

export async function deleteGrammar(
  id: string
): Promise<{ source: 'api' | 'local-stub' }> {
  try {
    await apiRequest<void>(`/grammars/${id}`, { method: 'DELETE' });
    return { source: 'api' };
  } catch (error) {
    if (isGrammarEndpointUnavailable(error)) {
      const existing = readLocalCustomGrammars();
      const target = existing.find((item) => item.id === id);
      if (target?.isTemplate) {
        throw new ApiError('No se pueden eliminar plantillas oficiales.', 403);
      }
      writeLocalCustomGrammars(existing.filter((item) => item.id !== id));
      return { source: 'local-stub' };
    }
    throw error;
  }
}

export function buildGrammarJsonExport(
  title: string,
  description: string,
  type: GrammarType,
  definitionJson: GrammarDefinition
): GrammarJsonExport {
  return {
    title: title.trim() || 'Gramática sin título',
    description: description.trim() || undefined,
    type,
    definitionJson,
  };
}

export function downloadGrammarAsJson(data: GrammarJsonExport): void {
  const safeSlug = data.title
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');

  const filename = `${safeSlug || 'gramatica'}.grammalab.json`;
  const blob = new Blob([JSON.stringify(data, null, 2)], {
    type: 'application/json;charset=utf-8',
  });
  const url = URL.createObjectURL(blob);

  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === 'string');
}

export function parseImportedGrammarJson(rawJson: string): {
  title: string;
  description: string;
  definitionJson: GrammarDefinition;
} {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    throw new Error('El archivo no contiene un JSON válido.');
  }

  if (!parsed || typeof parsed !== 'object') {
    throw new Error('La estructura del JSON debe ser un objeto.');
  }

  const record = parsed as Record<string, unknown>;
  const defCandidate =
    record.definitionJson && typeof record.definitionJson === 'object'
      ? (record.definitionJson as Record<string, unknown>)
      : record;

  if (
    !isStringArray(defCandidate.nonTerminals) ||
    !isStringArray(defCandidate.terminals) ||
    typeof defCandidate.startSymbol !== 'string' ||
    !Array.isArray(defCandidate.productions)
  ) {
    throw new Error(
      'El JSON debe incluir "nonTerminals", "terminals", "startSymbol" y "productions".'
    );
  }

  const productions = defCandidate.productions.map((item, idx) => {
    if (!item || typeof item !== 'object') {
      throw new Error(`La producción en posición ${idx + 1} no es válida.`);
    }
    const prod = item as Record<string, unknown>;
    if (typeof prod.left !== 'string') {
      throw new Error(
        `La producción #${idx + 1} debe tener un campo de texto "left".`
      );
    }

    let right: string[];
    if (isStringArray(prod.right)) {
      right =
        prod.right.length === 1 && isEpsilonToken(prod.right[0])
          ? []
          : prod.right;
    } else if (typeof prod.right === 'string') {
      right = isEpsilonToken(prod.right)
        ? []
        : prod.right.trim().split(/\s+/).filter(Boolean);
    } else {
      throw new Error(
        `La producción #${idx + 1} debe tener "right" como arreglo de símbolos.`
      );
    }

    return { left: prod.left.trim(), right };
  });

  return {
    title:
      typeof record.title === 'string' && record.title.trim()
        ? record.title.trim()
        : 'Gramática importada',
    description:
      typeof record.description === 'string' ? record.description.trim() : '',
    definitionJson: {
      nonTerminals: defCandidate.nonTerminals,
      terminals: defCandidate.terminals,
      startSymbol: defCandidate.startSymbol.trim(),
      productions,
    },
  };
}
