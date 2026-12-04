import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  diagnoseString,
  editDistance,
  generateExercise,
  tokenizeInput,
  validateAndClassifyGrammar,
} from '@grammalab/formal-engine';
import type {
  DiagnosticResult,
  Grammar as FormalGrammar,
  PDA,
} from '@grammalab/formal-engine';
import { ExerciseDifficulty, ExerciseMode, Prisma } from '@prisma/client';
import type { AuthUser } from '../auth/jwt-auth.guard';
import { PrismaService } from '../prisma/prisma.service';
import {
  EvaluateExerciseDto,
  GenerateExerciseDto,
  ListExercisesQueryDto,
} from './dto/exercise.dto';

type StoredDefinition = FormalGrammar & { pdaConfig?: unknown };

const PUBLIC_EXERCISE_SELECT = {
  id: true,
  grammarId: true,
  mode: true,
  difficulty: true,
  prompt: true,
  payloadJson: true,
  isTemplate: true,
  createdAt: true,
  grammar: {
    select: {
      id: true,
      title: true,
      description: true,
      type: true,
      definitionJson: true,
      isTemplate: true,
    },
  },
} as const;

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

function extractFormalGrammar(definitionJson: unknown): {
  grammar: FormalGrammar;
  pda?: PDA;
} {
  const def = definitionJson as StoredDefinition;
  const grammar: FormalGrammar = {
    nonTerminals: def.nonTerminals,
    terminals: def.terminals,
    startSymbol: def.startSymbol,
    productions: def.productions.map((p) => ({ left: p.left, right: [...p.right] })),
  };
  return {
    grammar,
    pda: isValidPdaConfig(def.pdaConfig) ? def.pdaConfig : undefined,
  };
}

function maskClassificationGrammarType<
  G extends { type: unknown },
  T extends { mode: ExerciseMode; grammar: G },
>(exercise: T) {
  return {
    ...exercise,
    grammar: {
      ...exercise.grammar,
      type: exercise.mode === ExerciseMode.CLASSIFICATION ? null : exercise.grammar.type,
    },
  };
}

@Injectable()
export class ExercisesService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(query: ListExercisesQueryDto, user?: AuthUser) {
    const exercises = await this.prisma.exercise.findMany({
      where: {
        ...(query.mode ? { mode: query.mode } : {}),
        ...(query.difficulty ? { difficulty: query.difficulty } : {}),
        ...(query.grammarId ? { grammarId: query.grammarId } : {}),
        grammar: {
          OR: user
            ? [{ isTemplate: true }, { isPublic: true }, { ownerId: user.sub }]
            : [{ isTemplate: true }, { isPublic: true }],
          ...(query.grammarType ? { type: query.grammarType } : {}),
        },
      },
      select: PUBLIC_EXERCISE_SELECT,
      orderBy: [{ isTemplate: 'desc' }, { difficulty: 'asc' }, { createdAt: 'desc' }],
    });
    return exercises.map(maskClassificationGrammarType);
  }

  async findOne(id: string, user?: AuthUser) {
    const exercise = await this.prisma.exercise.findUnique({
      where: { id },
      select: {
        ...PUBLIC_EXERCISE_SELECT,
        grammar: {
          select: {
            ...PUBLIC_EXERCISE_SELECT.grammar.select,
            isPublic: true,
            ownerId: true,
          },
        },
      },
    });
    if (!exercise) {
      throw new NotFoundException('El ejercicio solicitado no existe.');
    }
    if (
      !exercise.grammar.isTemplate &&
      !exercise.grammar.isPublic &&
      exercise.grammar.ownerId !== user?.sub
    ) {
      throw new ForbiddenException('No tienes permiso para acceder a este ejercicio privado.');
    }
    const { isPublic: _isPublic, ownerId: _ownerId, ...publicGrammar } = exercise.grammar;
    return maskClassificationGrammarType({
      ...exercise,
      grammar: publicGrammar,
    });
  }

  async generate(dto: GenerateExerciseDto, user?: AuthUser) {
    const seed = dto.seed ?? (Date.now() % 1_000_000);
    const grammarRecord = await this.resolveGrammarForGeneration(dto, seed, user);
    const { grammar, pda } = extractFormalGrammar(grammarRecord.definitionJson);

    let generated;
    try {
      generated = generateExercise(grammar, {
        mode: dto.mode,
        difficulty: dto.difficulty,
        seed,
        pda,
        grammarTitle: grammarRecord.title,
      });
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : 'No se pudo generar un ejercicio válido para esta gramática.';
      throw new BadRequestException(message);
    }

    const created = await this.prisma.exercise.create({
      data: {
        grammarId: grammarRecord.id,
        mode: dto.mode,
        difficulty: dto.difficulty,
        prompt: generated.prompt,
        payloadJson: generated.payloadJson as unknown as Prisma.InputJsonValue,
        expectedJson: generated.expectedJson as unknown as Prisma.InputJsonValue,
        isTemplate: false,
      },
      select: PUBLIC_EXERCISE_SELECT,
    });
    return maskClassificationGrammarType(created);
  }

  async evaluate(
    id: string,
    dto: EvaluateExerciseDto,
    user?: AuthUser,
    headerSessionKey?: string,
  ) {
    const exercise = await this.prisma.exercise.findUnique({
      where: { id },
      include: { grammar: true },
    });
    if (!exercise) {
      throw new NotFoundException('El ejercicio solicitado no existe.');
    }
    if (
      !exercise.grammar.isTemplate &&
      !exercise.grammar.isPublic &&
      exercise.grammar.ownerId !== user?.sub
    ) {
      throw new ForbiddenException('No tienes permiso para acceder a este ejercicio privado.');
    }

    const { grammar, pda } = extractFormalGrammar(exercise.grammar.definitionJson);
    const payload = (exercise.payloadJson ?? {}) as Record<string, unknown>;
    const expected = (exercise.expectedJson ?? {}) as Record<string, unknown>;

    const evaluation = this.evaluateDeterministically(
      exercise.mode,
      grammar,
      pda,
      payload,
      expected,
      dto.answer,
    );

    const resolvedSessionKey = user
      ? null
      : dto.sessionKey?.trim() || headerSessionKey?.trim() || null;

    const attempt = await this.prisma.exerciseAttempt.create({
      data: {
        exerciseId: exercise.id,
        userId: user?.sub ?? null,
        sessionKey: resolvedSessionKey,
        submittedAnswerJson: dto.answer as unknown as Prisma.InputJsonValue,
        isCorrect: evaluation.isCorrect,
        diagnosticJson: evaluation.diagnostic as unknown as Prisma.InputJsonValue,
        hintsUsed: dto.hintsUsed ?? 0,
      },
    });

    return {
      attemptId: attempt.id,
      exerciseId: exercise.id,
      mode: exercise.mode,
      isCorrect: evaluation.isCorrect,
      diagnostic: evaluation.diagnostic,
      createdAt: attempt.createdAt,
    };
  }

  async getProgress(user?: AuthUser, querySessionKey?: string, headerSessionKey?: string) {
    const sessionKey = querySessionKey?.trim() || headerSessionKey?.trim() || null;

    const byMode: Record<ExerciseMode, { total: number; correct: number }> = {
      MEMBERSHIP: { total: 0, correct: 0 },
      CLASSIFICATION: { total: 0, correct: 0 },
      CORRECTION: { total: 0, correct: 0 },
    };
    const byDifficulty: Record<ExerciseDifficulty, { total: number; correct: number }> = {
      BASIC: { total: 0, correct: 0 },
      INTERMEDIATE: { total: 0, correct: 0 },
      CHALLENGE: { total: 0, correct: 0 },
    };

    if (!user && !sessionKey) {
      return {
        identity: 'anonymous' as const,
        totalAttempts: 0,
        correctAttempts: 0,
        accuracy: 0,
        currentStreak: 0,
        bestStreak: 0,
        completedExerciseIds: [] as string[],
        byMode,
        byDifficulty,
        recentAttempts: [],
      };
    }

    const attempts = await this.prisma.exerciseAttempt.findMany({
      where: user ? { userId: user.sub } : { sessionKey },
      include: {
        exercise: {
          select: {
            id: true,
            mode: true,
            difficulty: true,
            prompt: true,
            grammarId: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    let correctAttempts = 0;
    const completedSet = new Set<string>();

    for (const attempt of attempts) {
      if (attempt.isCorrect) {
        correctAttempts++;
        completedSet.add(attempt.exerciseId);
      }
      if (attempt.exercise) {
        byMode[attempt.exercise.mode].total++;
        if (attempt.isCorrect) byMode[attempt.exercise.mode].correct++;
        byDifficulty[attempt.exercise.difficulty].total++;
        if (attempt.isCorrect) byDifficulty[attempt.exercise.difficulty].correct++;
      }
    }

    // Racha actual (desde el intento más reciente hacia atrás).
    let currentStreak = 0;
    for (const attempt of attempts) {
      if (attempt.isCorrect) currentStreak++;
      else break;
    }

    // Mejor racha histórica (recorriendo del más antiguo al más reciente).
    let bestStreak = 0;
    let running = 0;
    for (let i = attempts.length - 1; i >= 0; i--) {
      if (attempts[i].isCorrect) {
        running++;
        if (running > bestStreak) bestStreak = running;
      } else {
        running = 0;
      }
    }

    const totalAttempts = attempts.length;
    const accuracy =
      totalAttempts === 0 ? 0 : Math.round((correctAttempts / totalAttempts) * 1000) / 10;

    return {
      identity: user ? ('user' as const) : ('guest' as const),
      totalAttempts,
      correctAttempts,
      accuracy,
      currentStreak,
      bestStreak,
      completedExerciseIds: [...completedSet],
      byMode,
      byDifficulty,
      recentAttempts: attempts.slice(0, 20).map((a) => ({
        id: a.id,
        exerciseId: a.exerciseId,
        mode: a.exercise?.mode ?? null,
        difficulty: a.exercise?.difficulty ?? null,
        prompt: a.exercise?.prompt ?? null,
        isCorrect: a.isCorrect,
        hintsUsed: a.hintsUsed,
        createdAt: a.createdAt,
      })),
    };
  }

  private async resolveGrammarForGeneration(
    dto: GenerateExerciseDto,
    seed: number,
    user?: AuthUser,
  ) {
    if (dto.grammarId) {
      const grammar = await this.prisma.grammar.findUnique({ where: { id: dto.grammarId } });
      if (!grammar) {
        throw new NotFoundException('La gramática indicada no existe.');
      }
      if (!grammar.isTemplate && !grammar.isPublic && grammar.ownerId !== user?.sub) {
        throw new ForbiddenException('No tienes permiso para usar esta gramática privada.');
      }
      return grammar;
    }

    const templates = await this.prisma.grammar.findMany({
      where: {
        isTemplate: true,
        ...(dto.grammarType ? { type: dto.grammarType } : {}),
      },
      orderBy: { id: 'asc' },
    });

    if (templates.length === 0) {
      throw new NotFoundException(
        'No se encontraron plantillas de gramáticas disponibles para generar el ejercicio.',
      );
    }

    return templates[Math.abs(seed) % templates.length];
  }

  private evaluateDeterministically(
    mode: ExerciseMode,
    grammar: FormalGrammar,
    pda: PDA | undefined,
    payload: Record<string, unknown>,
    expected: Record<string, unknown>,
    answer: EvaluateExerciseDto['answer'],
  ): { isCorrect: boolean; diagnostic: Record<string, unknown> } {
    if (mode === ExerciseMode.MEMBERSHIP) {
      return this.evaluateMembership(grammar, pda, payload, answer);
    }
    if (mode === ExerciseMode.CLASSIFICATION) {
      return this.evaluateClassification(grammar, payload, expected, answer);
    }
    return this.evaluateCorrection(grammar, pda, payload, answer);
  }

  private evaluateMembership(
    grammar: FormalGrammar,
    pda: PDA | undefined,
    payload: Record<string, unknown>,
    answer: EvaluateExerciseDto['answer'],
  ): { isCorrect: boolean; diagnostic: Record<string, unknown> } {
    if (typeof payload.input === 'string') {
      if (typeof answer.accepted !== 'boolean') {
        throw new BadRequestException(
          'Para ejercicios de pertenencia individual debes enviar "answer.accepted" (true o false).',
        );
      }

      const diag = diagnoseString(grammar, payload.input, { pda });
      const isCorrect = answer.accepted === diag.accepted;
      const summary = isCorrect
        ? `¡Correcto! ${diag.summary}`
        : `Incorrecto. ${diag.summary}`;

      return {
        isCorrect,
        diagnostic: {
          mode: ExerciseMode.MEMBERSHIP,
          ...diag,
          expectedAccepted: diag.accepted,
          submittedAccepted: answer.accepted,
          summary,
        },
      };
    }

    if (Array.isArray(payload.candidates)) {
      const candidates = payload.candidates.filter((c): c is string => typeof c === 'string');
      const submitted = answer.selectedStrings ?? answer.validStrings;
      if (!Array.isArray(submitted)) {
        throw new BadRequestException(
          'Para ejercicios de selección múltiple debes enviar "answer.selectedStrings" como arreglo de cadenas.',
        );
      }

      const candidateDiagnostics: Array<{
        candidate: string;
        accepted: boolean;
        diagnostic: DiagnosticResult;
      }> = candidates.map((candidate) => {
        const diagnostic = diagnoseString(grammar, candidate, { pda });
        return { candidate, accepted: diagnostic.accepted, diagnostic };
      });

      const validSet = new Set(
        candidateDiagnostics.filter((c) => c.accepted).map((c) => c.candidate),
      );
      const selectedSet = new Set(submitted);

      const missingValid = [...validSet].filter((c) => !selectedSet.has(c));
      const falsePositives = [...selectedSet].filter((c) => !validSet.has(c));
      const isCorrect = missingValid.length === 0 && falsePositives.length === 0;

      const primaryFailure =
        candidateDiagnostics.find((c) => !c.accepted && selectedSet.has(c.candidate))
          ?.diagnostic ?? null;

      const details: string[] = [];
      if (falsePositives.length > 0) {
        details.push(
          `Seleccionaste cadena(s) que NO pertenecen al lenguaje: ${falsePositives.map((s) => `"${s || 'ε'}"`).join(', ')}.`,
        );
      }
      if (missingValid.length > 0) {
        details.push(
          `Te faltó seleccionar cadena(s) válida(s): ${missingValid.map((s) => `"${s || 'ε'}"`).join(', ')}.`,
        );
      }
      if (primaryFailure) {
        details.push(primaryFailure.summary);
      }

      const summary = isCorrect
        ? `¡Correcto! Seleccionaste exactamente las ${validSet.size} cadena(s) válida(s) del conjunto.`
        : `Tu selección no coincide con el conjunto exacto de cadenas válidas (${missingValid.length} faltante(s), ${falsePositives.length} incorrecta(s)).`;

      return {
        isCorrect,
        diagnostic: {
          mode: ExerciseMode.MEMBERSHIP,
          accepted: isCorrect,
          summary,
          details,
          missingValid,
          falsePositives,
          expectedValidStrings: [...validSet],
          primaryFailure,
          candidateResults: candidateDiagnostics.map((c) => ({
            candidate: c.candidate,
            accepted: c.accepted,
            halt: c.diagnostic.halt,
            summary: c.diagnostic.summary,
          })),
        },
      };
    }

    throw new BadRequestException('El payload del ejercicio de pertenencia no tiene un formato reconocido.');
  }

  private evaluateClassification(
    grammar: FormalGrammar,
    payload: Record<string, unknown>,
    expected: Record<string, unknown>,
    answer: EvaluateExerciseDto['answer'],
  ): { isCorrect: boolean; diagnostic: Record<string, unknown> } {
    if (!answer.chomskyType) {
      throw new BadRequestException(
        'Para ejercicios de clasificación debes enviar "answer.chomskyType" ("REGULAR" o "CONTEXT_FREE").',
      );
    }

    const validation = validateAndClassifyGrammar(grammar);
    if (!validation.isValid || !validation.chomskyType) {
      throw new BadRequestException('La gramática asociada al ejercicio no es formalmente válida.');
    }

    const actualType = validation.chomskyType;
    const typeCorrect = answer.chomskyType === actualType;

    const requiresJustification =
      Array.isArray(payload.justifications) && typeof expected.justificationId === 'string';
    const justificationCorrect = requiresJustification
      ? answer.justificationId === expected.justificationId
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
      details.push(
        'La gramática es Tipo 2 (Libre de Contexto) y requiere un PDA o análisis CYK.',
      );
      for (const nonReg of validation.nonRegularProductions) {
        details.push(`Regla que rompe regularidad: ${nonReg.rule} — ${nonReg.reason}`);
      }
    }

    if (requiresJustification && !justificationCorrect) {
      details.push('La justificación estructural seleccionada no corresponde a la forma de las producciones.');
    }

    const summary = isCorrect
      ? `¡Correcto! La gramática pertenece a ${actualType === 'REGULAR' ? 'Tipo 3 (Regular)' : 'Tipo 2 (Libre de Contexto)'}.`
      : !typeCorrect
        ? `Incorrecto. La gramática es ${actualType === 'REGULAR' ? 'Tipo 3 (Regular)' : 'Tipo 2 (Libre de Contexto)'}, no ${answer.chomskyType === 'REGULAR' ? 'Tipo 3 (Regular)' : 'Tipo 2 (Libre de Contexto)'}.`
        : 'Clasificaste bien el tipo de Chomsky, pero la justificación estructural es incorrecta.';

    return {
      isCorrect,
      diagnostic: {
        mode: ExerciseMode.CLASSIFICATION,
        accepted: isCorrect,
        actualType,
        regularLinearity: validation.regularLinearity,
        nonRegularProductions: validation.nonRegularProductions,
        typeCorrect,
        justificationCorrect,
        summary,
        details,
      },
    };
  }

  private evaluateCorrection(
    grammar: FormalGrammar,
    pda: PDA | undefined,
    payload: Record<string, unknown>,
    answer: EvaluateExerciseDto['answer'],
  ): { isCorrect: boolean; diagnostic: Record<string, unknown> } {
    const corrected = answer.correctedInput ?? answer.input;
    if (typeof corrected !== 'string') {
      throw new BadRequestException(
        'Para ejercicios de corrección debes enviar "answer.correctedInput" como cadena de texto.',
      );
    }

    const originalInput = typeof payload.input === 'string' ? payload.input : '';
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
        isCorrect: true,
        diagnostic: {
          mode: ExerciseMode.CORRECTION,
          ...userDiag,
          originalInput,
          editDistance: distance,
          summary: `¡Correcto! La cadena "${corrected || 'ε'}" es válida en el lenguaje (distancia de edición: ${distance}).`,
          details,
        },
      };
    }

    return {
      isCorrect: false,
      diagnostic: {
        mode: ExerciseMode.CORRECTION,
        ...userDiag,
        originalInput,
        editDistance: distance,
        summary: `La cadena "${corrected || 'ε'}" aún no pertenece al lenguaje. ${userDiag.summary}`,
        originalFailure: {
          halt: originalDiag.halt,
          summary: originalDiag.summary,
          minimalCorrection: originalDiag.minimalCorrection,
        },
      },
    };
  }
}
