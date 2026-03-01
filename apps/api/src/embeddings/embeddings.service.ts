import { ChatOpenAI, OpenAIEmbeddings } from '@langchain/openai';
import { Readability } from '@mozilla/readability';
import { Injectable, Logger } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bull';
import { ConfigService } from '@nestjs/config';
import { GetObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { and, eq } from 'drizzle-orm';
import { JSDOM } from 'jsdom';
import { Queue } from 'bull';
import { DatabaseService } from '../database/database.service.js';
import { embeddingChunks, items } from '../database/schema.js';
import { PineconeService } from '../pinecone/pinecone.service.js';
import { RetryableTranscriptError } from './embeddings.errors.js';
import {
  EMBEDDINGS_QUEUE_NAME,
  PROCESS_RESOURCE_INGEST_JOB,
  PROCESS_YOUTUBE_TRANSCRIPT_JOB,
  ProcessResourceIngestJobPayload,
  ProcessYoutubeTranscriptJobPayload,
} from './embeddings.queue.js';
import {
  chunkTranscriptByTokenEstimate,
  upsertTranscriptEmbeddingsToPinecone,
} from './pinecone-embedding.util.js';
import { fetchYoutubeTranscript } from './youtube-transcript.util.js';

export interface IngestInput {
  userId: string;
  capsuleId: string;
  resourceId: string;
  itemType: 'youtube' | 'article' | 'document';
  title: string;
  sourceUrl?: string | null;
  filePath?: string | null;
  fileMimeType?: string | null;
  fileName?: string | null;
  videoId?: string | null;
}

type ItemProcessingStatus =
  | 'pending'
  | 'processing'
  | 'ready'
  | 'failed_invalid_video'
  | 'failed_no_transcript'
  | 'failed_transcript_too_short'
  | 'failed_embedding'
  | 'failed_processing';

type StudyArtifacts = {
  summary: string;
  highlights: string[];
  keywords: string[];
};

@Injectable()
export class EmbeddingsService {
  private readonly logger = new Logger(EmbeddingsService.name);
  private readonly embeddings: OpenAIEmbeddings;
  private readonly llm: ChatOpenAI;
  private s3Client: S3Client | null = null;

  private readonly minTranscriptCharacters = 200;
  private readonly jobAttempts: number;
  private readonly jobBackoffMs: number;

  constructor(
    private readonly config: ConfigService,
    private readonly pinecone: PineconeService,
    private readonly database: DatabaseService,
    @InjectQueue(EMBEDDINGS_QUEUE_NAME)
    private readonly embeddingsQueue: Queue,
  ) {
    this.embeddings = new OpenAIEmbeddings({
      apiKey: this.config.getOrThrow<string>('OPENAI_API_KEY'),
      model: this.config.get<string>('OPENAI_EMBEDDING_MODEL', 'text-embedding-3-small'),
    });

    this.llm = new ChatOpenAI({
      apiKey: this.config.getOrThrow<string>('OPENAI_API_KEY'),
      model: this.config.get<string>('OPENAI_CHAT_MODEL', 'gpt-4.1-mini'),
      temperature: 0.2,
    });

    this.jobAttempts = Math.max(1, Number(this.config.get<string>('TRANSCRIPT_JOB_MAX_ATTEMPTS', '3')));
    this.jobBackoffMs = Math.max(500, Number(this.config.get<string>('TRANSCRIPT_JOB_BACKOFF_MS', '2000')));
  }

  async enqueueIngestion(input: IngestInput) {
    try {
      if (input.itemType === 'youtube') {
        if (!input.videoId) {
          await this.updateProcessingState(input.resourceId, 'failed_invalid_video', 'Missing YouTube video ID for transcript job.');
          return;
        }

        const payload: ProcessYoutubeTranscriptJobPayload = {
          resourceId: input.resourceId,
          videoId: input.videoId,
          userId: input.userId,
          capsuleId: input.capsuleId,
          sourceUrl: input.sourceUrl,
          title: input.title,
        };

        await this.embeddingsQueue.add(PROCESS_YOUTUBE_TRANSCRIPT_JOB, payload, {
          jobId: `${PROCESS_YOUTUBE_TRANSCRIPT_JOB}:${input.resourceId}`,
          attempts: this.jobAttempts,
          backoff: {
            type: 'exponential',
            delay: this.jobBackoffMs,
          },
          removeOnComplete: 1000,
          removeOnFail: 3000,
        });

        return;
      }

      const payload: ProcessResourceIngestJobPayload = {
        resourceId: input.resourceId,
        itemType: input.itemType,
        userId: input.userId,
        capsuleId: input.capsuleId,
        title: input.title,
        sourceUrl: input.sourceUrl,
        filePath: input.filePath,
        fileMimeType: input.fileMimeType,
        fileName: input.fileName,
      };

      await this.embeddingsQueue.add(PROCESS_RESOURCE_INGEST_JOB, payload, {
        jobId: `${PROCESS_RESOURCE_INGEST_JOB}:${input.resourceId}`,
        attempts: 1,
        removeOnComplete: 1000,
        removeOnFail: 3000,
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to enqueue ingestion job';
      this.logger.error(
        `[${input.resourceId}] queue_enqueue_failed: ${message}`,
        error instanceof Error ? error.stack : undefined,
      );
      throw new Error(`Queue enqueue failed: ${message}`);
    }
  }

  async processYoutubeTranscriptJob(payload: ProcessYoutubeTranscriptJobPayload) {
    return this.processIngestion({
      userId: payload.userId,
      capsuleId: payload.capsuleId,
      resourceId: payload.resourceId,
      itemType: 'youtube',
      title: payload.title,
      sourceUrl: payload.sourceUrl,
      videoId: payload.videoId,
    });
  }

  async processResourceIngestJob(payload: ProcessResourceIngestJobPayload) {
    return this.processIngestion({
      userId: payload.userId,
      capsuleId: payload.capsuleId,
      resourceId: payload.resourceId,
      itemType: payload.itemType,
      title: payload.title,
      sourceUrl: payload.sourceUrl,
      filePath: payload.filePath,
      fileMimeType: payload.fileMimeType,
      fileName: payload.fileName,
    });
  }

  async processIngestion(input: IngestInput) {
    await this.updateProcessingState(input.resourceId, 'processing', '');

    try {
      let transcript = '';
      let resolvedVideoId = input.videoId?.trim();

      if (input.itemType === 'youtube') {
        const youtube = await this.extractYoutubeTranscriptStrict(input);
        if (!youtube.ok) {
          await this.updateProcessingState(input.resourceId, youtube.status, youtube.error);
          return;
        }

        transcript = youtube.transcript;
        resolvedVideoId = youtube.videoId;
      } else {
        transcript = await this.extractText(input);
      }

      const normalizedTranscript = this.normalizeText(transcript);
      if (!normalizedTranscript) {
        await this.updateProcessingState(input.resourceId, 'failed_no_transcript', 'No transcript/content extracted.');
        return;
      }

      if (normalizedTranscript.length < this.minTranscriptCharacters) {
        await this.updateProcessingState(
          input.resourceId,
          'failed_transcript_too_short',
          `Transcript too short (${normalizedTranscript.length} chars). Minimum is ${this.minTranscriptCharacters}.`,
        );
        return;
      }

      await this.database.db
        .update(items)
        .set({
          transcriptText: normalizedTranscript,
          processingError: '',
          processingStatus: 'processing',
          videoId: resolvedVideoId,
        })
        .where(eq(items.id, input.resourceId));
      this.logStage(input.resourceId, 'transcript_saved');

      const artifacts = await this.generateStudyArtifacts(normalizedTranscript);
      await this.database.db
        .update(items)
        .set({
          summaryText: artifacts.summary,
          highlightsJson: JSON.stringify(artifacts.highlights),
          keywordsJson: JSON.stringify(artifacts.keywords),
          processingError: '',
        })
        .where(eq(items.id, input.resourceId));
      this.logStage(input.resourceId, 'summary_generated');

      try {
        const chunks = chunkTranscriptByTokenEstimate(normalizedTranscript, {
          minTokensPerChunk: 500,
          maxTokensPerChunk: 900,
          overlapTokens: 120,
        });

        if (chunks.length === 0) {
          await this.updateProcessingState(input.resourceId, 'failed_embedding', 'No transcript chunks generated for embeddings.');
          return;
        }

        await this.deleteItemEmbeddings(input.userId, input.resourceId);

        const namespace = this.pinecone.getResourceNamespace(input.resourceId);
        const records = await upsertTranscriptEmbeddingsToPinecone({
          embeddings: this.embeddings,
          namespace,
          resourceId: input.resourceId,
          videoId: resolvedVideoId ?? '',
          userId: input.userId,
          capsuleId: input.capsuleId,
          itemType: input.itemType,
          title: input.title,
          chunks,
        });

        if (records.length === 0) {
          await this.updateProcessingState(input.resourceId, 'failed_embedding', 'No embeddings created for transcript chunks.');
          return;
        }

        await this.database.db.insert(embeddingChunks).values(
          records.map((record) => {
            const metadata = record.metadata ?? {};
            const chunkIndex = Number(metadata.chunk_index ?? 0);
            const textChunk = String(metadata.textChunk ?? '');

            return {
              userId: input.userId,
              capsuleId: input.capsuleId,
              itemId: input.resourceId,
              pineconeId: record.id,
              chunkIndex,
              contentPreview: textChunk.slice(0, 400),
              metadataJson: JSON.stringify(metadata),
            };
          }),
        );
      } catch (embeddingError) {
        const message = embeddingError instanceof Error ? embeddingError.message : 'Embedding generation failed';
        await this.updateProcessingState(input.resourceId, 'failed_embedding', message);
        this.logger.error(`[${input.resourceId}] embeddings_failed: ${message}`, embeddingError instanceof Error ? embeddingError.stack : undefined);
        return;
      }

      this.logStage(input.resourceId, 'embeddings_created');
      await this.updateProcessingState(input.resourceId, 'ready', '');
    } catch (error) {
      if (error instanceof RetryableTranscriptError) {
        this.logger.warn(`[${input.resourceId}] retryable_transcript_error: ${error.message}`);
        throw error;
      }

      const message = error instanceof Error ? error.message : 'Unknown processing error';
      await this.updateProcessingState(input.resourceId, 'failed_processing', message);
      this.logger.error(`[${input.resourceId}] processing_failed: ${message}`, error instanceof Error ? error.stack : undefined);
    }
  }

  async markFailedProcessing(resourceId: string, reason: string, status: ItemProcessingStatus = 'failed_processing') {
    await this.updateProcessingState(resourceId, status, reason);
  }

  async deleteItemEmbeddings(userId: string, itemId: string) {
    const existing = await this.database.db
      .select({ pineconeId: embeddingChunks.pineconeId })
      .from(embeddingChunks)
      .where(and(eq(embeddingChunks.userId, userId), eq(embeddingChunks.itemId, itemId)));

    if (existing.length > 0) {
      const resourceNamespace = this.pinecone.getResourceNamespace(itemId);
      const legacyUserNamespace = this.pinecone.getNamespace(userId);

      await Promise.allSettled([
        resourceNamespace.deleteMany(existing.map((x) => x.pineconeId)),
        legacyUserNamespace.deleteMany(existing.map((x) => x.pineconeId)),
      ]);
    }

    await this.database.db
      .delete(embeddingChunks)
      .where(and(eq(embeddingChunks.userId, userId), eq(embeddingChunks.itemId, itemId)));
  }

  private async generateStudyArtifacts(transcript: string): Promise<StudyArtifacts> {
    const excerpt = transcript.slice(0, 14000);
    const prompt = `You are a study assistant. Use the transcript only and return JSON.

Schema:
{
  "summary": string,
  "highlights": string[],
  "keywords": string[]
}

Rules:
- summary: 2-4 concise sentences.
- highlights: 4-8 factual bullets.
- keywords: 5-12 short keywords.
- No markdown, no extra keys.

Transcript:
${excerpt}`;

    const response = await this.llm.invoke(prompt);
    const content = typeof response.content === 'string' ? response.content : JSON.stringify(response.content);
    const parsed = this.safeJsonParse(content);

    const summary = this.coerceString(parsed.summary).trim();
    const highlights = this.coerceStringArray(parsed.highlights, 8);
    const keywords = this.coerceStringArray(parsed.keywords, 12);

    if (!summary) {
      throw new Error('Summary generation returned empty output');
    }
    if (highlights.length === 0) {
      throw new Error('Highlights generation returned empty output');
    }
    if (keywords.length === 0) {
      throw new Error('Keywords generation returned empty output');
    }

    return {
      summary,
      highlights,
      keywords,
    };
  }

  private async extractYoutubeTranscriptStrict(input: IngestInput): Promise<
    | { ok: true; transcript: string; videoId: string }
    | { ok: false; status: ItemProcessingStatus; error: string }
  > {
    const videoId = this.resolveYoutubeVideoId(input.videoId ?? null, input.sourceUrl ?? null);
    if (!videoId) {
      return {
        ok: false,
        status: 'failed_invalid_video',
        error: 'Invalid YouTube video ID.',
      };
    }

    const youtubeApiKey = this.config.get<string>('YOUTUBE_API_KEY');
    if (!youtubeApiKey) {
      return {
        ok: false,
        status: 'failed_processing',
        error: 'YOUTUBE_API_KEY is not configured for YouTube validation.',
      };
    }

    const exists = await this.validateYoutubeVideoExists(videoId, youtubeApiKey);
    if (!exists) {
      return {
        ok: false,
        status: 'failed_invalid_video',
        error: `Video ${videoId} not found on YouTube.`,
      };
    }
    this.logStage(input.resourceId, 'video_validation_success');

    const serpApiKey = this.config.get<string>('SERPAPI_API_KEY');
    if (!serpApiKey) {
      return {
        ok: false,
        status: 'failed_processing',
        error: 'SERPAPI_API_KEY is not configured for YouTube transcript extraction.',
      };
    }

    const transcriptResult = await fetchYoutubeTranscript(videoId, serpApiKey);
    if (!transcriptResult.ok) {
      return {
        ok: false,
        status: 'failed_no_transcript',
        error: `Transcript not available for video ${videoId}.`,
      };
    }

    this.logStage(input.resourceId, 'captions_found');
    return {
      ok: true,
      transcript: transcriptResult.transcript,
      videoId,
    };
  }

  private async validateYoutubeVideoExists(videoId: string, apiKey: string) {
    const params = new URLSearchParams({
      part: 'id',
      id: videoId,
      key: apiKey,
    });

    let response: Response;
    try {
      response = await fetch(`https://www.googleapis.com/youtube/v3/videos?${params.toString()}`);
    } catch (error) {
      throw new RetryableTranscriptError(`YouTube validation network error: ${error instanceof Error ? error.message : String(error)}`);
    }

    if (!response.ok) {
      const body = await response.text();

      if ([408, 425, 429, 500, 502, 503, 504].includes(response.status)) {
        throw new RetryableTranscriptError(`YouTube validation retryable error (${response.status}): ${body}`);
      }

      this.logger.error(`[youtube:${videoId}] video validation API error ${response.status}: ${body}`);
      throw new Error(`YouTube video validation failed (${response.status})`);
    }

    const data = (await response.json()) as { items?: Array<{ id?: string }> };
    return Boolean(data.items?.some((item) => item.id === videoId));
  }

  private resolveYoutubeVideoId(explicitVideoId: string | null, sourceUrl: string | null) {
    const explicit = explicitVideoId?.trim();
    if (explicit && this.isValidYoutubeVideoId(explicit)) {
      return explicit;
    }

    if (!sourceUrl) return null;

    try {
      const parsed = new URL(sourceUrl);
      const hostname = parsed.hostname.toLowerCase();

      if (hostname.includes('youtu.be')) {
        const candidate = parsed.pathname.split('/').filter(Boolean)[0]?.trim() ?? '';
        return this.isValidYoutubeVideoId(candidate) ? candidate : null;
      }

      if (hostname.includes('youtube.com')) {
        const queryId = parsed.searchParams.get('v')?.trim() ?? '';
        if (this.isValidYoutubeVideoId(queryId)) {
          return queryId;
        }

        if (parsed.pathname.startsWith('/embed/')) {
          const embedded = parsed.pathname.split('/').filter(Boolean)[1]?.trim() ?? '';
          return this.isValidYoutubeVideoId(embedded) ? embedded : null;
        }

        if (parsed.pathname.startsWith('/shorts/')) {
          const embedded = parsed.pathname.split('/').filter(Boolean)[1]?.trim() ?? '';
          return this.isValidYoutubeVideoId(embedded) ? embedded : null;
        }
      }
    } catch {
      return null;
    }

    return null;
  }

  private isValidYoutubeVideoId(value: string) {
    return /^[a-zA-Z0-9_-]{11}$/.test(value);
  }

  private async extractText(input: IngestInput) {
    switch (input.itemType) {
      case 'article':
        if (!input.sourceUrl) return '';
        return this.extractArticle(input.sourceUrl);
      case 'youtube':
        return '';
      case 'document':
        return this.extractDocumentText(input);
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

  private async extractTextFromLocalPath(filePath: string) {
    const fs = await import('node:fs/promises');
    return fs.readFile(filePath, 'utf8');
  }

  private async extractTextFromUrl(url: string) {
    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`Failed to fetch text document from URL: ${response.status}`);
    }
    return response.text();
  }

  private async extractTextFromS3(filePath: string) {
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
    return Buffer.from(bytes).toString('utf8');
  }

  private async extractDocumentText(input: IngestInput) {
    const mime = input.fileMimeType?.toLowerCase().trim() ?? '';
    const name = input.fileName?.toLowerCase().trim() ?? '';
    const wantsText = (
      mime.startsWith('text/plain')
      || mime.startsWith('text/markdown')
      || mime.startsWith('text/x-markdown')
      || mime.startsWith('text/csv')
      || mime.startsWith('text/x-csv')
      || mime === 'application/csv'
      || mime === 'application/vnd.ms-excel'
      || name.endsWith('.txt')
      || name.endsWith('.md')
      || name.endsWith('.markdown')
      || name.endsWith('.csv')
    );
    const wantsPdf = mime.startsWith('application/pdf') || name.endsWith('.pdf') || (!mime && !name);

    if (!wantsText && !wantsPdf) {
      throw new Error(`Unsupported document type for ingestion: ${mime || name || 'unknown'}`);
    }

    if (wantsText) {
      if (input.filePath?.startsWith('s3://')) {
        return this.extractTextFromS3(input.filePath);
      }
      if (input.filePath) {
        return this.extractTextFromLocalPath(input.filePath);
      }
      if (input.sourceUrl) {
        return this.extractTextFromUrl(input.sourceUrl);
      }
      return '';
    }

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

  private normalizeText(value: string) {
    return value
      .replace(/\r\n?/g, '\n')
      .replace(/[ \t\f\v]+/g, ' ')
      .replace(/\n{3,}/g, '\n\n')
      .replace(/&amp;/g, '&')
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'")
      .trim();
  }

  private safeJsonParse(input: string) {
    const trimmed = input.trim();
    const start = trimmed.indexOf('{');
    const end = trimmed.lastIndexOf('}');
    if (start === -1 || end === -1 || end <= start) return {} as Record<string, unknown>;

    try {
      return JSON.parse(trimmed.slice(start, end + 1)) as Record<string, unknown>;
    } catch {
      return {} as Record<string, unknown>;
    }
  }

  private coerceString(value: unknown) {
    return typeof value === 'string' ? value : '';
  }

  private coerceStringArray(value: unknown, max: number) {
    if (!Array.isArray(value)) return [];

    const seen = new Set<string>();
    const items: string[] = [];

    for (const next of value) {
      if (typeof next !== 'string') continue;
      const normalized = next.trim();
      if (!normalized) continue;
      if (seen.has(normalized.toLowerCase())) continue;
      seen.add(normalized.toLowerCase());
      items.push(normalized);
      if (items.length >= max) break;
    }

    return items;
  }

  private async updateProcessingState(resourceId: string, status: ItemProcessingStatus, error: string) {
    await this.database.db
      .update(items)
      .set({
        processingStatus: status,
        processingError: error,
      })
      .where(eq(items.id, resourceId));
  }

  private logStage(resourceId: string, stage: string) {
    this.logger.log(`[${resourceId}] ${stage}`);
  }
}
