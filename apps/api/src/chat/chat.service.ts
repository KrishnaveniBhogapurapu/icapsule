import { ChatOpenAI, OpenAIEmbeddings } from '@langchain/openai';
import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { desc, eq } from 'drizzle-orm';
import { CapsulesService } from '../capsules/capsules.service.js';
import { DatabaseService } from '../database/database.service.js';
import { chatMessages, items } from '../database/schema.js';
import { PineconeService } from '../pinecone/pinecone.service.js';

@Injectable()
export class ChatService {
  private readonly logger = new Logger(ChatService.name);
  private readonly llm: ChatOpenAI;
  private readonly embeddings: OpenAIEmbeddings;

  constructor(
    private readonly config: ConfigService,
    private readonly capsulesService: CapsulesService,
    private readonly pinecone: PineconeService,
    private readonly database: DatabaseService,
  ) {
    this.llm = new ChatOpenAI({
      apiKey: this.config.getOrThrow<string>('OPENAI_API_KEY'),
      model: this.config.get<string>('OPENAI_CHAT_MODEL', 'gpt-4.1-mini'),
      temperature: 0.2,
    });

    this.embeddings = new OpenAIEmbeddings({
      apiKey: this.config.getOrThrow<string>('OPENAI_API_KEY'),
      model: this.config.get<string>('OPENAI_EMBEDDING_MODEL', 'text-embedding-3-small'),
    });
  }

  async chat(userId: string, capsuleId: string, message: string, topK: number) {
    this.logger.log(`chat_capsule_attempt userId=${userId} capsuleId=${capsuleId} topK=${topK}`);
    await this.capsulesService.ensureOwnership(capsuleId, userId);

    const queryVector = await this.embeddings.embedQuery(message);
    const readyItems = await this.database.db
      .select({ id: items.id })
      .from(items)
      .where(eq(items.capsuleId, capsuleId));

    const matches = await this.queryAcrossResourceNamespaces({
      userId,
      capsuleId,
      itemIds: readyItems.map((item) => item.id),
      queryVector,
      topK,
    });

    const context = this.buildContext(matches);
    this.logger.log(`chat_capsule_context userId=${userId} capsuleId=${capsuleId} matches=${matches.length}`);

    const recentMessages = await this.database.db
      .select()
      .from(chatMessages)
      .where(eq(chatMessages.capsuleId, capsuleId))
      .orderBy(desc(chatMessages.createdAt))
      .limit(6);

    const history = [...recentMessages].reverse().map((m) => `${m.role.toUpperCase()}: ${m.content}`).join('\n');

    const currentDate = this.getCurrentDateLabel();
    const prompt = `You are iCapsule AI. Use only the supplied capsule context and conversation history.\n\nCurrent date: ${currentDate}\n\nConversation:\n${history || 'No prior history.'}\n\nContext:\n${context || 'No relevant context found in this capsule.'}\n\nUser question: ${message}\n\nRules:\n- Be accurate and concise.\n- If context is insufficient, say what is missing.\n- Interpret relative dates (today, tomorrow, next month, last week) strictly from Current date above, not from document months.\n- Return plain text only.\n- Do not include inline chunk/source citation markers such as [Chunk 1] or [Source 1].`;

    const response = await this.llm.invoke(prompt);
    const rawAnswer = typeof response.content === 'string' ? response.content : JSON.stringify(response.content);
    const answer = this.stripInlineChunkCitations(rawAnswer);

    await this.database.db.insert(chatMessages).values([
      {
        userId,
        capsuleId,
        role: 'user',
        content: message,
      },
      {
        userId,
        capsuleId,
        role: 'assistant',
        content: answer,
      },
    ]);
    this.logger.log(`chat_capsule_success userId=${userId} capsuleId=${capsuleId}`);

    return {
      answer,
      citations: matches.map((m) => ({
        id: m.id,
        score: m.score,
        title: m.metadata?.title,
        itemId: m.metadata?.item_id ?? m.metadata?.resource_id,
      })),
    };
  }

  async chatOnItem(userId: string, itemId: string, message: string, topK: number) {
    this.logger.log(`chat_item_attempt userId=${userId} itemId=${itemId} topK=${topK}`);
    const [item] = await this.database.db
      .select()
      .from(items)
      .where(eq(items.id, itemId))
      .limit(1);

    if (!item) {
      this.logger.warn(`chat_item_not_found userId=${userId} itemId=${itemId}`);
      throw new NotFoundException('Item not found');
    }

    await this.capsulesService.ensureOwnership(item.capsuleId, userId);

    if (item.processingStatus !== 'ready') {
      this.logger.warn(`chat_item_not_ready userId=${userId} itemId=${itemId} status=${item.processingStatus}`);
      throw new BadRequestException('Ask is unavailable until transcript, summary, and embeddings are ready.');
    }

    const queryVector = await this.embeddings.embedQuery(message);
    const namespace = this.pinecone.getResourceNamespace(item.id);

    const result = await namespace.query({
      vector: queryVector,
      topK,
      includeMetadata: true,
      filter: {
        user_id: { $eq: userId },
        capsule_id: { $eq: item.capsuleId },
        item_id: { $eq: item.id },
      },
    });

    const matches = result.matches ?? [];
    if (matches.length === 0) {
      this.logger.warn(`chat_item_no_embeddings userId=${userId} itemId=${itemId}`);
      throw new BadRequestException('Ask is unavailable because embeddings are missing for this resource.');
    }

    const context = this.buildContext(matches);
    const currentDate = this.getCurrentDateLabel();
    const prompt = `You are iCapsule AI. Use only the supplied item context.\n\nCurrent date: ${currentDate}\n\nContext:\n${context}\n\nUser question: ${message}\n\nRules:\n- Answer using only this item context.\n- If context is insufficient, say so explicitly.\n- Interpret relative dates (today, tomorrow, next month, last week) strictly from Current date above, not from document months.\n- Return plain text only.\n- Do not include inline chunk/source citation markers such as [Chunk 1] or [Source 1].`;

    const response = await this.llm.invoke(prompt);
    const rawAnswer = typeof response.content === 'string' ? response.content : JSON.stringify(response.content);
    const answer = this.stripInlineChunkCitations(rawAnswer);
    this.logger.log(`chat_item_success userId=${userId} itemId=${itemId} matches=${matches.length}`);

    return {
      answer,
      citations: matches.map((m) => ({
        id: m.id,
        score: m.score,
        title: m.metadata?.title,
        itemId: m.metadata?.item_id ?? m.metadata?.resource_id,
      })),
    };
  }

  private async queryAcrossResourceNamespaces(input: {
    userId: string;
    capsuleId: string;
    itemIds: string[];
    queryVector: number[];
    topK: number;
  }) {
    const settled = await Promise.allSettled(
      input.itemIds.map((itemId) => this.pinecone.getResourceNamespace(itemId).query({
        vector: input.queryVector,
        topK: Math.min(input.topK, 5),
        includeMetadata: true,
        filter: {
          user_id: { $eq: input.userId },
          capsule_id: { $eq: input.capsuleId },
          item_id: { $eq: itemId },
        },
      })),
    );

    const merged: Array<{
      id: string;
      score?: number;
      metadata?: Record<string, unknown>;
    }> = [];

    for (const entry of settled) {
      if (entry.status !== 'fulfilled') continue;
      merged.push(...((entry.value.matches ?? []) as Array<{
        id: string;
        score?: number;
        metadata?: Record<string, unknown>;
      }>));
    }

    return merged
      .sort((a, b) => (b.score ?? 0) - (a.score ?? 0))
      .slice(0, input.topK);
  }

  private buildContext(matches: Array<{
    id: string;
    score?: number;
    metadata?: Record<string, unknown>;
  }>) {
    return matches
      .map((m, idx) => {
        const text = String(m.metadata?.textChunk ?? m.metadata?.content ?? '');
        const title = String(m.metadata?.title ?? 'Untitled');
        return `Source ${idx + 1} | ${title}\n${text}`;
      })
      .join('\n\n');
  }

  private stripInlineChunkCitations(answer: string) {
    return answer
      .replace(/\s*\[((?:(?:Chunk|Source)\s+\d+\s*)(?:,\s*(?:Chunk|Source)?\s*\d+\s*)*)\]\s*/gi, ' ')
      .replace(/[ \t]{2,}/g, ' ')
      .trim();
  }

  private getCurrentDateLabel() {
    return new Date().toISOString().slice(0, 10);
  }
}
