import {
  Body,
  Controller,
  Headers,
  HttpCode,
  HttpStatus,
  Post,
  UseGuards,
} from '@nestjs/common';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import { CurrentUser } from '../auth/current-user.decorator';
import { AuthUser, OptionalJwtAuthGuard } from '../auth/jwt-auth.guard';
import { AssistantService } from './assistant.service';
import {
  AssistantChatDto,
  AssistantExplainDto,
  AssistantHintDto,
} from './dto/assistant.dto';

@Controller('assistant')
@UseGuards(ThrottlerGuard, OptionalJwtAuthGuard)
@Throttle({ default: { limit: 15, ttl: 60_000 } })
export class AssistantController {
  constructor(private readonly assistant: AssistantService) {}

  @Post('hint')
  @HttpCode(HttpStatus.OK)
  hint(
    @Body() dto: AssistantHintDto,
    @CurrentUser() user?: AuthUser,
    @Headers('x-session-key') headerSessionKey?: string,
  ) {
    return this.assistant.generateHint(dto, user, headerSessionKey);
  }

  @Post('explain')
  @HttpCode(HttpStatus.OK)
  explain(
    @Body() dto: AssistantExplainDto,
    @CurrentUser() user?: AuthUser,
    @Headers('x-session-key') headerSessionKey?: string,
  ) {
    return this.assistant.explainDiagnostic(dto, user, headerSessionKey);
  }

  @Post('chat')
  @HttpCode(HttpStatus.OK)
  chat(
    @Body() dto: AssistantChatDto,
    @CurrentUser() user?: AuthUser,
    @Headers('x-session-key') headerSessionKey?: string,
  ) {
    return this.assistant.chat(dto, user, headerSessionKey);
  }
}
