import { Global, Module } from '@nestjs/common';
import { PineconeService } from './pinecone.service.js';

@Global()
@Module({
  providers: [PineconeService],
  exports: [PineconeService],
})
export class PineconeModule {}
