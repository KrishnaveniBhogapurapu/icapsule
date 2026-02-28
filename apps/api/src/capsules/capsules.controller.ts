import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { CurrentUser } from '../common/decorators/current-user.decorator.js';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard.js';
import { CapsulesService } from './capsules.service.js';
import { CreateCoverUploadUrlDto } from './create-cover-upload-url.dto.js';
import { CreateCapsuleDto } from './create-capsule.dto.js';
import { UpdateCapsuleDto } from './update-capsule.dto.js';

@Controller('capsules')
export class CapsulesController {
  constructor(private readonly capsulesService: CapsulesService) {}

  @UseGuards(JwtAuthGuard)
  @Post()
  create(@CurrentUser() user: { userId: string }, @Body() body: CreateCapsuleDto) {
    return this.capsulesService.create(user.userId, body);
  }

  @UseGuards(JwtAuthGuard)
  @Get('mine')
  listMine(@CurrentUser() user: { userId: string }) {
    return this.capsulesService.listMine(user.userId);
  }

  @Get('published')
  listPublished() {
    return this.capsulesService.listPublished();
  }

  @Get('published/:capsuleId')
  getPublishedById(@Param('capsuleId') capsuleId: string) {
    return this.capsulesService.getPublishedById(capsuleId);
  }

  @UseGuards(JwtAuthGuard)
  @Patch(':capsuleId')
  update(
    @CurrentUser() user: { userId: string },
    @Param('capsuleId') capsuleId: string,
    @Body() body: UpdateCapsuleDto,
  ) {
    return this.capsulesService.update(capsuleId, user.userId, body);
  }

  @UseGuards(JwtAuthGuard)
  @Post(':capsuleId/cover-upload-url')
  createCoverUploadUrl(
    @CurrentUser() user: { userId: string },
    @Param('capsuleId') capsuleId: string,
    @Body() body: CreateCoverUploadUrlDto,
  ) {
    return this.capsulesService.createCoverUploadUrl(user.userId, capsuleId, body);
  }

  @UseGuards(JwtAuthGuard)
  @Delete(':capsuleId')
  remove(@CurrentUser() user: { userId: string }, @Param('capsuleId') capsuleId: string) {
    return this.capsulesService.remove(capsuleId, user.userId);
  }
}
