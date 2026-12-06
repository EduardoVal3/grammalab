import {
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import {
  diagnoseString,
  validateAndClassifyGrammar,
  type Grammar as FormalGrammar,
  type PDA,
  type SimulationEngine,
} from '@grammalab/formal-engine';
import { AiInteractionType, AiProvider } from '@prisma/client';
import type { AuthUser } from '../auth/jwt-auth.guard';
import type { GrammarDefinitionDto } from '../grammars/dto/grammar.dto';
import { PrismaService } from '../prisma/prisma.service';
import { AiProvidersService } from './ai-providers.service';
import {
  MAX_CHAT_HISTORY_MESSAGES,
  buildChatPrompts,
  buildDeterministicChatFallback,
  buildDeterministicExplainFallback,
  buildDeterministicHintFallback,
  buildExplainPrompts,
  buildHintPrompts,
  type FormalGrounding,
} from './assistant.prompts';
import type {
  AssistantChatDto,
  AssistantExplainDto,
  AssistantHintDto,
} from './dto/assistant.dto';

export interface AssistantResponse {
  interactionId: string | null;
  interactionType: AiInteractionType;
  message: string;
  provider: AiProvider;
  model: string | null;
  fallbackUsed: boolean;
  latencyMs: number;
  formalContext?: {
    chomskyType?: string | null;
    accepted?: boolean;
    halt?: string;
  };
}

type StoredDefinition = FormalGrammar & { pdaConfig?: unknown };

function toFormalGrammar(def: GrammarDefinitionDto | StoredDefinition): FormalGrammar {
  return {
    nonTerminals: def.nonTerminals,
    terminals: def.terminals,
    startSymbol: def.startSymbol,
    productions: def.productions.map((p) => ({ left: p.left, right: [...p.right] })),
  };
}

function extractPdaConfig(def: unknown): PDA | undefined {
  if (!def || typeof def !== 'object') return undefined;
  const candidate = (def as { pdaConfig?: unknown }).pdaConfig;
  if (!candidate || typeof candidate !== 'object') return undefined;
  const pda = candidate as Record<string, unknown>;
  if (
    Array.isArray(pda.states) &&
    Array.isArray(pda.inputAlphabet) &&
    Array.isArray(pda.stackAlphabet) &&
    typeof pda.start === 'string' &&
    typeof pda.initialStack === 'string' &&
    Array.isArray(pda.accepting) &&
    (pda.acceptBy === 'FINAL_STATE' || pda.acceptBy === 'EMPTY_STACK') &&
    Array.isArray(pda.transitions)
  ) {
    return candidate as PDA;
  }
  return undefined;
}

function extractAttemptInput(userAttempt: unknown): string | undefined {
  if (typeof userAttempt === 'string') return userAttempt;
  if (userAttempt && typeof userAttempt === 'object') {
    const record = userAttempt as Record<string, unknown>;
    if (typeof record.correctedInput === 'string') return record.correctedInput;
    if (typeof record.input === 'string') return record.input;
  }
  return undefined;
}

const HINT_TYPE_BY_LEVEL: Record<1 | 2 | 3, AiInteractionType> = {
  1: AiInteractionType.HINT_L1,
  2: AiInteractionType.HINT_L2,
  3: AiInteractionType.HINT_L3,
};

@Injectable()
export class AssistantService {
  private readonly logger = new Logger(AssistantService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly providers: AiProvidersService,
  ) {}

  async generateHint(
    dto: AssistantHintDto,
    user?: AuthUser,
    headerSessionKey?: string,
  ): Promise<AssistantResponse> {
    const grounding = await this.resolveGrounding(
      {
        exerciseId: dto.exerciseId,
        grammarId: dto.grammarId,
        grammar: dto.grammar,
        input: dto.input,
        userAttempt: dto.userAttempt,
      },
      user,
    );

    const interactionType = HINT_TYPE_BY_LEVEL[dto.level];
    const { systemPrompt, userPrompt } = buildHintPrompts(dto.level, grounding);
    const fallbackText = buildDeterministicHintFallback(dto.level, grounding);

    const generated = await this.providers.generate({
      systemPrompt,
      userPrompt,
      fallbackText,
      temperature: dto.level === 3 ? 0.25 : 0.35,
      maxOutputTokens: dto.level === 3 ? 1024 : 600,
    });

    const userMessage = `[${interactionType}] ${
      grounding.exercise ? `exercise=${grounding.exercise.mode}` : 'sandbox'
    }${grounding.input !== undefined ? ` input="${grounding.input}"` : ''}`;

    const interactionId = await this.recordInteraction({
      exerciseId: grounding.exercise?.id ?? null,
      attemptId: dto.attemptId ?? null,
      userId: user?.sub ?? null,
      sessionKey: this.resolveSessionKey(user, dto.sessionKey, headerSessionKey),
      interactionType,
      userMessage,
      assistantResponse: generated.text,
      provider: generated.provider,
      latencyMs: generated.latencyMs,
    });

    return this.formatResponse(interactionId, interactionType, generated, grounding);
  }

  async explainDiagnostic(
    dto: AssistantExplainDto,
    user?: AuthUser,
    headerSessionKey?: string,
  ): Promise<AssistantResponse> {
    const grounding = await this.resolveGrounding(
      {
        exerciseId: dto.exerciseId,
        grammarId: dto.grammarId,
        grammar: dto.grammar,
        input: dto.input,
        engine: dto.engine,
        rawDiagnostic: dto.diagnostic,
        trace: dto.trace,
      },
      user,
    );

    const interactionType = AiInteractionType.EXPLAIN_ERROR;
    const { systemPrompt, userPrompt } = buildExplainPrompts(grounding);
    const fallbackText = buildDeterministicExplainFallback(grounding);

    const generated = await this.providers.generate({
      systemPrompt,
      userPrompt,
      fallbackText,
      temperature: 0.25,
      maxOutputTokens: 1024,
    });

    const userMessage = `[EXPLAIN_ERROR]${
      grounding.input !== undefined ? ` input="${grounding.input}"` : ''
    }${grounding.diagnostic ? ` halt=${grounding.diagnostic.halt}` : ''}`;

    const interactionId = await this.recordInteraction({
      exerciseId: grounding.exercise?.id ?? null,
      attemptId: dto.attemptId ?? null,
      userId: user?.sub ?? null,
      sessionKey: this.resolveSessionKey(user, dto.sessionKey, headerSessionKey),
      interactionType,
      userMessage,
      assistantResponse: generated.text,
      provider: generated.provider,
      latencyMs: generated.latencyMs,
    });

    return this.formatResponse(interactionId, interactionType, generated, grounding);
  }

  async chat(
    dto: AssistantChatDto,
    user?: AuthUser,
    headerSessionKey?: string,
  ): Promise<AssistantResponse> {
    const grounding = await this.resolveGrounding(
      {
        exerciseId: dto.exerciseId,
        grammarId: dto.grammarId,
        grammar: dto.grammar,
        input: dto.input,
        rawDiagnostic: dto.diagnostic,
      },
      user,
    );

    const interactionType = AiInteractionType.CHAT;
    const trimmedHistory = (dto.history ?? []).slice(-MAX_CHAT_HISTORY_MESSAGES);
    const { systemPrompt, history, userPrompt } = buildChatPrompts(
      dto.message,
      trimmedHistory,
      grounding,
    );
    const fallbackText = buildDeterministicChatFallback(dto.message, grounding);

    const generated = await this.providers.generate({
      systemPrompt,
      userPrompt,
      history,
      fallbackText,
      temperature: 0.35,
      maxOutputTokens: 900,
    });

    const interactionId = await this.recordInteraction({
      exerciseId: grounding.exercise?.id ?? null,
      attemptId: dto.attemptId ?? null,
      userId: user?.sub ?? null,
      sessionKey: this.resolveSessionKey(user, dto.sessionKey, headerSessionKey),
      interactionType,
      userMessage: dto.message.trim().slice(0, 1000),
      assistantResponse: generated.text,
      provider: generated.provider,
      latencyMs: generated.latencyMs,
    });

    return this.formatResponse(interactionId, interactionType, generated, grounding);
  }

  private async resolveGrounding(
    params: {
      exerciseId?: string;
      grammarId?: string;
      grammar?: GrammarDefinitionDto;
      input?: string;
      engine?: SimulationEngine;
      userAttempt?: unknown;
      rawDiagnostic?: Record<string, unknown>;
      trace?: Record<string, unknown>[];
    },
    user?: AuthUser,
  ): Promise<FormalGrounding> {
    const grounding: FormalGrounding = {
      userAttempt: params.userAttempt,
      rawDiagnostic: params.rawDiagnostic,
      trace: params.trace,
    };

    let storedDef: StoredDefinition | undefined;

    if (params.exerciseId) {
      const exercise = await this.prisma.exercise.findUnique({
        where: { id: params.exerciseId },
        include: { grammar: true },
      });
      if (!exercise) {
        throw new NotFoundException('El ejercicio solicitado no existe.');
      }
      if (
        exercise.grammar &&
        !exercise.grammar.isTemplate &&
        !exercise.grammar.isPublic &&
        exercise.grammar.ownerId !== user?.sub
      ) {
        throw new ForbiddenException('No tienes permiso para acceder a este ejercicio privado.');
      }
      grounding.exercise = {
        id: exercise.id,
        mode: exercise.mode,
        difficulty: exercise.difficulty,
        prompt: exercise.prompt,
        payloadJson: (exercise.payloadJson ?? {}) as Record<string, unknown>,
      };
      if (exercise.grammar) {
        grounding.grammarTitle = exercise.grammar.title;
        storedDef = exercise.grammar.definitionJson as unknown as StoredDefinition;
      }
    }

    if (params.grammar) {
      storedDef = params.grammar as unknown as StoredDefinition;
    } else if (!storedDef && params.grammarId) {
      const grammarRecord = await this.prisma.grammar.findUnique({
        where: { id: params.grammarId },
      });
      if (!grammarRecord) {
        throw new NotFoundException('La gramática solicitada no existe.');
      }
      if (
        !grammarRecord.isTemplate &&
        !grammarRecord.isPublic &&
        grammarRecord.ownerId !== user?.sub
      ) {
        throw new ForbiddenException('No tienes permiso para acceder a esta gramática privada.');
      }
      grounding.grammarTitle = grammarRecord.title;
      storedDef = grammarRecord.definitionJson as unknown as StoredDefinition;
    }

    const exercisePayloadInput =
      typeof grounding.exercise?.payloadJson?.input === 'string'
        ? grounding.exercise.payloadJson.input
        : undefined;

    const effectiveInput =
      params.input ?? extractAttemptInput(params.userAttempt) ?? exercisePayloadInput;

    if (effectiveInput !== undefined) {
      grounding.input = effectiveInput;
    }

    if (storedDef) {
      const formalGrammar = toFormalGrammar(storedDef);
      const validation = validateAndClassifyGrammar(formalGrammar);
      grounding.grammar = formalGrammar;
      grounding.validation = validation;

      if (validation.isValid && effectiveInput !== undefined) {
        const pda = extractPdaConfig(storedDef);
        const engine =
          params.engine &&
          (params.engine !== 'DFA' || validation.chomskyType === 'REGULAR')
            ? params.engine
            : undefined;
        try {
          grounding.diagnostic = diagnoseString(formalGrammar, effectiveInput, {
            pda,
            engine,
          });
          if (!grounding.trace) {
            grounding.trace = grounding.diagnostic.simulation.steps;
          }
        } catch (err) {
          this.logger.warn(
            `No se pudo calcular diagnóstico determinista auxiliar: ${
              err instanceof Error ? err.message : 'error'
            }`,
          );
        }
      }
    }

    return grounding;
  }

  private resolveSessionKey(
    user?: AuthUser,
    bodyKey?: string,
    headerKey?: string,
  ): string | null {
    if (user) return null;
    const candidate = bodyKey?.trim() || headerKey?.trim();
    return candidate ? candidate.slice(0, 120) : null;
  }

  private async recordInteraction(data: {
    exerciseId: string | null;
    attemptId: string | null;
    userId: string | null;
    sessionKey: string | null;
    interactionType: AiInteractionType;
    userMessage: string;
    assistantResponse: string;
    provider: AiProvider;
    latencyMs: number;
  }): Promise<string | null> {
    try {
      const created = await this.prisma.aiInteraction.create({ data });
      return created.id;
    } catch (err) {
      // No bloquear la respuesta pedagógica si el registro falla por una FK de attemptId inexistente o indisponibilidad temporal.
      this.logger.warn(
        `No se pudo registrar interacción en ai_interactions: ${
          err instanceof Error ? err.message : 'error'
        }`,
      );
      return null;
    }
  }

  private formatResponse(
    interactionId: string | null,
    interactionType: AiInteractionType,
    generated: {
      text: string;
      provider: AiProvider;
      model: string | null;
      fallbackUsed: boolean;
      latencyMs: number;
    },
    grounding: FormalGrounding,
  ): AssistantResponse {
    const response: AssistantResponse = {
      interactionId,
      interactionType,
      message: generated.text,
      provider: generated.provider,
      model: generated.model,
      fallbackUsed: generated.fallbackUsed,
      latencyMs: generated.latencyMs,
    };

    if (grounding.validation || grounding.diagnostic) {
      response.formalContext = {
        chomskyType: grounding.validation?.chomskyType ?? undefined,
        accepted: grounding.diagnostic?.accepted,
        halt: grounding.diagnostic?.halt,
      };
    }

    return response;
  }
}
