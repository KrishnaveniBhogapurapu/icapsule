import { Body, Controller, Param, Post, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { CurrentUser } from '../common/decorators/current-user.decorator.js';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard.js';
import { ChatQueryDto } from './chat-query.dto.js';
import { ChatService } from './chat.service.js';

@Controller('chat')
@UseGuards(JwtAuthGuard)
export class ChatController {
  constructor(private readonly chatService: ChatService) {}

  @Post('capsules/:capsuleId')
  @Throttle({ default: { ttl: 60_000, limit: 20 } })
  query(
    @CurrentUser() user: { userId: string },
    @Param('capsuleId') capsuleId: string,
    @Body() body: ChatQueryDto,
  ) {
    return this.chatService.chat(user.userId, capsuleId, body.message, body.topK ?? 5);
  }

  @Post('items/:itemId')
  @Throttle({ default: { ttl: 60_000, limit: 20 } })
  queryItem(
    @CurrentUser() user: { userId: string },
    @Param('itemId') itemId: string,
    @Body() body: ChatQueryDto,
  ) {
    return this.chatService.chatOnItem(user.userId, itemId, body.message, body.topK ?? 5);
  }
}
