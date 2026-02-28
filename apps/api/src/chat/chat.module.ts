import { Module } from '@nestjs/common';
import { CapsulesModule } from '../capsules/capsules.module.js';
import { ChatController } from './chat.controller.js';
import { ChatService } from './chat.service.js';

@Module({
  imports: [CapsulesModule],
  controllers: [ChatController],
  providers: [ChatService],
})
export class ChatModule {}
