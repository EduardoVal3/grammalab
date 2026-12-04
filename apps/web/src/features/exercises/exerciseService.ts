import type {
  ClassificationJustificationOption,
  DiagnosticResult,
  ExerciseDifficulty,
  ExerciseMode,
  GrammarType,
  NonRegularProductionDetail,
  RegularLinearity,
  SimulationEngine,
} from '@grammalab/formal-engine';
import { apiRequest } from '../../api/client';
import type { StoredGrammarDefinition } from '../grammars/types';

export type {
  ClassificationJustificationOption,
  ExerciseDifficulty,
  ExerciseMode,
  GrammarType,
};

export interface ExerciseGrammarSummary {
  id: string;
  title: string;
  description?: string | null;
  type: GrammarType;
  definitionJson: StoredGrammarDefinition;
  isTemplate: boolean;
}

export interface ExerciseRecord {
  id: string;
  grammarId: string;
  mode: ExerciseMode;
  difficulty: ExerciseDifficulty;
  prompt: string;
  payloadJson: Record<string, unknown>;
  isTemplate: boolean;
  createdAt: string;
  grammar: ExerciseGrammarSummary;
}

export interface ListExercisesFilter {
  mode?: ExerciseMode;
  difficulty?: ExerciseDifficulty;
  grammarType?: GrammarType;
  grammarId?: string;
}

export interface GenerateExercisePayload {
  mode: ExerciseMode;
  difficulty: ExerciseDifficulty;
  grammarType?: GrammarType;
  grammarId?: string;
  seed?: number;
}

export interface EvaluateExerciseAnswer {
  accepted?: boolean;
  selectedStrings?: string[];
  chomskyType?: GrammarType;
  justificationId?: string;
  correctedInput?: string;
}

export interface CandidateEvaluationItem {
  candidate: string;
  accepted: boolean;
  halt: string;
  summary: string;
}

export interface ExerciseDiagnosticPayload {
  mode: ExerciseMode;
  accepted?: boolean;
  summary: string;
  details?: string[];
  // Campos de MEMBERSHIP individual / CORRECTION (extienden DiagnosticResult)
  engine?: SimulationEngine;
  input?: string[];
  inputText?: string;
  halt?: DiagnosticResult['halt'];
  failureIndex?: number | null;
  failureSymbol?: string | null;
  failureState?: string | null;
  residualStack?: string[];
  minimalCorrection?: DiagnosticResult['minimalCorrection'];
  counterexample?: DiagnosticResult['counterexample'];
  simulation?: DiagnosticResult['simulation'];
  expectedAccepted?: boolean;
  submittedAccepted?: boolean;
  // Campos de MEMBERSHIP múltiple
  missingValid?: string[];
  falsePositives?: string[];
  expectedValidStrings?: string[];
  primaryFailure?: DiagnosticResult | null;
  candidateResults?: CandidateEvaluationItem[];
  // Campos de CLASSIFICATION
  actualType?: GrammarType;
  regularLinearity?: RegularLinearity;
  nonRegularProductions?: NonRegularProductionDetail[];
  typeCorrect?: boolean;
  justificationCorrect?: boolean;
  // Campos de CORRECTION
  originalInput?: string;
  editDistance?: number;
  originalFailure?: {
    halt: string;
    summary: string;
    minimalCorrection: DiagnosticResult['minimalCorrection'];
  };
}

export interface EvaluateExerciseResponse {
  attemptId: string;
  exerciseId: string;
  mode: ExerciseMode;
  isCorrect: boolean;
  diagnostic: ExerciseDiagnosticPayload;
  createdAt: string;
}

export interface ProgressBucket {
  total: number;
  correct: number;
}

export interface RecentAttemptItem {
  id: string;
  exerciseId: string;
  mode: ExerciseMode | null;
  difficulty: ExerciseDifficulty | null;
  prompt: string | null;
  isCorrect: boolean;
  hintsUsed: number;
  createdAt: string;
}

export interface ExerciseProgressResponse {
  identity: 'user' | 'guest' | 'anonymous';
  totalAttempts: number;
  correctAttempts: number;
  accuracy: number;
  currentStreak: number;
  bestStreak: number;
  completedExerciseIds: string[];
  byMode: Record<ExerciseMode, ProgressBucket>;
  byDifficulty: Record<ExerciseDifficulty, ProgressBucket>;
  recentAttempts: RecentAttemptItem[];
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export const EXERCISE_MODE_LABELS: Record<ExerciseMode, string> = {
  MEMBERSHIP: 'Pertenencia',
  CLASSIFICATION: 'Clasificación',
  CORRECTION: 'Corrección',
};

export const EXERCISE_DIFFICULTY_LABELS: Record<ExerciseDifficulty, string> = {
  BASIC: 'Básico',
  INTERMEDIATE: 'Intermedio',
  CHALLENGE: 'Reto',
};

const GUEST_ATTEMPTS_PREFIX = 'grammalab.guestAttempts.';
const MAX_LOCAL_GUEST_ATTEMPTS = 100;

function getDefaultStorage(): StorageLike | null {
  try {
    return typeof globalThis.localStorage !== 'undefined'
      ? globalThis.localStorage
      : null;
  } catch {
    return null;
  }
}

export function createEmptyProgress(
  identity: ExerciseProgressResponse['identity'] = 'guest'
): ExerciseProgressResponse {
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

export function isSingleMembershipPayload(
  payload: Record<string, unknown>
): payload is { input: string } {
  return typeof payload.input === 'string';
}

export function getMembershipCandidates(
  payload: Record<string, unknown>
): string[] | null {
  if (!Array.isArray(payload.candidates)) return null;
  return payload.candidates.filter((item): item is string => typeof item === 'string');
}

export function getClassificationJustifications(
  payload: Record<string, unknown>
): ClassificationJustificationOption[] {
  if (!Array.isArray(payload.justifications)) return [];
  return payload.justifications.filter(
    (item): item is ClassificationJustificationOption =>
      Boolean(item) &&
      typeof item === 'object' &&
      typeof (item as { id?: unknown }).id === 'string' &&
      typeof (item as { text?: unknown }).text === 'string'
  );
}

function isFullDiagnosticResult(value: unknown): value is DiagnosticResult {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as Record<string, unknown>;
  return (
    (candidate.engine === 'DFA' ||
      candidate.engine === 'PDA' ||
      candidate.engine === 'CYK') &&
    typeof candidate.halt === 'string' &&
    Array.isArray(candidate.input) &&
    typeof candidate.inputText === 'string' &&
    typeof candidate.summary === 'string' &&
    Boolean(candidate.simulation)
  );
}

export function extractDiagnosticForPanel(
  response: EvaluateExerciseResponse | null | undefined
): DiagnosticResult | null {
  if (!response) return null;
  if (isFullDiagnosticResult(response.diagnostic)) {
    return response.diagnostic;
  }
  if (isFullDiagnosticResult(response.diagnostic.primaryFailure)) {
    return response.diagnostic.primaryFailure;
  }
  return null;
}

export function getExerciseSimulatorTarget(
  exercise: ExerciseRecord,
  lastEvaluation?: EvaluateExerciseResponse | null
): { input: string; engine: SimulationEngine } {
  const defaultEngine: SimulationEngine =
    exercise.grammar.type === 'REGULAR' ? 'DFA' : 'PDA';

  const diag = extractDiagnosticForPanel(lastEvaluation);
  if (diag) {
    return {
      input: diag.inputText,
      engine: diag.engine,
    };
  }

  if (typeof exercise.payloadJson.input === 'string') {
    return { input: exercise.payloadJson.input, engine: defaultEngine };
  }

  const candidates = getMembershipCandidates(exercise.payloadJson);
  if (candidates && candidates.length > 0) {
    return { input: candidates[0], engine: defaultEngine };
  }

  return { input: '', engine: defaultEngine };
}

export async function listExercises(
  filters: ListExercisesFilter = {}
): Promise<ExerciseRecord[]> {
  const params = new URLSearchParams();
  if (filters.mode) params.set('mode', filters.mode);
  if (filters.difficulty) params.set('difficulty', filters.difficulty);
  if (filters.grammarType) params.set('grammarType', filters.grammarType);
  if (filters.grammarId) params.set('grammarId', filters.grammarId);

  const query = params.toString();
  return apiRequest<ExerciseRecord[]>(
    query ? `/exercises?${query}` : '/exercises'
  );
}

export async function generateNewExercise(
  payload: GenerateExercisePayload
): Promise<ExerciseRecord> {
  const body: Record<string, unknown> = {
    mode: payload.mode,
    difficulty: payload.difficulty,
  };
  if (payload.grammarType) body.grammarType = payload.grammarType;
  if (payload.grammarId) body.grammarId = payload.grammarId;
  if (typeof payload.seed === 'number') body.seed = payload.seed;

  return apiRequest<ExerciseRecord>('/exercises/generate', {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

export async function evaluateExercise(
  exerciseId: string,
  answer: EvaluateExerciseAnswer,
  options: { sessionKey?: string; hintsUsed?: number; isAuthenticated?: boolean } = {}
): Promise<EvaluateExerciseResponse> {
  const cleanAnswer: Record<string, unknown> = {};
  if (typeof answer.accepted === 'boolean') cleanAnswer.accepted = answer.accepted;
  if (Array.isArray(answer.selectedStrings)) {
    cleanAnswer.selectedStrings = answer.selectedStrings;
  }
  if (answer.chomskyType) cleanAnswer.chomskyType = answer.chomskyType;
  if (answer.justificationId) cleanAnswer.justificationId = answer.justificationId;
  if (typeof answer.correctedInput === 'string') {
    cleanAnswer.correctedInput = answer.correctedInput;
  }

  const body: Record<string, unknown> = { answer: cleanAnswer };
  if (typeof options.hintsUsed === 'number' && options.hintsUsed >= 0) {
    body.hintsUsed = Math.min(50, Math.floor(options.hintsUsed));
  }

  const headers: Record<string, string> = {};
  if (!options.isAuthenticated && options.sessionKey) {
    body.sessionKey = options.sessionKey;
    headers['x-session-key'] = options.sessionKey;
  }

  return apiRequest<EvaluateExerciseResponse>(
    `/exercises/${encodeURIComponent(exerciseId)}/evaluate`,
    {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
    }
  );
}

export async function fetchExerciseProgress(
  options: { sessionKey?: string; isAuthenticated?: boolean } = {}
): Promise<ExerciseProgressResponse> {
  const headers: Record<string, string> = {};
  const params = new URLSearchParams();

  if (!options.isAuthenticated && options.sessionKey) {
    params.set('sessionKey', options.sessionKey);
    headers['x-session-key'] = options.sessionKey;
  }

  const query = params.toString();
  return apiRequest<ExerciseProgressResponse>(
    query ? `/exercises/progress?${query}` : '/exercises/progress',
    { headers }
  );
}

export function buildProgressFromAttempts(
  attempts: RecentAttemptItem[],
  identity: ExerciseProgressResponse['identity'] = 'guest'
): ExerciseProgressResponse {
  const progress = createEmptyProgress(identity);
  if (attempts.length === 0) return progress;

  // Ordenar del más reciente al más antiguo (mismo criterio que ExercisesService.getProgress).
  const sorted = [...attempts].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );

  let correctAttempts = 0;
  const completedSet = new Set<string>();

  for (const attempt of sorted) {
    if (attempt.isCorrect) {
      correctAttempts += 1;
      completedSet.add(attempt.exerciseId);
    }
    if (attempt.mode && progress.byMode[attempt.mode]) {
      progress.byMode[attempt.mode].total += 1;
      if (attempt.isCorrect) progress.byMode[attempt.mode].correct += 1;
    }
    if (attempt.difficulty && progress.byDifficulty[attempt.difficulty]) {
      progress.byDifficulty[attempt.difficulty].total += 1;
      if (attempt.isCorrect) {
        progress.byDifficulty[attempt.difficulty].correct += 1;
      }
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

  const totalAttempts = sorted.length;
  progress.totalAttempts = totalAttempts;
  progress.correctAttempts = correctAttempts;
  progress.accuracy =
    totalAttempts === 0
      ? 0
      : Math.round((correctAttempts / totalAttempts) * 1000) / 10;
  progress.currentStreak = currentStreak;
  progress.bestStreak = bestStreak;
  progress.completedExerciseIds = [...completedSet];
  progress.recentAttempts = sorted.slice(0, 20);

  return progress;
}

export function loadLocalGuestAttempts(
  sessionKey: string,
  storage: StorageLike | null = getDefaultStorage()
): RecentAttemptItem[] {
  if (!storage || !sessionKey) return [];
  try {
    const raw = storage.getItem(`${GUEST_ATTEMPTS_PREFIX}${sessionKey}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is RecentAttemptItem =>
        Boolean(item) &&
        typeof item === 'object' &&
        typeof (item as { id?: unknown }).id === 'string' &&
        typeof (item as { exerciseId?: unknown }).exerciseId === 'string' &&
        typeof (item as { isCorrect?: unknown }).isCorrect === 'boolean'
    );
  } catch {
    return [];
  }
}

export function loadLocalGuestProgress(
  sessionKey: string,
  storage: StorageLike | null = getDefaultStorage()
): ExerciseProgressResponse {
  return buildProgressFromAttempts(
    loadLocalGuestAttempts(sessionKey, storage),
    'guest'
  );
}

export function recordLocalGuestAttempt(
  sessionKey: string,
  attempt: RecentAttemptItem,
  storage: StorageLike | null = getDefaultStorage()
): ExerciseProgressResponse {
  const existing = loadLocalGuestAttempts(sessionKey, storage);
  const next = [
    attempt,
    ...existing.filter((item) => item.id !== attempt.id),
  ].slice(0, MAX_LOCAL_GUEST_ATTEMPTS);

  if (storage && sessionKey) {
    try {
      storage.setItem(
        `${GUEST_ATTEMPTS_PREFIX}${sessionKey}`,
        JSON.stringify(next)
      );
    } catch {
      // Cuota localStorage llena o bloqueada.
    }
  }

  return buildProgressFromAttempts(next, 'guest');
}

export function resolveEffectiveProgress(
  serverProgress: ExerciseProgressResponse | null,
  localGuestProgress: ExerciseProgressResponse,
  isAuthenticated: boolean
): { progress: ExerciseProgressResponse; source: 'server' | 'local' } {
  if (isAuthenticated) {
    return {
      progress: serverProgress ?? createEmptyProgress('user'),
      source: 'server',
    };
  }

  if (
    serverProgress &&
    (serverProgress.totalAttempts > 0 || localGuestProgress.totalAttempts === 0)
  ) {
    return { progress: serverProgress, source: 'server' };
  }

  if (localGuestProgress.totalAttempts > 0) {
    return { progress: localGuestProgress, source: 'local' };
  }

  return {
    progress: serverProgress ?? createEmptyProgress('guest'),
    source: serverProgress ? 'server' : 'local',
  };
}
