import {
  diagnoseString,
  editDistance,
  generateExercise,
  isEpsilonToken,
  tokenizeInput,
  validateAndClassifyGrammar,
  type ClassificationJustificationOption,
  type DiagnosticResult,
  type ExerciseDifficulty,
  type ExerciseMode,
  type Grammar,
  type GrammarType,
  type HaltReason,
  type NonRegularProductionDetail,
  type PDA,
  type RegularLinearity,
} from '@grammalab/formal-engine';
import { ApiError, apiRequest } from '../../api/client';
import {
  OFFICIAL_GRAMMAR_RECORDS,
  grammarToText,
  type GrammarRecord,
  type StoredGrammarDefinition,
} from '../grammars/grammarService';

export interface ExerciseGrammarSummary {
  id: string;
  title: string;
  description: string | null;
  type: GrammarType | null;
  definitionJson: StoredGrammarDefinition;
  isTemplate: boolean;
}

export type ExercisePayloadData =
  | { input: string }
  | { candidates: string[] }
  | { options: GrammarType[]; justifications?: ClassificationJustificationOption[] };

export interface ExerciseRecord {
  id: string;
  grammarId: string;
  mode: ExerciseMode;
  difficulty: ExerciseDifficulty;
  prompt: string;
  payloadJson: ExercisePayloadData;
  isTemplate: boolean;
  createdAt?: string;
  localOnly?: boolean;
  grammar: ExerciseGrammarSummary;
}

export interface EvaluateAnswerPayload {
  accepted?: boolean;
  selectedStrings?: string[];
  chomskyType?: GrammarType;
  justificationId?: string;
  correctedInput?: string;
}

export interface CandidateEvalResult {
  candidate: string;
  accepted: boolean;
  halt: HaltReason;
  summary: string;
}

export interface ExerciseEvaluationDiagnostic {
  mode: ExerciseMode;
  accepted: boolean;
  summary: string;
  details?: string[];
  // MEMBERSHIP (individual) & CORRECTION (spread de DiagnosticResult)
  engine?: DiagnosticResult['engine'];
  input?: string[];
  inputText?: string;
  halt?: HaltReason;
  failureIndex?: number | null;
  failureSymbol?: string | null;
  failureState?: string | null;
  residualStack?: string[];
  minimalCorrection?: DiagnosticResult['minimalCorrection'];
  counterexample?: DiagnosticResult['counterexample'];
  simulation?: DiagnosticResult['simulation'];
  expectedAccepted?: boolean;
  submittedAccepted?: boolean;
  // MEMBERSHIP (múltiple)
  missingValid?: string[];
  falsePositives?: string[];
  expectedValidStrings?: string[];
  primaryFailure?: DiagnosticResult | null;
  candidateResults?: CandidateEvalResult[];
  // CLASSIFICATION
  actualType?: GrammarType;
  regularLinearity?: RegularLinearity | null;
  nonRegularProductions?: NonRegularProductionDetail[];
  typeCorrect?: boolean;
  justificationCorrect?: boolean;
  // CORRECTION
  originalInput?: string;
  editDistance?: number;
  originalFailure?: {
    halt: HaltReason;
    summary: string;
    minimalCorrection: DiagnosticResult['minimalCorrection'];
  };
}

export interface EvaluateExerciseResponse {
  attemptId: string;
  exerciseId: string;
  mode: ExerciseMode;
  isCorrect: boolean;
  diagnostic: ExerciseEvaluationDiagnostic;
  createdAt: string;
}

export interface RecentAttemptRecord {
  id: string;
  exerciseId: string;
  mode: ExerciseMode | null;
  difficulty: ExerciseDifficulty | null;
  prompt: string | null;
  isCorrect: boolean;
  hintsUsed: number;
  createdAt: string;
}

export interface ExerciseProgressSummary {
  identity: 'anonymous' | 'user' | 'guest';
  totalAttempts: number;
  correctAttempts: number;
  accuracy: number;
  currentStreak: number;
  bestStreak: number;
  completedExerciseIds: string[];
  byMode: Record<ExerciseMode, { total: number; correct: number }>;
  byDifficulty: Record<ExerciseDifficulty, { total: number; correct: number }>;
  recentAttempts: RecentAttemptRecord[];
}

export interface ExerciseFilterParams {
  mode?: ExerciseMode;
  difficulty?: ExerciseDifficulty;
  grammarType?: GrammarType;
  grammarId?: string;
}

export interface GenerateExerciseParams {
  mode: ExerciseMode;
  difficulty: ExerciseDifficulty;
  grammarId?: string;
  grammarType?: GrammarType;
  seed?: number;
}

export const MODE_LABELS: Record<ExerciseMode, string> = {
  MEMBERSHIP: 'Pertenencia',
  CLASSIFICATION: 'Clasificación',
  CORRECTION: 'Corrección',
};

export const DIFFICULTY_LABELS: Record<ExerciseDifficulty, string> = {
  BASIC: 'Básico',
  INTERMEDIATE: 'Intermedio',
  CHALLENGE: 'Desafío',
};

const LOCAL_ATTEMPTS_STORAGE_PREFIX = 'grammalab_local_exercise_attempts_v1';
const MAX_LOCAL_ATTEMPTS = 100;

interface StoredLocalAttempt extends RecentAttemptRecord {}

const localExpectedJustificationById = new Map<string, string>();

const SEED_EXPECTED_JUSTIFICATIONS: Record<string, string> = {
  'b0000000-0000-4000-8000-000000000005': 'NESTED_NONTERMINAL',
  'b0000000-0000-4000-8000-000000000006': 'RIGHT_LINEAR',
};

function findOfficialGrammar(id: string): ExerciseGrammarSummary {
  const g =
    OFFICIAL_GRAMMAR_RECORDS.find((item) => item.id === id) ?? OFFICIAL_GRAMMAR_RECORDS[0];
  return {
    id: g.id,
    title: g.title,
    description: g.description,
    type: g.type,
    definitionJson: g.definitionJson,
    isTemplate: g.isTemplate,
  };
}

function withMaskedTypeIfClassification(exercise: ExerciseRecord): ExerciseRecord {
  if (exercise.mode !== 'CLASSIFICATION') return exercise;
  return {
    ...exercise,
    grammar: {
      ...exercise.grammar,
      type: null,
    },
  };
}

export const OFFICIAL_EXERCISES_FALLBACK: ExerciseRecord[] = [
  {
    id: 'b0000000-0000-4000-8000-000000000001',
    grammarId: 'a0000000-0000-4000-8000-000000000001',
    mode: 'MEMBERSHIP',
    difficulty: 'BASIC',
    prompt: '¿La cadena «aab» pertenece a L₁ (cadenas sobre {a, b} que terminan en ab)?',
    payloadJson: { input: 'aab' },
    isTemplate: true,
    grammar: findOfficialGrammar('a0000000-0000-4000-8000-000000000001'),
  },
  {
    id: 'b0000000-0000-4000-8000-000000000002',
    grammarId: 'a0000000-0000-4000-8000-000000000001',
    mode: 'MEMBERSHIP',
    difficulty: 'INTERMEDIATE',
    prompt: 'Selecciona todas las cadenas que pertenecen a L₁ (terminan en ab).',
    payloadJson: { candidates: ['ab', 'aba', 'bab', 'abb', 'bbab'] },
    isTemplate: true,
    grammar: findOfficialGrammar('a0000000-0000-4000-8000-000000000001'),
  },
  {
    id: 'b0000000-0000-4000-8000-000000000003',
    grammarId: 'a0000000-0000-4000-8000-000000000002',
    mode: 'MEMBERSHIP',
    difficulty: 'CHALLENGE',
    prompt: 'Selecciona las cadenas que pertenecen a L₂ = { (ⁿ )ⁿ | n ≥ 0 }.',
    payloadJson: { candidates: ['()()', '(())', '(()))', '((()))', '()'] },
    isTemplate: true,
    grammar: findOfficialGrammar('a0000000-0000-4000-8000-000000000002'),
  },
  {
    id: 'b0000000-0000-4000-8000-000000000004',
    grammarId: 'a0000000-0000-4000-8000-000000000001',
    mode: 'CLASSIFICATION',
    difficulty: 'BASIC',
    prompt: 'Clasifica la gramática según la Jerarquía de Chomsky.',
    payloadJson: { options: ['REGULAR', 'CONTEXT_FREE'] },
    isTemplate: true,
    grammar: {
      ...findOfficialGrammar('a0000000-0000-4000-8000-000000000001'),
      type: null,
    },
  },
  {
    id: 'b0000000-0000-4000-8000-000000000005',
    grammarId: 'a0000000-0000-4000-8000-000000000002',
    mode: 'CLASSIFICATION',
    difficulty: 'INTERMEDIATE',
    prompt: 'Clasifica la gramática y elige la justificación estructural correcta.',
    payloadJson: {
      options: ['REGULAR', 'CONTEXT_FREE'],
      justifications: [
        {
          id: 'RIGHT_LINEAR',
          text: 'Todas las producciones son de la forma A → aB o A → a (lineal derecha).',
        },
        {
          id: 'NESTED_NONTERMINAL',
          text: 'La producción S → (S) deja un no terminal entre dos terminales, así que no es lineal.',
        },
        {
          id: 'NO_EMPTY_RULES',
          text: 'Ninguna producción genera la cadena vacía.',
        },
      ],
    },
    isTemplate: true,
    grammar: {
      ...findOfficialGrammar('a0000000-0000-4000-8000-000000000002'),
      type: null,
    },
  },
  {
    id: 'b0000000-0000-4000-8000-000000000006',
    grammarId: 'a0000000-0000-4000-8000-000000000004',
    mode: 'CLASSIFICATION',
    difficulty: 'CHALLENGE',
    prompt: 'Esta gramática de identificadores parece compleja. Clasifícala y justifica.',
    payloadJson: {
      options: ['REGULAR', 'CONTEXT_FREE'],
      justifications: [
        {
          id: 'RIGHT_LINEAR',
          text: 'Cada producción tiene un terminal seguido, a lo más, de un no terminal (lineal derecha).',
        },
        {
          id: 'NESTED_NONTERMINAL',
          text: 'Hay un no terminal entre dos terminales.',
        },
        {
          id: 'NEEDS_STACK',
          text: 'Reconocerlo exige contar con una pila.',
        },
      ],
    },
    isTemplate: true,
    grammar: {
      ...findOfficialGrammar('a0000000-0000-4000-8000-000000000004'),
      type: null,
    },
  },
  {
    id: 'b0000000-0000-4000-8000-000000000007',
    grammarId: 'a0000000-0000-4000-8000-000000000001',
    mode: 'CORRECTION',
    difficulty: 'BASIC',
    prompt: 'La cadena «aba» no pertenece a L₁. Corrígela con el menor cambio posible.',
    payloadJson: { input: 'aba' },
    isTemplate: true,
    grammar: findOfficialGrammar('a0000000-0000-4000-8000-000000000001'),
  },
  {
    id: 'b0000000-0000-4000-8000-000000000008',
    grammarId: 'a0000000-0000-4000-8000-000000000002',
    mode: 'CORRECTION',
    difficulty: 'INTERMEDIATE',
    prompt: 'La cadena «(()» no pertenece a L₂. Corrígela con el menor cambio posible.',
    payloadJson: { input: '(()' },
    isTemplate: true,
    grammar: findOfficialGrammar('a0000000-0000-4000-8000-000000000002'),
  },
  {
    id: 'b0000000-0000-4000-8000-000000000009',
    grammarId: 'a0000000-0000-4000-8000-000000000003',
    mode: 'CORRECTION',
    difficulty: 'CHALLENGE',
    prompt: 'La cadena «aabbb» no pertenece a aⁿbⁿ. Corrígela con el menor cambio posible.',
    payloadJson: { input: 'aabbb' },
    isTemplate: true,
    grammar: findOfficialGrammar('a0000000-0000-4000-8000-000000000003'),
  },
];

export function maskGrammarTitleForClassification(title: string): string {
  const cleaned = title
    .replace(/\((regular|libre de contexto|tipo\s*[23])\)/gi, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
  return cleaned.length > 0 ? cleaned : 'Gramática por clasificar';
}

export function formatProductionsPretty(grammar: Grammar): string {
  return grammarToText(grammar).replace(/->/g, '→');
}

export function normalizeCorrectionInput(raw: string): string {
  if (isEpsilonToken(raw)) return '';
  return raw.trim();
}

export function extractDiagnosticResult(
  diagnostic: ExerciseEvaluationDiagnostic | null | undefined,
): DiagnosticResult | null {
  if (!diagnostic) return null;
  if (diagnostic.primaryFailure) {
    return diagnostic.primaryFailure;
  }
  if (
    diagnostic.engine &&
    diagnostic.halt &&
    diagnostic.simulation &&
    Array.isArray(diagnostic.input)
  ) {
    return {
      engine: diagnostic.engine,
      input: diagnostic.input,
      inputText: diagnostic.inputText ?? diagnostic.input.join(''),
      accepted: diagnostic.accepted,
      halt: diagnostic.halt,
      failureIndex: diagnostic.failureIndex ?? null,
      failureSymbol: diagnostic.failureSymbol ?? null,
      failureState: diagnostic.failureState ?? null,
      residualStack: diagnostic.residualStack,
      summary: diagnostic.summary,
      details: diagnostic.details ?? [],
      minimalCorrection: diagnostic.minimalCorrection ?? null,
      counterexample: diagnostic.counterexample ?? null,
      simulation: diagnostic.simulation,
    };
  }
  return null;
}

export function filterExerciseList(
  exercises: ExerciseRecord[],
  filters: ExerciseFilterParams,
): ExerciseRecord[] {
  return exercises.filter((ex) => {
    if (filters.mode && ex.mode !== filters.mode) return false;
    if (filters.difficulty && ex.difficulty !== filters.difficulty) return false;
    if (filters.grammarId && ex.grammarId !== filters.grammarId) return false;
    if (filters.grammarType && ex.grammar.type !== filters.grammarType) return false;
    return true;
  });
}

function buildEmptyProgress(identity: ExerciseProgressSummary['identity']): ExerciseProgressSummary {
  return {
    identity,
    totalAttempts: 0,
    correctAttempts: 0,
    accuracy: 0,
    currentStreak: 0,
    bestStreak: 0,
    completedExerciseIds: [],
    byMode: {
      MEMBERSHIP: { total: 0, correct: 0 },
      CLASSIFICATION: { total: 0, correct: 0 },
      CORRECTION: { total: 0, correct: 0 },
    },
    byDifficulty: {
      BASIC: { total: 0, correct: 0 },
      INTERMEDIATE: { total: 0, correct: 0 },
      CHALLENGE: { total: 0, correct: 0 },
    },
    recentAttempts: [],
  };
}

function storageKeyForSession(sessionKey: string): string {
  return `${LOCAL_ATTEMPTS_STORAGE_PREFIX}:${sessionKey}`;
}

function readLocalAttempts(sessionKey: string): StoredLocalAttempt[] {
  try {
    const raw = localStorage.getItem(storageKeyForSession(sessionKey));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as StoredLocalAttempt[]) : [];
  } catch {
    return [];
  }
}

export function computeProgressFromAttempts(
  attempts: StoredLocalAttempt[],
  identity: ExerciseProgressSummary['identity'],
): ExerciseProgressSummary {
  const summary = buildEmptyProgress(identity);
  if (attempts.length === 0) return summary;

  const sorted = [...attempts].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
  );

  let correctAttempts = 0;
  const completedSet = new Set<string>();

  for (const attempt of sorted) {
    if (attempt.isCorrect) {
      correctAttempts += 1;
      completedSet.add(attempt.exerciseId);
    }
    if (attempt.mode) {
      summary.byMode[attempt.mode].total += 1;
      if (attempt.isCorrect) summary.byMode[attempt.mode].correct += 1;
    }
    if (attempt.difficulty) {
      summary.byDifficulty[attempt.difficulty].total += 1;
      if (attempt.isCorrect) summary.byDifficulty[attempt.difficulty].correct += 1;
    }
  }

  let currentStreak = 0;
  for (const attempt of sorted) {
    if (attempt.isCorrect) currentStreak += 1;
    else break;
  }

  let bestStreak = 0;
  let running = 0;
  for (let i = sorted.length - 1; i >= 0; i -= 1) {
    if (sorted[i].isCorrect) {
      running += 1;
      if (running > bestStreak) bestStreak = running;
    } else {
      running = 0;
    }
  }

  summary.totalAttempts = sorted.length;
  summary.correctAttempts = correctAttempts;
  summary.accuracy = Math.round((correctAttempts / sorted.length) * 1000) / 10;
  summary.currentStreak = currentStreak;
  summary.bestStreak = bestStreak;
  summary.completedExerciseIds = [...completedSet];
  summary.recentAttempts = sorted.slice(0, 20);
  return summary;
}

export function loadLocalProgress(sessionKey: string): ExerciseProgressSummary {
  return computeProgressFromAttempts(readLocalAttempts(sessionKey), 'guest');
}

export function recordLocalAttempt(
  sessionKey: string,
  exercise: ExerciseRecord,
  isCorrect: boolean,
  hintsUsed: number,
  attemptId?: string,
): ExerciseProgressSummary {
  const current = readLocalAttempts(sessionKey);
  const nextItem: StoredLocalAttempt = {
    id: attemptId || `local-att-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    exerciseId: exercise.id,
    mode: exercise.mode,
    difficulty: exercise.difficulty,
    prompt: exercise.prompt,
    isCorrect,
    hintsUsed,
    createdAt: new Date().toISOString(),
  };
  // simplificacion: historial local en localStorage acotado a los 100 intentos más recientes; al iniciar sesión se persiste todo en PostgreSQL.
  const updated = [nextItem, ...current].slice(0, MAX_LOCAL_ATTEMPTS);
  try {
    localStorage.setItem(storageKeyForSession(sessionKey), JSON.stringify(updated));
  } catch {
    // Entorno sin almacenamiento local disponible
  }
  return computeProgressFromAttempts(updated, 'guest');
}

function isValidPdaConfig(value: unknown): value is PDA {
  if (!value || typeof value !== 'object') return false;
  const pda = value as Record<string, unknown>;
  return (
    Array.isArray(pda.states) &&
    Array.isArray(pda.inputAlphabet) &&
    Array.isArray(pda.stackAlphabet) &&
    typeof pda.start === 'string' &&
    typeof pda.initialStack === 'string' &&
    Array.isArray(pda.accepting) &&
    (pda.acceptBy === 'FINAL_STATE' || pda.acceptBy === 'EMPTY_STACK') &&
    Array.isArray(pda.transitions)
  );
}

function toFormalGrammar(def: StoredGrammarDefinition): { grammar: Grammar; pda?: PDA } {
  const grammar: Grammar = {
    nonTerminals: [...def.nonTerminals],
    terminals: [...def.terminals],
    startSymbol: def.startSymbol,
    productions: def.productions.map((p) => ({ left: p.left, right: [...p.right] })),
  };
  return {
    grammar,
    pda: isValidPdaConfig(def.pdaConfig) ? def.pdaConfig : undefined,
  };
}

export function evaluateExerciseLocally(
  exercise: ExerciseRecord,
  answer: EvaluateAnswerPayload,
): EvaluateExerciseResponse {
  const { grammar, pda } = toFormalGrammar(exercise.grammar.definitionJson);
  const payload = exercise.payloadJson as Record<string, unknown>;

  if (exercise.mode === 'MEMBERSHIP') {
    if (typeof payload.input === 'string') {
      const diag = diagnoseString(grammar, payload.input, { pda });
      const isCorrect = Boolean(answer.accepted) === diag.accepted;
      return {
        attemptId: `local-${Date.now()}`,
        exerciseId: exercise.id,
        mode: exercise.mode,
        isCorrect,
        diagnostic: {
          ...diag,
          mode: 'MEMBERSHIP',
          expectedAccepted: diag.accepted,
          submittedAccepted: Boolean(answer.accepted),
          summary: isCorrect ? `¡Correcto! ${diag.summary}` : `Incorrecto. ${diag.summary}`,
        },
        createdAt: new Date().toISOString(),
      };
    }

    const candidates = Array.isArray(payload.candidates)
      ? payload.candidates.filter((c): c is string => typeof c === 'string')
      : [];
    const selected = answer.selectedStrings ?? [];
    const candidateDiags = candidates.map((candidate) => {
      const diagnostic = diagnoseString(grammar, candidate, { pda });
      return { candidate, accepted: diagnostic.accepted, diagnostic };
    });
    const validSet = new Set(candidateDiags.filter((c) => c.accepted).map((c) => c.candidate));
    const selectedSet = new Set(selected);
    const missingValid = [...validSet].filter((c) => !selectedSet.has(c));
    const falsePositives = [...selectedSet].filter((c) => !validSet.has(c));
    const isCorrect = missingValid.length === 0 && falsePositives.length === 0;
    const primaryFailure =
      candidateDiags.find((c) => !c.accepted && selectedSet.has(c.candidate))?.diagnostic ?? null;

    const details: string[] = [];
    if (falsePositives.length > 0) {
      details.push(
        `Seleccionaste cadena(s) que no pertenecen al lenguaje: ${falsePositives
          .map((s) => `"${s || 'ε'}"`)
          .join(', ')}.`,
      );
    }
    if (missingValid.length > 0) {
      details.push(
        `Te faltó seleccionar cadena(s) válida(s): ${missingValid
          .map((s) => `"${s || 'ε'}"`)
          .join(', ')}.`,
      );
    }
    if (primaryFailure) {
      details.push(primaryFailure.summary);
    }

    return {
      attemptId: `local-${Date.now()}`,
      exerciseId: exercise.id,
      mode: exercise.mode,
      isCorrect,
      diagnostic: {
        mode: 'MEMBERSHIP',
        accepted: isCorrect,
        summary: isCorrect
          ? `¡Correcto! Seleccionaste exactamente las ${validSet.size} cadena(s) válida(s) del conjunto.`
          : `Tu selección no coincide con el conjunto exacto (${missingValid.length} faltante(s), ${falsePositives.length} incorrecta(s)).`,
        details,
        missingValid,
        falsePositives,
        expectedValidStrings: [...validSet],
        primaryFailure,
        candidateResults: candidateDiags.map((c) => ({
          candidate: c.candidate,
          accepted: c.accepted,
          halt: c.diagnostic.halt,
          summary: c.diagnostic.summary,
        })),
      },
      createdAt: new Date().toISOString(),
    };
  }

  if (exercise.mode === 'CLASSIFICATION') {
    const validation = validateAndClassifyGrammar(grammar);
    const actualType = validation.chomskyType ?? 'CONTEXT_FREE';
    const typeCorrect = answer.chomskyType === actualType;
    const expectedJust =
      localExpectedJustificationById.get(exercise.id) ??
      SEED_EXPECTED_JUSTIFICATIONS[exercise.id];
    const hasJustifications = Array.isArray(payload.justifications) && Boolean(expectedJust);
    const justificationCorrect = hasJustifications
      ? answer.justificationId === expectedJust
      : true;
    const isCorrect = typeCorrect && justificationCorrect;

    const details: string[] = [];
    if (actualType === 'REGULAR') {
      const form =
        validation.regularLinearity === 'LEFT_LINEAR' ? 'lineal izquierda' : 'lineal derecha';
      details.push(
        `La gramática es Tipo 3 (Regular, forma ${form}) y puede reconocerse mediante un AFD.`,
      );
    } else {
      details.push('La gramática es Tipo 2 (Libre de Contexto) y requiere un PDA o análisis CYK.');
      for (const nonReg of validation.nonRegularProductions) {
        details.push(`Regla que rompe regularidad: ${nonReg.rule} — ${nonReg.reason}`);
      }
    }
    if (hasJustifications && !justificationCorrect) {
      details.push(
        'La justificación estructural seleccionada no corresponde a la forma de las producciones.',
      );
    }

    return {
      attemptId: `local-${Date.now()}`,
      exerciseId: exercise.id,
      mode: exercise.mode,
      isCorrect,
      diagnostic: {
        mode: 'CLASSIFICATION',
        accepted: isCorrect,
        actualType,
        regularLinearity: validation.regularLinearity,
        nonRegularProductions: validation.nonRegularProductions,
        typeCorrect,
        justificationCorrect,
        summary: isCorrect
          ? `¡Correcto! La gramática pertenece a ${actualType === 'REGULAR' ? 'Tipo 3 (Regular)' : 'Tipo 2 (Libre de Contexto)'}.`
          : !typeCorrect
            ? `Incorrecto. La gramática es ${actualType === 'REGULAR' ? 'Tipo 3 (Regular)' : 'Tipo 2 (Libre de Contexto)'}, no ${answer.chomskyType === 'REGULAR' ? 'Tipo 3 (Regular)' : 'Tipo 2 (Libre de Contexto)'}.`
            : 'Clasificaste bien el tipo de Chomsky, pero la justificación estructural es incorrecta.',
        details,
      },
      createdAt: new Date().toISOString(),
    };
  }

  // CORRECTION
  const originalInput = typeof payload.input === 'string' ? payload.input : '';
  const corrected = normalizeCorrectionInput(answer.correctedInput ?? '');
  const originalDiag = diagnoseString(grammar, originalInput, { pda });
  const userDiag = diagnoseString(grammar, corrected, { pda });
  const originalSymbols = tokenizeInput(originalInput, grammar.terminals).symbols;
  const distance = editDistance(originalSymbols, userDiag.input);

  if (userDiag.accepted) {
    const details = [...userDiag.details];
    const minDist = originalDiag.minimalCorrection?.distance;
    if (minDist !== undefined && distance > minDist && originalDiag.minimalCorrection) {
      details.push(
        `Tu corrección tiene distancia de edición ${distance}; también existe una corrección aún más corta (${minDist} cambio(s)): "${originalDiag.minimalCorrection.text || 'ε'}".`,
      );
    }
    return {
      attemptId: `local-${Date.now()}`,
      exerciseId: exercise.id,
      mode: exercise.mode,
      isCorrect: true,
      diagnostic: {
        ...userDiag,
        mode: 'CORRECTION',
        originalInput,
        editDistance: distance,
        summary: `¡Correcto! La cadena "${corrected || 'ε'}" es válida en el lenguaje (distancia de edición: ${distance}).`,
        details,
      },
      createdAt: new Date().toISOString(),
    };
  }

  return {
    attemptId: `local-${Date.now()}`,
    exerciseId: exercise.id,
    mode: exercise.mode,
    isCorrect: false,
    diagnostic: {
      ...userDiag,
      mode: 'CORRECTION',
      originalInput,
      editDistance: distance,
      summary: `La cadena "${corrected || 'ε'}" aún no pertenece al lenguaje. ${userDiag.summary}`,
      originalFailure: {
        halt: originalDiag.halt,
        summary: originalDiag.summary,
        minimalCorrection: originalDiag.minimalCorrection,
      },
    },
    createdAt: new Date().toISOString(),
  };
}

export function generateExerciseLocally(
  params: GenerateExerciseParams,
  availableGrammars: GrammarRecord[] = OFFICIAL_GRAMMAR_RECORDS,
): ExerciseRecord {
  const seed = params.seed ?? (Date.now() % 1_000_000);
  const pool = availableGrammars.filter((g) => {
    if (params.grammarId) return g.id === params.grammarId;
    if (params.grammarType) return g.type === params.grammarType;
    return true;
  });
  const chosenRecord =
    pool.length > 0
      ? pool[Math.abs(seed) % pool.length]
      : OFFICIAL_GRAMMAR_RECORDS[Math.abs(seed) % OFFICIAL_GRAMMAR_RECORDS.length];

  const { grammar, pda } = toFormalGrammar(chosenRecord.definitionJson);
  const generated = generateExercise(grammar, {
    mode: params.mode,
    difficulty: params.difficulty,
    seed,
    pda,
    grammarTitle: chosenRecord.title,
  });

  const localId = `local-ex-${Date.now()}-${Math.abs(seed)}`;
  const expected = generated.expectedJson as { justificationId?: string };
  if (typeof expected.justificationId === 'string') {
    localExpectedJustificationById.set(localId, expected.justificationId);
  }

  return withMaskedTypeIfClassification({
    id: localId,
    grammarId: chosenRecord.id,
    mode: params.mode,
    difficulty: params.difficulty,
    prompt: generated.prompt,
    payloadJson: generated.payloadJson,
    isTemplate: false,
    localOnly: true,
    createdAt: new Date().toISOString(),
    grammar: {
      id: chosenRecord.id,
      title: chosenRecord.title,
      description: chosenRecord.description,
      type: chosenRecord.type,
      definitionJson: chosenRecord.definitionJson,
      isTemplate: chosenRecord.isTemplate,
    },
  });
}

export async function fetchExercises(
  filters: ExerciseFilterParams = {},
): Promise<{ exercises: ExerciseRecord[]; offlineFallback: boolean }> {
  const query = new URLSearchParams();
  if (filters.mode) query.set('mode', filters.mode);
  if (filters.difficulty) query.set('difficulty', filters.difficulty);
  if (filters.grammarType) query.set('grammarType', filters.grammarType);
  if (filters.grammarId) query.set('grammarId', filters.grammarId);
  const qs = query.toString();

  try {
    const list = await apiRequest<ExerciseRecord[]>(`/exercises${qs ? `?${qs}` : ''}`, {
      method: 'GET',
    });
    if (
      list.length === 0 &&
      !filters.mode &&
      !filters.difficulty &&
      !filters.grammarType &&
      !filters.grammarId
    ) {
      return {
        exercises: OFFICIAL_EXERCISES_FALLBACK.map((ex) =>
          withMaskedTypeIfClassification({ ...ex, localOnly: true }),
        ),
        offlineFallback: true,
      };
    }
    return {
      exercises: list.map(withMaskedTypeIfClassification),
      offlineFallback: false,
    };
  } catch (err) {
    if (err instanceof ApiError && err.isNetworkError) {
      return {
        exercises: filterExerciseList(OFFICIAL_EXERCISES_FALLBACK, filters).map(
          withMaskedTypeIfClassification,
        ),
        offlineFallback: true,
      };
    }
    throw err;
  }
}

export async function generateExerciseRequest(
  params: GenerateExerciseParams,
  availableGrammars?: GrammarRecord[],
): Promise<{ exercise: ExerciseRecord; offlineFallback: boolean }> {
  try {
    const body: GenerateExerciseParams = {
      mode: params.mode,
      difficulty: params.difficulty,
      ...(params.grammarId ? { grammarId: params.grammarId } : {}),
      ...(params.grammarType ? { grammarType: params.grammarType } : {}),
      ...(params.seed !== undefined ? { seed: params.seed } : {}),
    };
    const created = await apiRequest<ExerciseRecord>('/exercises/generate', {
      method: 'POST',
      body,
    });
    return {
      exercise: withMaskedTypeIfClassification(created),
      offlineFallback: false,
    };
  } catch (err) {
    if (err instanceof ApiError && err.isNetworkError) {
      return {
        exercise: generateExerciseLocally(params, availableGrammars),
        offlineFallback: true,
      };
    }
    throw err;
  }
}

export async function evaluateExerciseRequest(
  exercise: ExerciseRecord,
  answer: EvaluateAnswerPayload,
  hintsUsed: number,
  options: { isAuthenticated: boolean; sessionKey: string },
): Promise<{ result: EvaluateExerciseResponse; offlineFallback: boolean }> {
  // Limpiar respuesta estrictamente al contrato whitelisted del DTO backend.
  const cleanAnswer: EvaluateAnswerPayload = {};
  if (answer.accepted !== undefined) cleanAnswer.accepted = answer.accepted;
  if (answer.selectedStrings !== undefined) cleanAnswer.selectedStrings = answer.selectedStrings;
  if (answer.chomskyType !== undefined) cleanAnswer.chomskyType = answer.chomskyType;
  if (answer.justificationId !== undefined) cleanAnswer.justificationId = answer.justificationId;
  if (answer.correctedInput !== undefined) {
    cleanAnswer.correctedInput = normalizeCorrectionInput(answer.correctedInput);
  }

  if (exercise.localOnly) {
    const localResult = evaluateExerciseLocally(exercise, cleanAnswer);
    recordLocalAttempt(options.sessionKey, exercise, localResult.isCorrect, hintsUsed, localResult.attemptId);
    return { result: localResult, offlineFallback: true };
  }

  try {
    const body: Record<string, unknown> = {
      answer: cleanAnswer,
      hintsUsed,
    };
    if (!options.isAuthenticated && options.sessionKey) {
      body.sessionKey = options.sessionKey;
    }

    const result = await apiRequest<EvaluateExerciseResponse>(
      `/exercises/${exercise.id}/evaluate`,
      {
        method: 'POST',
        body,
      },
    );

    if (!options.isAuthenticated && options.sessionKey) {
      recordLocalAttempt(options.sessionKey, exercise, result.isCorrect, hintsUsed, result.attemptId);
    }

    return { result, offlineFallback: false };
  } catch (err) {
    if (err instanceof ApiError && err.isNetworkError) {
      const localResult = evaluateExerciseLocally(exercise, cleanAnswer);
      recordLocalAttempt(
        options.sessionKey,
        exercise,
        localResult.isCorrect,
        hintsUsed,
        localResult.attemptId,
      );
      return { result: localResult, offlineFallback: true };
    }
    throw err;
  }
}

export async function fetchExerciseProgress(options: {
  isAuthenticated: boolean;
  sessionKey: string;
}): Promise<{ progress: ExerciseProgressSummary; offlineFallback: boolean }> {
  const qs =
    !options.isAuthenticated && options.sessionKey
      ? `?sessionKey=${encodeURIComponent(options.sessionKey)}`
      : '';

  try {
    const progress = await apiRequest<ExerciseProgressSummary>(`/exercises/progress${qs}`, {
      method: 'GET',
    });
    return { progress, offlineFallback: false };
  } catch (err) {
    if (err instanceof ApiError && err.isNetworkError) {
      return {
        progress: loadLocalProgress(options.sessionKey),
        offlineFallback: true,
      };
    }
    throw err;
  }
}
