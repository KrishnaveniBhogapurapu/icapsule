import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Pinecone } from '@pinecone-database/pinecone';

@Injectable()
export class PineconeService {
  private readonly indexName: string;
  private readonly client: Pinecone;

  constructor(private readonly config: ConfigService) {
    this.indexName = this.config.getOrThrow<string>('PINECONE_INDEX');
    this.client = new Pinecone({
      apiKey: this.config.getOrThrow<string>('PINECONE_API_KEY'),
    });
  }

  getNamespace(userId: string) {
    return this.client.Index(this.indexName).namespace(`user-${userId}`);
  }

  getResourceNamespace(resourceId: string) {
    return this.client.Index(this.indexName).namespace(`resource-${resourceId}`);
  }
}
