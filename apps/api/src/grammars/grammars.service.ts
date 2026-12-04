import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  automatonToGraph,
  cykParse,
  diagnoseSimulation,
  grammarToDFA,
  grammarToPDA,
  inferDefinitionFromText,
  simulateDFA,
  simulateGrammarPDA,
  simulatePDA,
  validateAndClassifyGrammar,
} from '@grammalab/formal-engine';
import type {
  AutomatonGraph,
  CYKResult,
  DFA,
  DiagnosticResult,
  Grammar as FormalGrammar,
  GrammarValidationResult,
  PDA,
  SimulationEngine,
  SimulationResult,
} from '@grammalab/formal-engine';
import { Grammar, GrammarType, Prisma } from '@prisma/client';
import type { AuthUser } from '../auth/jwt-auth.guard';
import { PrismaService } from '../prisma/prisma.service';
import {
  CreateGrammarDto,
  GrammarDefinitionDto,
  ListGrammarsQueryDto,
  SimulateGrammarDto,
  UpdateGrammarDto,
  ValidateGrammarDto,
} from './dto/grammar.dto';

export type SimulateResponse =
  | (SimulationResult & {
      validation: GrammarValidationResult;
      diagnostic: DiagnosticResult;
      dfa: DFA;
      graph: AutomatonGraph;
    })
  | (SimulationResult & {
      validation: GrammarValidationResult;
      diagnostic: DiagnosticResult;
      pda: PDA;
    })
  | (CYKResult & {
      validation: GrammarValidationResult;
      diagnostic: DiagnosticResult;
    });

type StoredDefinition = FormalGrammar & { pdaConfig?: unknown };

function toFormalGrammar(def: GrammarDefinitionDto | StoredDefinition): FormalGrammar {
  return {
    nonTerminals: def.nonTerminals,
    terminals: def.terminals,
    startSymbol: def.startSymbol,
    productions: def.productions.map((p) => ({ left: p.left, right: [...p.right] })),
  };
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

@Injectable()
export class GrammarsService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(user?: AuthUser, query?: ListGrammarsQueryDto): Promise<Grammar[]> {
    if (query?.mine) {
      if (!user) return [];
      return this.prisma.grammar.findMany({
        where: {
          ownerId: user.sub,
          ...(query.type ? { type: query.type } : {}),
        },
        orderBy: [{ updatedAt: 'desc' }],
      });
    }

    const visibility: Prisma.GrammarWhereInput[] = [{ isTemplate: true }, { isPublic: true }];
    if (user) {
      visibility.push({ ownerId: user.sub });
    }

    return this.prisma.grammar.findMany({
      where: {
        OR: visibility,
        ...(query?.type ? { type: query.type } : {}),
      },
      orderBy: [{ isTemplate: 'desc' }, { createdAt: 'desc' }],
    });
  }

  async findOne(id: string, user?: AuthUser): Promise<Grammar> {
    const grammar = await this.prisma.grammar.findUnique({ where: { id } });
    if (!grammar) {
      throw new NotFoundException('La gramática solicitada no existe.');
    }
    if (!grammar.isTemplate && !grammar.isPublic && grammar.ownerId !== user?.sub) {
      throw new ForbiddenException('No tienes permiso para ver esta gramática privada.');
    }
    return grammar;
  }

  async create(dto: CreateGrammarDto, user: AuthUser): Promise<Grammar> {
    const validation = this.assertValidGrammar(dto.definitionJson);
    const definitionJson = dto.definitionJson as unknown as Prisma.InputJsonValue;

    return this.prisma.grammar.create({
      data: {
        title: dto.title.trim(),
        description: dto.description?.trim() || null,
        type: validation.chomskyType as GrammarType,
        definitionJson,
        isTemplate: false,
        isPublic: dto.isPublic ?? false,
        ownerId: user.sub,
      },
    });
  }

  async update(id: string, dto: UpdateGrammarDto, user: AuthUser): Promise<Grammar> {
    const existing = await this.prisma.grammar.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException('La gramática solicitada no existe.');
    }
    if (existing.isTemplate) {
      throw new ForbiddenException('Las plantillas oficiales no pueden modificarse.');
    }
    if (existing.ownerId !== user.sub) {
      throw new ForbiddenException('No tienes permiso para modificar esta gramática.');
    }

    const data: Prisma.GrammarUpdateInput = {};
    if (dto.title !== undefined) {
      data.title = dto.title.trim();
    }
    if (dto.description !== undefined) {
      data.description = dto.description ? dto.description.trim() : null;
    }
    if (dto.isPublic !== undefined) {
      data.isPublic = dto.isPublic;
    }
    if (dto.definitionJson !== undefined) {
      const validation = this.assertValidGrammar(dto.definitionJson);
      data.definitionJson = dto.definitionJson as unknown as Prisma.InputJsonValue;
      data.type = validation.chomskyType as GrammarType;
    }

    return this.prisma.grammar.update({ where: { id }, data });
  }

  async remove(id: string, user: AuthUser): Promise<void> {
    const existing = await this.prisma.grammar.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException('La gramática solicitada no existe.');
    }
    if (existing.isTemplate) {
      throw new ForbiddenException('Las plantillas oficiales no pueden eliminarse.');
    }
    if (existing.ownerId !== user.sub) {
      throw new ForbiddenException('No tienes permiso para eliminar esta gramática.');
    }

    await this.prisma.grammar.delete({ where: { id } });
  }

  validate(dto: ValidateGrammarDto): GrammarValidationResult & { definition?: FormalGrammar } {
    if (dto.text !== undefined) {
      const parsed = inferDefinitionFromText(dto.text);
      const definition: FormalGrammar = {
        nonTerminals: parsed.nonTerminals,
        terminals: parsed.terminals,
        startSymbol: parsed.startSymbol,
        productions: parsed.productions,
      };
      const validation = validateAndClassifyGrammar(definition);
      const errors = [...parsed.syntaxErrors, ...validation.errors];
      const isValid = errors.length === 0 && validation.isValid;

      return {
        ...validation,
        isValid,
        chomskyType: isValid ? validation.chomskyType : null,
        regularLinearity: isValid ? validation.regularLinearity : null,
        errors,
        definition,
      };
    }

    const definition = dto.grammar ?? dto.definitionJson;
    if (!definition) {
      throw new BadRequestException(
        'Debes enviar "grammar", "definitionJson" o "text" para validar.',
      );
    }

    return validateAndClassifyGrammar(toFormalGrammar(definition));
  }

  async simulate(dto: SimulateGrammarDto, user?: AuthUser): Promise<SimulateResponse> {
    const rawDefinition = await this.resolveDefinitionForSimulation(dto, user);
    const formalGrammar = toFormalGrammar(rawDefinition);
    const validation = this.assertValidGrammar(formalGrammar);

    const engine: SimulationEngine =
      dto.engine ?? (validation.chomskyType === 'REGULAR' ? 'DFA' : 'PDA');

    if (engine === 'DFA') {
      if (validation.chomskyType !== 'REGULAR') {
        throw new BadRequestException(
          'Solo las gramáticas regulares (Tipo 3) pueden simularse con AFD; usa PDA o CYK.',
        );
      }
      const dfa = grammarToDFA(formalGrammar);
      const graph = automatonToGraph(dfa);
      const result = simulateDFA(dfa, dto.input);
      const diagnostic = diagnoseSimulation(result, { grammar: formalGrammar, dfa });
      return { ...result, validation, diagnostic, dfa, graph };
    }

    if (engine === 'PDA') {
      if (isValidPdaConfig(rawDefinition.pdaConfig)) {
        const result = simulatePDA(rawDefinition.pdaConfig, dto.input);
        const diagnostic = diagnoseSimulation(result, {
          grammar: formalGrammar,
          pda: rawDefinition.pdaConfig,
        });
        return { ...result, validation, diagnostic, pda: rawDefinition.pdaConfig };
      }
      const pda = grammarToPDA(formalGrammar);
      const result = simulateGrammarPDA(formalGrammar, dto.input);
      const diagnostic = diagnoseSimulation(result, { grammar: formalGrammar });
      return { ...result, validation, diagnostic, pda };
    }

    const result = cykParse(formalGrammar, dto.input);
    const diagnostic = diagnoseSimulation(result, {
      grammar: formalGrammar,
      pda: isValidPdaConfig(rawDefinition.pdaConfig) ? rawDefinition.pdaConfig : undefined,
    });
    return { ...result, validation, diagnostic };
  }

  private assertValidGrammar(
    def: GrammarDefinitionDto | FormalGrammar,
  ): GrammarValidationResult & { chomskyType: 'REGULAR' | 'CONTEXT_FREE' } {
    const validation = validateAndClassifyGrammar(toFormalGrammar(def));
    if (!validation.isValid || !validation.chomskyType) {
      throw new BadRequestException({
        statusCode: 400,
        message: validation.errors[0] ?? 'La gramática no es válida.',
        error: 'Bad Request',
        errors: validation.errors,
        validation,
      });
    }
    return validation as GrammarValidationResult & { chomskyType: 'REGULAR' | 'CONTEXT_FREE' };
  }

  private async resolveDefinitionForSimulation(
    dto: SimulateGrammarDto,
    user?: AuthUser,
  ): Promise<StoredDefinition> {
    if (dto.grammar) {
      return dto.grammar;
    }
    if (dto.grammarId) {
      const record = await this.findOne(dto.grammarId, user);
      return record.definitionJson as unknown as StoredDefinition;
    }
    throw new BadRequestException('Debes enviar "grammar" o "grammarId" para simular.');
  }
}
