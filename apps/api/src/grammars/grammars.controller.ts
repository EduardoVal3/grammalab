import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { CurrentUser } from '../auth/current-user.decorator';
import { AuthUser, JwtAuthGuard, OptionalJwtAuthGuard } from '../auth/jwt-auth.guard';
import {
  CreateGrammarDto,
  ListGrammarsQueryDto,
  SimulateGrammarDto,
  UpdateGrammarDto,
  ValidateGrammarDto,
} from './dto/grammar.dto';
import { GrammarsService } from './grammars.service';

@Controller('grammars')
export class GrammarsController {
  constructor(private readonly grammars: GrammarsService) {}

  @Post('validate')
  @HttpCode(HttpStatus.OK)
  validate(@Body() dto: ValidateGrammarDto) {
    return this.grammars.validate(dto);
  }

  @Post('simulate')
  @HttpCode(HttpStatus.OK)
  @UseGuards(OptionalJwtAuthGuard)
  simulate(@Body() dto: SimulateGrammarDto, @CurrentUser() user?: AuthUser) {
    return this.grammars.simulate(dto, user);
  }

  @Get()
  @UseGuards(OptionalJwtAuthGuard)
  findAll(@Query() query: ListGrammarsQueryDto, @CurrentUser() user?: AuthUser) {
    return this.grammars.findAll(user, query);
  }

  @Get(':id')
  @UseGuards(OptionalJwtAuthGuard)
  findOne(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user?: AuthUser) {
    return this.grammars.findOne(id, user);
  }

  @Post()
  @UseGuards(JwtAuthGuard)
  create(@Body() dto: CreateGrammarDto, @CurrentUser() user: AuthUser) {
    return this.grammars.create(dto, user);
  }

  @Patch(':id')
  @UseGuards(JwtAuthGuard)
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateGrammarDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.grammars.update(id, dto, user);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @UseGuards(JwtAuthGuard)
  remove(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: AuthUser) {
    return this.grammars.remove(id, user);
  }
}
