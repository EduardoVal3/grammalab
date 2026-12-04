import type { SimulationEngine } from '@grammalab/formal-engine';
import { Type } from 'class-transformer';
import {
  Allow,
  IsArray,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  ValidateNested,
} from 'class-validator';
import { GrammarDefinitionDto } from '../../grammars/dto/grammar.dto';

export class AssistantHintDto {
  @IsOptional()
  @IsUUID()
  exerciseId?: string;

  @IsOptional()
  @IsUUID()
  attemptId?: string;

  @IsOptional()
  @IsUUID()
  grammarId?: string;

  @IsOptional()
  @ValidateNested()
  @Type(() => GrammarDefinitionDto)
  grammar?: GrammarDefinitionDto;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  input?: string;

  @IsOptional()
  @Allow()
  userAttempt?: unknown;

  @IsInt()
  @IsIn([1, 2, 3])
  level!: 1 | 2 | 3;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  sessionKey?: string;
}

export class AssistantExplainDto {
  @IsOptional()
  @IsUUID()
  exerciseId?: string;

  @IsOptional()
  @IsUUID()
  attemptId?: string;

  @IsOptional()
  @IsUUID()
  grammarId?: string;

  @IsOptional()
  @ValidateNested()
  @Type(() => GrammarDefinitionDto)
  grammar?: GrammarDefinitionDto;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  input?: string;

  @IsOptional()
  @IsIn(['DFA', 'PDA', 'CYK'])
  engine?: SimulationEngine;

  @IsOptional()
  @IsObject()
  diagnostic?: Record<string, unknown>;

  @IsOptional()
  @IsArray()
  trace?: Record<string, unknown>[];

  @IsOptional()
  @IsString()
  @MaxLength(120)
  sessionKey?: string;
}

export class ChatHistoryItemDto {
  @IsIn(['user', 'assistant'])
  role!: 'user' | 'assistant';

  @IsString()
  @IsNotEmpty()
  @MaxLength(1500)
  content!: string;
}

export class AssistantChatDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(1000)
  message!: string;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ChatHistoryItemDto)
  history?: ChatHistoryItemDto[];

  @IsOptional()
  @IsUUID()
  exerciseId?: string;

  @IsOptional()
  @IsUUID()
  attemptId?: string;

  @IsOptional()
  @IsUUID()
  grammarId?: string;

  @IsOptional()
  @ValidateNested()
  @Type(() => GrammarDefinitionDto)
  grammar?: GrammarDefinitionDto;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  input?: string;

  @IsOptional()
  @IsObject()
  diagnostic?: Record<string, unknown>;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  sessionKey?: string;
}
