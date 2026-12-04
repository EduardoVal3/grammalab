import { Module } from '@nestjs/common';
import { GrammarsController } from './grammars.controller';
import { GrammarsService } from './grammars.service';

@Module({
  controllers: [GrammarsController],
  providers: [GrammarsService],
  exports: [GrammarsService],
})
export class GrammarsModule {}
