import { Module } from '@nestjs/common';
import { CapsulesController } from './capsules.controller.js';
import { CapsulesService } from './capsules.service.js';

@Module({
  controllers: [CapsulesController],
  providers: [CapsulesService],
  exports: [CapsulesService],
})
export class CapsulesModule {}
