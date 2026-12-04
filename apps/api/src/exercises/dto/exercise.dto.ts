import { ExerciseDifficulty, ExerciseMode, GrammarType } from '@prisma/client';
import { Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsDefined,
  IsEnum,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';

export class ListExercisesQueryDto {
  @IsOptional()
  @IsEnum(ExerciseMode)
  mode?: ExerciseMode;

  @IsOptional()
  @IsEnum(ExerciseDifficulty)
  difficulty?: ExerciseDifficulty;

  @IsOptional()
  @IsEnum(GrammarType)
  grammarType?: GrammarType;

  @IsOptional()
  @IsUUID()
  grammarId?: string;
}

export class GenerateExerciseDto {
  @IsOptional()
  @IsUUID()
  grammarId?: string;

  @IsOptional()
  @IsEnum(GrammarType)
  grammarType?: GrammarType;

  @IsEnum(ExerciseMode)
  mode!: ExerciseMode;

  @IsEnum(ExerciseDifficulty)
  difficulty!: ExerciseDifficulty;

  @IsOptional()
  @IsInt()
  seed?: number;
}

export class EvaluateAnswerDto {
  @IsOptional()
  @IsBoolean()
  accepted?: boolean;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  selectedStrings?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  validStrings?: string[];

  @IsOptional()
  @IsEnum(GrammarType)
  chomskyType?: GrammarType;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  justificationId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  correctedInput?: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  input?: string;
}

export class EvaluateExerciseDto {
  @IsDefined()
  @IsObject()
  @ValidateNested()
  @Type(() => EvaluateAnswerDto)
  answer!: EvaluateAnswerDto;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  sessionKey?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(50)
  hintsUsed?: number;
}

export class ExerciseProgressQueryDto {
  @IsOptional()
  @IsString()
  @MaxLength(120)
  sessionKey?: string;
}
