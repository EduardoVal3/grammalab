import { isEpsilonToken } from '@grammalab/formal-engine';
import { apiRequest } from '../../api/client';
import type {
  GrammarDefinition,
  GrammarJsonExport,
  GrammarRecord,
  GrammarType,
  SaveGrammarInput,
} from './types';

export async function listGrammars(): Promise<GrammarRecord[]> {
  return apiRequest<GrammarRecord[]>('/grammars');
}

export async function createGrammar(
  payload: SaveGrammarInput
): Promise<GrammarRecord> {
  return apiRequest<GrammarRecord>('/grammars', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function updateGrammar(
  id: string,
  payload: SaveGrammarInput
): Promise<GrammarRecord> {
  return apiRequest<GrammarRecord>(`/grammars/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export async function deleteGrammar(id: string): Promise<void> {
  await apiRequest<void>(`/grammars/${id}`, { method: 'DELETE' });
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
