import { GrammarType } from '@prisma/client';
import { Transform, Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsEnum,
  IsIn,
  IsNotEmpty,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  ValidateBy,
  ValidateNested,
} from 'class-validator';
import type { SimulationEngine } from '@grammalab/formal-engine';

export class ProductionDto {
  @IsString()
  @IsNotEmpty()
  left!: string;

  @IsArray()
  @IsString({ each: true })
  right!: string[];
}

export class GrammarDefinitionDto {
  @IsArray()
  @IsString({ each: true })
  nonTerminals!: string[];

  @IsArray()
  @IsString({ each: true })
  terminals!: string[];

  @IsString()
  @IsNotEmpty()
  startSymbol!: string;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ProductionDto)
  productions!: ProductionDto[];

  @IsOptional()
  @IsObject()
  pdaConfig?: Record<string, unknown>;
}

export class CreateGrammarDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(160)
  title!: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  description?: string;

  @IsOptional()
  @IsEnum(GrammarType)
  type?: GrammarType;

  @ValidateNested()
  @Type(() => GrammarDefinitionDto)
  definitionJson!: GrammarDefinitionDto;

  @IsOptional()
  @IsBoolean()
  isPublic?: boolean;
}

export class UpdateGrammarDto {
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(160)
  title?: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  description?: string | null;

  @IsOptional()
  @IsEnum(GrammarType)
  type?: GrammarType;

  @IsOptional()
  @ValidateNested()
  @Type(() => GrammarDefinitionDto)
  definitionJson?: GrammarDefinitionDto;

  @IsOptional()
  @IsBoolean()
  isPublic?: boolean;
}

export class ListGrammarsQueryDto {
  @IsOptional()
  @IsEnum(GrammarType)
  type?: GrammarType;

  @IsOptional()
  @Transform(({ value }) => value === 'true' || value === true)
  @IsBoolean()
  mine?: boolean;
}

export class ValidateGrammarDto {
  @IsOptional()
  @ValidateNested()
  @Type(() => GrammarDefinitionDto)
  grammar?: GrammarDefinitionDto;

  @IsOptional()
  @ValidateNested()
  @Type(() => GrammarDefinitionDto)
  definitionJson?: GrammarDefinitionDto;

  @IsOptional()
  @IsString()
  text?: string;
}

export class SimulateGrammarDto {
  @IsOptional()
  @ValidateNested()
  @Type(() => GrammarDefinitionDto)
  grammar?: GrammarDefinitionDto;

  @IsOptional()
  @IsUUID()
  grammarId?: string;

  @ValidateBy({
    name: 'isStringOrStringArray',
    validator: {
      validate: (value: unknown) =>
        typeof value === 'string' ||
        (Array.isArray(value) && value.every((item) => typeof item === 'string')),
      defaultMessage: () => 'input debe ser una cadena de texto o un arreglo de símbolos.',
    },
  })
  input!: string | string[];

  @IsOptional()
  @IsIn(['DFA', 'PDA', 'CYK'])
  engine?: SimulationEngine;
}
