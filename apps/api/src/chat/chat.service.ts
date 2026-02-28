import { ChatOpenAI, OpenAIEmbeddings } from '@langchain/openai';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { desc, eq } from 'drizzle-orm';
import { CapsulesService } from '../capsules/capsules.service.js';
import { DatabaseService } from '../database/database.service.js';
import { chatMessages } from '../database/schema.js';
import { PineconeService } from '../pinecone/pinecone.service.js';

@Injectable()
export class ChatService {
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
    await this.capsulesService.ensureOwnership(capsuleId, userId);

    const namespace = this.pinecone.getNamespace(userId);
    const queryVector = await this.embeddings.embedQuery(message);

    const result = await namespace.query({
      vector: queryVector,
      topK,
      includeMetadata: true,
      filter: {
        capsule_id: { $eq: capsuleId },
        user_id: { $eq: userId },
      },
    });

    const matches = result.matches ?? [];
    const context = matches
      .map((m, idx) => {
        const text = String(m.metadata?.content ?? '');
        const title = String(m.metadata?.title ?? 'Untitled');
        return `[Chunk ${idx + 1} | ${title}]\n${text}`;
      })
      .join('\n\n');

    const recentMessages = await this.database.db
      .select()
      .from(chatMessages)
      .where(eq(chatMessages.capsuleId, capsuleId))
      .orderBy(desc(chatMessages.createdAt))
      .limit(6);

    const history = [...recentMessages].reverse().map((m) => `${m.role.toUpperCase()}: ${m.content}`).join('\n');

    const prompt = `You are iCapsule AI. Use only the supplied capsule context and conversation history.\n\nConversation:\n${history || 'No prior history.'}\n\nContext:\n${context || 'No relevant context found in this capsule.'}\n\nUser question: ${message}\n\nRules:\n- Be accurate and concise.\n- If context is insufficient, say what is missing.\n- Cite chunk numbers in square brackets when possible.`;

    const response = await this.llm.invoke(prompt);
    const answer = typeof response.content === 'string' ? response.content : JSON.stringify(response.content);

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

    return {
      answer,
      citations: matches.map((m) => ({
        id: m.id,
        score: m.score,
        title: m.metadata?.title,
        itemId: m.metadata?.item_id,
      })),
    };
  }
}
