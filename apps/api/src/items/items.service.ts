import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  InternalServerErrorException,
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
  private readonly maxUploadBytes = 100 * 1024 * 1024;
  private readonly uploadExpirySeconds = 900;
  private readonly downloadExpirySeconds = 900;

  constructor(
    private readonly config: ConfigService,
    private readonly database: DatabaseService,
    private readonly capsulesService: CapsulesService,
    private readonly embeddingsService: EmbeddingsService,
  ) {}

  async createUploadUrl(userId: string, input: CreateUploadUrlDto) {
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

    return {
      uploadUrl,
      fileUrl: this.toS3HttpsUrl(bucket, region, key, endpoint),
      filePath: `s3://${bucket}/${key}`,
      expiresIn: this.uploadExpirySeconds,
    };
  }

  async create(userId: string, input: CreateItemDto) {
    await this.capsulesService.ensureOwnership(input.capsuleId, userId);
    this.validateCreateInput(input);
    const { videoId, thumbnailUrl } = this.resolveYoutubeMetadata(input);

    const [item] = await this.database.db
      .insert(items)
      .values({
        capsuleId: input.capsuleId,
        type: input.type,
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
      throw new InternalServerErrorException('Failed to create item');
    }

    await this.embeddingsService.ingestItem({
      userId,
      capsuleId: input.capsuleId,
      itemId: item.id,
      itemType: input.type,
      title: input.title,
      sourceUrl: input.sourceUrl,
      filePath: input.filePath,
    });

    return item;
  }

  async listByCapsule(userId: string, capsuleId: string) {
    await this.capsulesService.ensureOwnership(capsuleId, userId);
    return this.database.db
      .select()
      .from(items)
      .where(eq(items.capsuleId, capsuleId))
      .orderBy(desc(items.createdAt));
  }

  async getDownloadUrl(userId: string, itemId: string) {
    const [item] = await this.database.db
      .select()
      .from(items)
      .where(eq(items.id, itemId))
      .limit(1);

    if (!item) {
      throw new NotFoundException('Item not found');
    }

    await this.capsulesService.ensureOwnership(item.capsuleId, userId);

    if (item.type !== 'document') {
      throw new BadRequestException('Download URL is only available for document items');
    }

    const location = this.parseS3Location(item.filePath ?? null);
    if (!location) {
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

    return {
      downloadUrl,
      expiresIn: this.downloadExpirySeconds,
    };
  }

  async remove(userId: string, itemId: string) {
    const [item] = await this.database.db
      .select()
      .from(items)
      .where(eq(items.id, itemId))
      .limit(1);

    if (!item) {
      throw new NotFoundException('Item not found');
    }

    const capsule = await this.capsulesService.ensureOwnership(item.capsuleId, userId);
    if (capsule.userId !== userId) {
      throw new ForbiddenException('Not allowed');
    }

    await this.embeddingsService.deleteItemEmbeddings(userId, itemId);

    await this.database.db
      .delete(items)
      .where(and(eq(items.id, itemId), eq(items.capsuleId, item.capsuleId)));

    return { ok: true };
  }

  private validateCreateInput(input: CreateItemDto) {
    if (input.type === 'youtube' && !input.sourceUrl) {
      throw new BadRequestException('YouTube items require sourceUrl');
    }
    if (input.type !== 'document') return;

    if (!input.sourceUrl && !input.filePath) {
      throw new BadRequestException('Document items require sourceUrl or filePath');
    }

    if (typeof input.fileSize === 'number' && input.fileSize > this.maxUploadBytes) {
      throw new BadRequestException('Document file exceeds maximum allowed size');
    }
  }

  private resolveYoutubeMetadata(input: CreateItemDto) {
    if (input.type !== 'youtube') {
      return { videoId: undefined as string | undefined, thumbnailUrl: undefined as string | undefined };
    }

    const videoId = input.videoId?.trim()
      || this.extractYoutubeVideoId(input.sourceUrl);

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
        const candidate = parsed.pathname.replace(/\//g, '').trim();
        return candidate || undefined;
      }

      if (hostname.includes('youtube.com')) {
        if (parsed.pathname.startsWith('/embed/')) {
          const candidate = parsed.pathname.replace('/embed/', '').trim();
          return candidate || undefined;
        }
        const queryId = parsed.searchParams.get('v')?.trim();
        return queryId || undefined;
      }
    } catch {
      return undefined;
    }

    return undefined;
  }

  private validateUploadInput(input: CreateUploadUrlDto) {
    if (input.fileSize > this.maxUploadBytes) {
      throw new BadRequestException('Document file exceeds maximum allowed size');
    }

    const normalized = input.contentType.toLowerCase();
    const allowedMimeTypes = new Set<string>([
      'application/pdf',
      'application/msword',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'text/plain',
    ]);
    if (!allowedMimeTypes.has(normalized)) {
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
