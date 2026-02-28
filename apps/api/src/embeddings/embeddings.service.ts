import { RecursiveCharacterTextSplitter } from '@langchain/textsplitters';
import { OpenAIEmbeddings } from '@langchain/openai';
import { Readability } from '@mozilla/readability';
import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { GetObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { and, eq } from 'drizzle-orm';
import { JSDOM } from 'jsdom';
import { v4 as uuidv4 } from 'uuid';
import { YoutubeTranscript } from 'youtube-transcript';
import { DatabaseService } from '../database/database.service.js';
import { embeddingChunks } from '../database/schema.js';
import { PineconeService } from '../pinecone/pinecone.service.js';

interface IngestInput {
  userId: string;
  capsuleId: string;
  itemId: string;
  itemType: 'youtube' | 'article' | 'document';
  title: string;
  sourceUrl?: string | null;
  filePath?: string | null;
}

@Injectable()
export class EmbeddingsService {
  private readonly logger = new Logger(EmbeddingsService.name);
  private readonly splitter = new RecursiveCharacterTextSplitter({
    chunkSize: 1000,
    chunkOverlap: 150,
  });

  private readonly embeddings: OpenAIEmbeddings;
  private s3Client: S3Client | null = null;

  constructor(
    private readonly config: ConfigService,
    private readonly pinecone: PineconeService,
    private readonly database: DatabaseService,
  ) {
    this.embeddings = new OpenAIEmbeddings({
      apiKey: this.config.getOrThrow<string>('OPENAI_API_KEY'),
      model: this.config.get<string>('OPENAI_EMBEDDING_MODEL', 'text-embedding-3-small'),
    });
  }

  async ingestItem(input: IngestInput) {
    const rawText = await this.extractText(input);
    if (!rawText.trim()) {
      this.logger.warn(`No text extracted for item ${input.itemId}`);
      return { chunksIngested: 0 };
    }

    await this.deleteItemEmbeddings(input.userId, input.itemId);

    const chunkDocs = await this.splitter.createDocuments([rawText]);
    if (chunkDocs.length === 0) {
      return { chunksIngested: 0 };
    }

    const texts = chunkDocs.map((doc) => doc.pageContent);
    const vectors = await this.embeddings.embedDocuments(texts);
    const namespace = this.pinecone.getNamespace(input.userId);

    const records = vectors.map((values, idx) => {
      const pineconeId = `${input.itemId}-${idx}-${uuidv4()}`;
      const chunkText = texts[idx] ?? '';

      return {
        id: pineconeId,
        values,
        metadata: {
          user_id: input.userId,
          capsule_id: input.capsuleId,
          item_id: input.itemId,
          item_type: input.itemType,
          title: input.title,
          content: chunkText,
          chunk_index: idx,
        },
      };
    });

    await namespace.upsert(records);

    await this.database.db.insert(embeddingChunks).values(
      records.map((record) => ({
        userId: input.userId,
        capsuleId: input.capsuleId,
        itemId: input.itemId,
        pineconeId: record.id,
        chunkIndex: Number(record.metadata.chunk_index),
        contentPreview: String(record.metadata.content).slice(0, 400),
        metadataJson: JSON.stringify(record.metadata),
      })),
    );

    return { chunksIngested: records.length };
  }

  async deleteItemEmbeddings(userId: string, itemId: string) {
    const existing = await this.database.db
      .select({ pineconeId: embeddingChunks.pineconeId })
      .from(embeddingChunks)
      .where(and(eq(embeddingChunks.userId, userId), eq(embeddingChunks.itemId, itemId)));

    if (existing.length > 0) {
      const namespace = this.pinecone.getNamespace(userId);
      await namespace.deleteMany(existing.map((x) => x.pineconeId));
    }

    await this.database.db
      .delete(embeddingChunks)
      .where(and(eq(embeddingChunks.userId, userId), eq(embeddingChunks.itemId, itemId)));
  }

  private async extractText(input: IngestInput) {
    switch (input.itemType) {
      case 'article':
        if (!input.sourceUrl) return '';
        return this.extractArticle(input.sourceUrl);
      case 'youtube':
        if (!input.sourceUrl) return '';
        return this.extractYoutubeTranscript(input.sourceUrl);
      case 'document':
        if (input.filePath?.startsWith('s3://')) {
          return this.extractPdfFromS3(input.filePath);
        }
        if (input.filePath) {
          return this.extractPdfFromLocalPath(input.filePath);
        }
        if (input.sourceUrl) {
          return this.extractPdfFromUrl(input.sourceUrl);
        }
        return '';
      default:
        return '';
    }
  }

  private async extractArticle(url: string) {
    const response = await fetch(url);
    const html = await response.text();
    const dom = new JSDOM(html, { url });
    const reader = new Readability(dom.window.document);
    const parsed = reader.parse();
    return `${parsed?.title ?? ''}\n\n${parsed?.textContent ?? ''}`;
  }

  private async extractYoutubeTranscript(url: string) {
    const transcript = await YoutubeTranscript.fetchTranscript(url);
    return transcript.map((x) => x.text).join(' ');
  }

  private async extractPdfFromLocalPath(filePath: string) {
    const fs = await import('node:fs/promises');
    const pdfParse = (await import('pdf-parse')).default;
    const buffer = await fs.readFile(filePath);
    const data = await pdfParse(buffer);
    return data.text;
  }

  private async extractPdfFromUrl(url: string) {
    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`Failed to fetch document from URL: ${response.status}`);
    }
    const pdfParse = (await import('pdf-parse')).default;
    const arrayBuffer = await response.arrayBuffer();
    const data = await pdfParse(Buffer.from(arrayBuffer));
    return data.text;
  }

  private async extractPdfFromS3(filePath: string) {
    const parsed = this.parseS3Path(filePath);
    if (!parsed) return '';

    const response = await this.getS3Client().send(
      new GetObjectCommand({
        Bucket: parsed.bucket,
        Key: parsed.key,
      }),
    );

    const bytes = await response.Body?.transformToByteArray();
    if (!bytes) return '';

    const pdfParse = (await import('pdf-parse')).default;
    const data = await pdfParse(Buffer.from(bytes));
    return data.text;
  }

  private parseS3Path(filePath: string): { bucket: string; key: string } | null {
    const match = /^s3:\/\/([^/]+)\/(.+)$/.exec(filePath);
    if (!match) return null;
    const bucket = match[1];
    const key = match[2];
    if (!bucket || !key) return null;
    return { bucket, key };
  }

  private getS3Client() {
    if (this.s3Client) return this.s3Client;

    const region = this.config.get<string>('SUPABASE_STORAGE_REGION')
      ?? this.config.get<string>('AWS_REGION');
    if (!region) {
      throw new Error('Storage region is required for document ingestion');
    }

    const accessKeyId = this.config.get<string>('SUPABASE_STORAGE_ACCESS_KEY_ID')
      ?? this.config.get<string>('AWS_ACCESS_KEY_ID');
    const secretAccessKey = this.config.get<string>('SUPABASE_STORAGE_SECRET_ACCESS_KEY')
      ?? this.config.get<string>('AWS_SECRET_ACCESS_KEY');
    const sessionToken = this.config.get<string>('SUPABASE_STORAGE_SESSION_TOKEN')
      ?? this.config.get<string>('AWS_SESSION_TOKEN');
    const endpoint = (
      this.config.get<string>('SUPABASE_STORAGE_ENDPOINT')
      ?? this.config.get<string>('AWS_S3_ENDPOINT')
    )?.replace(/\/+$/, '');

    this.s3Client = new S3Client({
      region,
      endpoint,
      forcePathStyle: Boolean(endpoint),
      credentials: accessKeyId && secretAccessKey
        ? { accessKeyId, secretAccessKey, sessionToken }
        : undefined,
    });

    return this.s3Client;
  }
}
