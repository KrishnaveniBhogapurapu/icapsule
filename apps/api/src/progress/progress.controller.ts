import { Body, Controller, Get, Post, UseGuards } from '@nestjs/common';
import { CurrentUser } from '../common/decorators/current-user.decorator.js';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard.js';
import { ProgressService } from './progress.service.js';
import { UpsertProgressDto } from './upsert-progress.dto.js';

@Controller('progress')
@UseGuards(JwtAuthGuard)
export class ProgressController {
  constructor(private readonly progressService: ProgressService) {}

  @Post()
  upsert(@CurrentUser() user: { userId: string }, @Body() body: UpsertProgressDto) {
    return this.progressService.upsert(user.userId, body);
  }

  @Get('mine')
  listMine(@CurrentUser() user: { userId: string }) {
    return this.progressService.listByUser(user.userId);
  }
}
