import { Body, Controller, Delete, Get, Param, Post, UseGuards } from '@nestjs/common';
import { CurrentUser } from '../common/decorators/current-user.decorator.js';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard.js';
import { CreateItemDto } from './create-item.dto.js';
import { CreateUploadUrlDto } from './create-upload-url.dto.js';
import { ItemsService } from './items.service.js';

@Controller('items')
@UseGuards(JwtAuthGuard)
export class ItemsController {
  constructor(private readonly itemsService: ItemsService) {}

  @Post()
  create(@CurrentUser() user: { userId: string }, @Body() body: CreateItemDto) {
    return this.itemsService.create(user.userId, body);
  }

  @Post('upload-url')
  createUploadUrl(@CurrentUser() user: { userId: string }, @Body() body: CreateUploadUrlDto) {
    return this.itemsService.createUploadUrl(user.userId, body);
  }

  @Get('capsule/:capsuleId')
  list(@CurrentUser() user: { userId: string }, @Param('capsuleId') capsuleId: string) {
    return this.itemsService.listByCapsule(user.userId, capsuleId);
  }

  @Get(':itemId/download-url')
  getDownloadUrl(@CurrentUser() user: { userId: string }, @Param('itemId') itemId: string) {
    return this.itemsService.getDownloadUrl(user.userId, itemId);
  }

  @Delete(':itemId')
  remove(@CurrentUser() user: { userId: string }, @Param('itemId') itemId: string) {
    return this.itemsService.remove(user.userId, itemId);
  }
}
