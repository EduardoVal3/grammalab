import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { CurrentUser } from '../auth/current-user.decorator';
import { AuthUser, OptionalJwtAuthGuard } from '../auth/jwt-auth.guard';
import {
  EvaluateExerciseDto,
  ExerciseProgressQueryDto,
  GenerateExerciseDto,
  ListExercisesQueryDto,
} from './dto/exercise.dto';
import { ExercisesService } from './exercises.service';

@Controller('exercises')
export class ExercisesController {
  constructor(private readonly exercises: ExercisesService) {}

  @Get()
  @UseGuards(OptionalJwtAuthGuard)
  findAll(@Query() query: ListExercisesQueryDto, @CurrentUser() user?: AuthUser) {
    return this.exercises.findAll(query, user);
  }

  @Get('progress')
  @UseGuards(OptionalJwtAuthGuard)
  getProgress(
    @Query() query: ExerciseProgressQueryDto,
    @CurrentUser() user?: AuthUser,
    @Headers('x-session-key') headerSessionKey?: string,
  ) {
    return this.exercises.getProgress(user, query.sessionKey, headerSessionKey);
  }

  @Get(':id')
  @UseGuards(OptionalJwtAuthGuard)
  findOne(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user?: AuthUser) {
    return this.exercises.findOne(id, user);
  }

  @Post('generate')
  @UseGuards(OptionalJwtAuthGuard)
  generate(@Body() dto: GenerateExerciseDto, @CurrentUser() user?: AuthUser) {
    return this.exercises.generate(dto, user);
  }

  @Post(':id/evaluate')
  @HttpCode(HttpStatus.OK)
  @UseGuards(OptionalJwtAuthGuard)
  evaluate(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: EvaluateExerciseDto,
    @CurrentUser() user?: AuthUser,
    @Headers('x-session-key') headerSessionKey?: string,
  ) {
    return this.exercises.evaluate(id, dto, user, headerSessionKey);
  }
}
