import { Module } from '@nestjs/common';
import { AiProvidersService } from './ai-providers.service';
import { AssistantController } from './assistant.controller';
import { AssistantService } from './assistant.service';

@Module({
  controllers: [AssistantController],
  providers: [AiProvidersService, AssistantService],
  exports: [AssistantService],
})
export class AssistantModule {}
