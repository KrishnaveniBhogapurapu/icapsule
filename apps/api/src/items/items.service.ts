import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  InternalServerErrorException,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { and, desc, eq } from 'drizzle-orm';
import { GetObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { CapsulesService } from '../capsules/capsules.service.js';
import { DatabaseService } from '../database/database.service.js';
import { items } from '../database/schema.js';
import { EmbeddingsService } from '../embeddings/embeddings.service.js';
import { CreateItemDto } from './create-item.dto.js';
import { CreateUploadUrlDto } from './create-upload-url.dto.js';

@Injectable()
export class ItemsService {
  private readonly logger = new Logger(ItemsService.name);
  private readonly maxUploadBytes = 100 * 1024 * 1024;
  private readonly uploadExpirySeconds = 900;
  private readonly downloadExpirySeconds = 900;
  private readonly youtubeVideoIdRegex = /^[a-zA-Z0-9_-]{11}$/;

  constructor(
    private readonly config: ConfigService,
    private readonly database: DatabaseService,
    private readonly capsulesService: CapsulesService,
    private readonly embeddingsService: EmbeddingsService,
  ) {}

  async createUploadUrl(userId: string, input: CreateUploadUrlDto) {
    this.logger.log(`create_item_upload_url_attempt userId=${userId} capsuleId=${input.capsuleId}`);
    await this.capsulesService.ensureOwnership(input.capsuleId, userId);

    this.validateUploadInput(input);
    const { bucket, region, endpoint } = this.getStorageConfig();

    const key = `${userId}/${input.capsuleId}/${Date.now()}-${this.sanitizeFileName(input.fileName)}`;
    const putCommand = new PutObjectCommand({
      Bucket: bucket,
      Key: key,
      ContentType: input.contentType,
    });

    const uploadUrl = await getSignedUrl(this.getS3Client(region, endpoint), putCommand, {
      expiresIn: this.uploadExpirySeconds,
    });
    this.logger.log(`create_item_upload_url_success userId=${userId} capsuleId=${input.capsuleId}`);

    return {
      uploadUrl,
      fileUrl: this.toS3HttpsUrl(bucket, region, key, endpoint),
      filePath: `s3://${bucket}/${key}`,
      expiresIn: this.uploadExpirySeconds,
    };
  }

  async create(userId: string, input: CreateItemDto) {
    this.logger.log(`create_item_attempt userId=${userId} capsuleId=${input.capsuleId} type=${input.type}`);
    await this.capsulesService.ensureOwnership(input.capsuleId, userId);
    this.validateCreateInput(input);
    const { videoId, thumbnailUrl } = this.resolveYoutubeMetadata(input);
    const shouldEnqueueIngestion = input.type !== 'article';
    const initialProcessingStatus = shouldEnqueueIngestion ? 'processing' : 'ready';

    const [item] = await this.database.db
      .insert(items)
      .values({
        capsuleId: input.capsuleId,
        type: input.type,
        processingStatus: initialProcessingStatus,
        processingError: '',
        sourceUrl: input.sourceUrl,
        videoId,
        thumbnailUrl,
        filePath: input.filePath,
        fileName: input.fileName,
        fileMimeType: input.fileMimeType,
        fileSize: input.fileSize,
        title: input.title,
        description: input.description ?? '',
      })
      .returning();
    if (!item) {
      this.logger.error(`create_item_failed_insert userId=${userId} capsuleId=${input.capsuleId} type=${input.type}`);
      throw new InternalServerErrorException('Failed to create item');
    }

    if (!shouldEnqueueIngestion) {
      this.logger.log(`create_item_ready_without_ingest userId=${userId} itemId=${item.id} type=${input.type}`);
      return item;
    }

    try {
      await this.embeddingsService.enqueueIngestion({
        userId,
        capsuleId: input.capsuleId,
        resourceId: item.id,
        itemType: input.type,
        title: input.title,
        sourceUrl: input.sourceUrl,
        filePath: input.filePath,
        fileMimeType: input.fileMimeType,
        fileName: input.fileName,
        videoId,
      });
      this.logger.log(`create_item_queued userId=${userId} itemId=${item.id} type=${input.type}`);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown queue error';
      this.logger.error(`create_item_queue_failed userId=${userId} itemId=${item.id} message=${message}`);
      await this.database.db.delete(items).where(eq(items.id, item.id));
      throw new InternalServerErrorException(
        error instanceof Error
          ? `Failed to queue transcript processing: ${error.message}`
          : 'Failed to queue transcript processing',
      );
    }

    return item;
  }

  async listByCapsule(userId: string, capsuleId: string) {
    this.logger.log(`list_items_by_capsule userId=${userId} capsuleId=${capsuleId}`);
    await this.capsulesService.ensureOwnership(capsuleId, userId);
    const rows = await this.database.db
      .select()
      .from(items)
      .where(eq(items.capsuleId, capsuleId))
      .orderBy(desc(items.createdAt));

    return rows.map((item) => {
      if (item.type !== 'article') {
        return item;
      }

      return {
        ...item,
        processingStatus: 'ready' as const,
        processingError: '',
      };
    });
  }

  async getDownloadUrl(userId: string, itemId: string) {
    this.logger.log(`get_item_download_url_attempt userId=${userId} itemId=${itemId}`);
    const [item] = await this.database.db
      .select()
      .from(items)
      .where(eq(items.id, itemId))
      .limit(1);

    if (!item) {
      this.logger.warn(`get_item_download_url_not_found userId=${userId} itemId=${itemId}`);
      throw new NotFoundException('Item not found');
    }

    await this.capsulesService.ensureOwnership(item.capsuleId, userId);

    if (item.type !== 'document') {
      this.logger.warn(`get_item_download_url_invalid_type userId=${userId} itemId=${itemId} type=${item.type}`);
      throw new BadRequestException('Download URL is only available for document items');
    }

    const location = this.parseS3Location(item.filePath ?? null);
    if (!location) {
      this.logger.warn(`get_item_download_url_missing_s3_path userId=${userId} itemId=${itemId}`);
      throw new BadRequestException('Document is not backed by S3 storage');
    }

    const { region, endpoint } = this.getStorageConfig();
    const getCommand = new GetObjectCommand({
      Bucket: location.bucket,
      Key: location.key,
    });
    const downloadUrl = await getSignedUrl(this.getS3Client(region, endpoint), getCommand, {
      expiresIn: this.downloadExpirySeconds,
    });
    this.logger.log(`get_item_download_url_success userId=${userId} itemId=${itemId}`);

    return {
      downloadUrl,
      expiresIn: this.downloadExpirySeconds,
    };
  }

  async remove(userId: string, itemId: string) {
    this.logger.log(`remove_item_attempt userId=${userId} itemId=${itemId}`);
    const [item] = await this.database.db
      .select()
      .from(items)
      .where(eq(items.id, itemId))
      .limit(1);

    if (!item) {
      this.logger.warn(`remove_item_not_found userId=${userId} itemId=${itemId}`);
      throw new NotFoundException('Item not found');
    }

    const capsule = await this.capsulesService.ensureOwnership(item.capsuleId, userId);
    if (capsule.userId !== userId) {
      this.logger.warn(`remove_item_forbidden userId=${userId} itemId=${itemId} capsuleId=${item.capsuleId}`);
      throw new ForbiddenException('Not allowed');
    }

    await this.embeddingsService.deleteItemEmbeddings(userId, itemId);

    await this.database.db
      .delete(items)
      .where(and(eq(items.id, itemId), eq(items.capsuleId, item.capsuleId)));
    this.logger.log(`remove_item_success userId=${userId} itemId=${itemId}`);

    return { ok: true };
  }

  private validateCreateInput(input: CreateItemDto) {
    if (input.type === 'youtube' && !input.sourceUrl) {
      this.logger.warn('validate_create_item_missing_youtube_url');
      throw new BadRequestException('YouTube items require sourceUrl');
    }

    if (input.type === 'article' && !input.sourceUrl) {
      this.logger.warn('validate_create_item_missing_article_url');
      throw new BadRequestException('Article items require sourceUrl');
    }

    if (input.type !== 'document') return;

    if (!input.sourceUrl && !input.filePath) {
      this.logger.warn('validate_create_item_missing_document_source');
      throw new BadRequestException('Document items require sourceUrl or filePath');
    }

    if (typeof input.fileSize === 'number' && input.fileSize > this.maxUploadBytes) {
      this.logger.warn(`validate_create_item_document_too_large fileSize=${input.fileSize}`);
      throw new BadRequestException('Document file exceeds maximum allowed size');
    }
  }

  private resolveYoutubeMetadata(input: CreateItemDto) {
    if (input.type !== 'youtube') {
      return { videoId: undefined as string | undefined, thumbnailUrl: undefined as string | undefined };
    }

    const explicitVideoId = input.videoId?.trim();
    const sourceVideoId = this.extractYoutubeVideoId(input.sourceUrl);

    if (input.sourceUrl && !sourceVideoId) {
      this.logger.warn(`resolve_youtube_metadata_invalid_url sourceUrl=${input.sourceUrl}`);
      throw new BadRequestException('Invalid YouTube URL');
    }

    const videoId = explicitVideoId || sourceVideoId;
    if (!videoId || !this.youtubeVideoIdRegex.test(videoId)) {
      this.logger.warn(`resolve_youtube_metadata_invalid_video_id videoId=${videoId ?? ''}`);
      throw new BadRequestException('Invalid YouTube video ID');
    }

    const thumbnailUrl = input.thumbnailUrl?.trim()
      || (videoId ? `https://img.youtube.com/vi/${videoId}/hqdefault.jpg` : undefined);

    return { videoId, thumbnailUrl };
  }

  private extractYoutubeVideoId(sourceUrl?: string) {
    if (!sourceUrl) return undefined;

    try {
      const parsed = new URL(sourceUrl);
      const hostname = parsed.hostname.toLowerCase();

      if (hostname.includes('youtu.be')) {
        const candidate = parsed.pathname.split('/').filter(Boolean)[0]?.trim() ?? '';
        return this.youtubeVideoIdRegex.test(candidate) ? candidate : undefined;
      }

      if (hostname.includes('youtube.com')) {
        if (parsed.pathname.startsWith('/embed/')) {
          const candidate = parsed.pathname.split('/').filter(Boolean)[1]?.trim() ?? '';
          return this.youtubeVideoIdRegex.test(candidate) ? candidate : undefined;
        }
        if (parsed.pathname.startsWith('/shorts/')) {
          const candidate = parsed.pathname.split('/').filter(Boolean)[1]?.trim() ?? '';
          return this.youtubeVideoIdRegex.test(candidate) ? candidate : undefined;
        }
        const queryId = parsed.searchParams.get('v')?.trim();
        return queryId && this.youtubeVideoIdRegex.test(queryId) ? queryId : undefined;
      }
    } catch {
      return undefined;
    }

    return undefined;
  }

  private validateUploadInput(input: CreateUploadUrlDto) {
    if (input.fileSize > this.maxUploadBytes) {
      this.logger.warn(`validate_upload_input_too_large fileSize=${input.fileSize}`);
      throw new BadRequestException('Document file exceeds maximum allowed size');
    }

    const normalized = input.contentType.toLowerCase();
    const allowedMimeTypes = new Set<string>([
      'application/pdf',
      'text/plain',
      'text/markdown',
      'text/x-markdown',
      'text/csv',
      'text/x-csv',
      'application/csv',
      'application/vnd.ms-excel',
    ]);
    if (!allowedMimeTypes.has(normalized)) {
      this.logger.warn(`validate_upload_input_unsupported_type contentType=${input.contentType}`);
      throw new BadRequestException('Unsupported document content type');
    }
  }

  private sanitizeFileName(fileName: string) {
    const sanitized = fileName
      .trim()
      .replace(/\s+/g, '-')
      .replace(/[^a-zA-Z0-9.\-_]/g, '')
      .slice(0, 128);
    return sanitized || 'document.bin';
  }

  private getStorageConfig() {
    const bucket = this.config.get<string>('SUPABASE_STORAGE_BUCKET')
      ?? this.config.get<string>('AWS_S3_BUCKET');
    const region = this.config.get<string>('SUPABASE_STORAGE_REGION')
      ?? this.config.get<string>('AWS_REGION');
    const endpointRaw = this.config.get<string>('SUPABASE_STORAGE_ENDPOINT')
      ?? this.config.get<string>('AWS_S3_ENDPOINT');
    const endpoint = endpointRaw?.replace(/\/+$/, '');

    if (!bucket || !region) {
      this.logger.error('storage_config_missing_for_item_upload');
      throw new InternalServerErrorException('Storage is not configured');
    }

    return { bucket, region, endpoint };
  }

  private getS3Client(region: string, endpoint?: string) {
    const accessKeyId = this.config.get<string>('SUPABASE_STORAGE_ACCESS_KEY_ID')
      ?? this.config.get<string>('AWS_ACCESS_KEY_ID');
    const secretAccessKey = this.config.get<string>('SUPABASE_STORAGE_SECRET_ACCESS_KEY')
      ?? this.config.get<string>('AWS_SECRET_ACCESS_KEY');
    const sessionToken = this.config.get<string>('SUPABASE_STORAGE_SESSION_TOKEN')
      ?? this.config.get<string>('AWS_SESSION_TOKEN');

    return new S3Client({
      region,
      endpoint,
      forcePathStyle: Boolean(endpoint),
      credentials: accessKeyId && secretAccessKey
        ? { accessKeyId, secretAccessKey, sessionToken }
        : undefined,
    });
  }

  private toS3HttpsUrl(bucket: string, region: string, key: string, endpoint?: string) {
    const encoded = key.split('/').map((part) => encodeURIComponent(part)).join('/');
    if (endpoint) {
      return `${endpoint}/${bucket}/${encoded}`;
    }
    return `https://${bucket}.s3.${region}.amazonaws.com/${encoded}`;
  }

  private parseS3Location(filePath: string | null): { bucket: string; key: string } | null {
    if (!filePath) return null;

    const match = /^s3:\/\/([^/]+)\/(.+)$/.exec(filePath);
    if (!match) return null;

    const bucket = match[1];
    const key = match[2];
    if (!bucket || !key) return null;
    return { bucket, key };
  }
}
