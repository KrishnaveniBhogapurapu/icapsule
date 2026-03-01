import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bull';
import { EMBEDDINGS_QUEUE_NAME } from './embeddings.queue.js';
import { EmbeddingsProcessor } from './embeddings.processor.js';
import { EmbeddingsService } from './embeddings.service.js';

@Module({
  imports: [
    BullModule.registerQueue({
      name: EMBEDDINGS_QUEUE_NAME,
    }),
  ],
  providers: [EmbeddingsService, EmbeddingsProcessor],
  exports: [EmbeddingsService],
})
export class EmbeddingsModule {}
