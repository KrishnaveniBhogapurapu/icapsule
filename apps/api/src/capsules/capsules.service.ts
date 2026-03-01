import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  InternalServerErrorException,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { and, asc, desc, eq, inArray, sql } from 'drizzle-orm';
import { PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { DatabaseService } from '../database/database.service.js';
import { capsules, items, users } from '../database/schema.js';
import { CreateCoverUploadUrlDto } from './create-cover-upload-url.dto.js';
import { CreateCapsuleDto } from './create-capsule.dto.js';
import { UpdateCapsuleDto } from './update-capsule.dto.js';

type CapsuleRowWithMeta = {
  id: string;
  userId: string;
  title: string;
  description: string;
  coverImageUrl: string;
  tagsJson: string;
  isPublished: boolean;
  createdAt: Date;
  updatedAt: Date;
  itemCount: number;
  latestItemAt: Date | null;
};

type PublishedCapsuleRowWithMeta = CapsuleRowWithMeta & {
  authorName: string;
};

type VideoCoverCandidateRow = {
  capsuleId: string;
  type: string;
  thumbnailUrl: string | null;
  videoId: string | null;
  sourceUrl: string | null;
  createdAt: Date;
};

@Injectable()
export class CapsulesService {
  private readonly logger = new Logger(CapsulesService.name);
  private readonly maxTags = 8;
  private readonly maxTagLength = 24;
  private readonly maxCoverUploadBytes = 10 * 1024 * 1024;
  private readonly coverUploadExpirySeconds = 900;

  constructor(
    private readonly config: ConfigService,
    private readonly database: DatabaseService,
  ) {}

  async create(userId: string, input: CreateCapsuleDto) {
    this.logger.log(`create_capsule_attempt userId=${userId}`);
    const sanitizedTags = this.sanitizeTags(input.tags);

    const [capsule] = await this.database.db
      .insert(capsules)
      .values({
        userId,
        title: input.title,
        description: input.description ?? '',
        coverImageUrl: this.sanitizeCoverImageUrl(input.coverImageUrl),
        tagsJson: JSON.stringify(sanitizedTags),
        isPublished: input.isPublished ?? false,
      })
      .returning();
    if (!capsule) {
      this.logger.error(`create_capsule_failed userId=${userId}`);
      throw new InternalServerErrorException('Failed to create capsule');
    }

    this.logger.log(`create_capsule_success userId=${userId} capsuleId=${capsule.id}`);

    return this.toCapsuleSummary({
      ...capsule,
      itemCount: 0,
      latestItemAt: null,
    });
  }

  async listMine(userId: string) {
    this.logger.log(`list_mine_capsules userId=${userId}`);
    const rows = await this.database.db
      .select({
        id: capsules.id,
        userId: capsules.userId,
        title: capsules.title,
        description: capsules.description,
        coverImageUrl: capsules.coverImageUrl,
        tagsJson: capsules.tagsJson,
        isPublished: capsules.isPublished,
        createdAt: capsules.createdAt,
        updatedAt: capsules.updatedAt,
        itemCount: sql<number>`count(${items.id})::int`,
        latestItemAt: sql<Date | null>`max(${items.createdAt})`,
      })
      .from(capsules)
      .leftJoin(items, eq(items.capsuleId, capsules.id))
      .where(eq(capsules.userId, userId))
      .groupBy(capsules.id)
      .orderBy(desc(capsules.createdAt));

    const rowsWithFallbackCover = await this.applyFallbackCoverImage(rows);
    return rowsWithFallbackCover.map((row) => this.toCapsuleSummary(row));
  }

  async listPublished() {
    this.logger.log('list_published_capsules');
    const rows = await this.database.db
      .select({
        id: capsules.id,
        userId: capsules.userId,
        title: capsules.title,
        description: capsules.description,
        coverImageUrl: capsules.coverImageUrl,
        tagsJson: capsules.tagsJson,
        isPublished: capsules.isPublished,
        createdAt: capsules.createdAt,
        updatedAt: capsules.updatedAt,
        itemCount: sql<number>`count(${items.id})::int`,
        latestItemAt: sql<Date | null>`max(${items.createdAt})`,
        authorName: users.name,
      })
      .from(capsules)
      .innerJoin(users, eq(users.id, capsules.userId))
      .leftJoin(items, eq(items.capsuleId, capsules.id))
      .where(eq(capsules.isPublished, true))
      .groupBy(capsules.id, users.name)
      .orderBy(desc(capsules.createdAt));

    const rowsWithFallbackCover = await this.applyFallbackCoverImage(rows);
    return rowsWithFallbackCover.map((row) => this.toPublishedCapsuleSummary(row));
  }

  async getPublishedById(capsuleId: string) {
    this.logger.log(`get_published_capsule capsuleId=${capsuleId}`);
    const [capsule] = await this.database.db
      .select({
        id: capsules.id,
        userId: capsules.userId,
        title: capsules.title,
        description: capsules.description,
        coverImageUrl: capsules.coverImageUrl,
        tagsJson: capsules.tagsJson,
        isPublished: capsules.isPublished,
        createdAt: capsules.createdAt,
        updatedAt: capsules.updatedAt,
        itemCount: sql<number>`count(${items.id})::int`,
        latestItemAt: sql<Date | null>`max(${items.createdAt})`,
        authorName: users.name,
      })
      .from(capsules)
      .innerJoin(users, eq(users.id, capsules.userId))
      .leftJoin(items, eq(items.capsuleId, capsules.id))
      .where(and(eq(capsules.id, capsuleId), eq(capsules.isPublished, true)))
      .groupBy(capsules.id, users.name)
      .limit(1);

    if (!capsule) {
      this.logger.warn(`published_capsule_not_found capsuleId=${capsuleId}`);
      throw new NotFoundException('Published capsule not found');
    }

    const capsuleItems = await this.database.db
      .select({
        id: items.id,
        type: items.type,
        title: items.title,
        description: items.description,
        sourceUrl: items.sourceUrl,
        createdAt: items.createdAt,
      })
      .from(items)
      .where(eq(items.capsuleId, capsule.id))
      .orderBy(desc(items.createdAt));

    const [capsuleWithFallbackCover] = await this.applyFallbackCoverImage([capsule]);

    return {
      capsule: this.toPublishedCapsuleSummary(capsuleWithFallbackCover ?? capsule),
      items: capsuleItems,
    };
  }

  async ensureOwnership(capsuleId: string, userId: string) {
    const [capsule] = await this.database.db
      .select()
      .from(capsules)
      .where(and(eq(capsules.id, capsuleId), eq(capsules.userId, userId)))
      .limit(1);

    if (!capsule) {
      const [exists] = await this.database.db
        .select({ id: capsules.id })
        .from(capsules)
        .where(eq(capsules.id, capsuleId))
        .limit(1);

      if (exists) {
        this.logger.warn(`ownership_forbidden userId=${userId} capsuleId=${capsuleId}`);
        throw new ForbiddenException('Not allowed to access this capsule');
      }
      this.logger.warn(`ownership_not_found userId=${userId} capsuleId=${capsuleId}`);
      throw new NotFoundException('Capsule not found');
    }

    return capsule;
  }

  async update(capsuleId: string, userId: string, input: UpdateCapsuleDto) {
    this.logger.log(`update_capsule_attempt userId=${userId} capsuleId=${capsuleId}`);
    await this.ensureOwnership(capsuleId, userId);

    const patch: {
      title?: string;
      description?: string;
      coverImageUrl?: string;
      tagsJson?: string;
      isPublished?: boolean;
    } = {};

    if (typeof input.title === 'string') patch.title = input.title;
    if (typeof input.description === 'string') patch.description = input.description;
    if (typeof input.coverImageUrl === 'string') patch.coverImageUrl = this.sanitizeCoverImageUrl(input.coverImageUrl);
    if (typeof input.isPublished === 'boolean') patch.isPublished = input.isPublished;
    if (Array.isArray(input.tags)) patch.tagsJson = JSON.stringify(this.sanitizeTags(input.tags));

    const [updated] = await this.database.db
      .update(capsules)
      .set(patch)
      .where(and(eq(capsules.id, capsuleId), eq(capsules.userId, userId)))
      .returning();
    if (!updated) {
      this.logger.error(`update_capsule_failed userId=${userId} capsuleId=${capsuleId}`);
      throw new InternalServerErrorException('Failed to update capsule');
    }

    this.logger.log(`update_capsule_success userId=${userId} capsuleId=${capsuleId}`);

    return this.toCapsuleSummary({
      ...updated,
      itemCount: 0,
      latestItemAt: null,
    });
  }

  async remove(capsuleId: string, userId: string) {
    this.logger.log(`remove_capsule_attempt userId=${userId} capsuleId=${capsuleId}`);
    await this.ensureOwnership(capsuleId, userId);
    await this.database.db
      .delete(capsules)
      .where(and(eq(capsules.id, capsuleId), eq(capsules.userId, userId)));
    this.logger.log(`remove_capsule_success userId=${userId} capsuleId=${capsuleId}`);
    return { ok: true };
  }

  async createCoverUploadUrl(userId: string, capsuleId: string, input: CreateCoverUploadUrlDto) {
    this.logger.log(`create_cover_upload_url_attempt userId=${userId} capsuleId=${capsuleId}`);
    await this.ensureOwnership(capsuleId, userId);
    this.validateCoverUploadInput(input);

    const { bucket, region, endpoint } = this.getStorageConfig();
    const prefix = this.getCapsuleCoverPrefix();
    const key = `${prefix}/${userId}/${capsuleId}/${Date.now()}-${this.sanitizeFileName(input.fileName)}`;

    const putCommand = new PutObjectCommand({
      Bucket: bucket,
      Key: key,
      ContentType: input.contentType,
    });

    const uploadUrl = await getSignedUrl(this.getS3Client(region, endpoint), putCommand, {
      expiresIn: this.coverUploadExpirySeconds,
    });
    this.logger.log(`create_cover_upload_url_success userId=${userId} capsuleId=${capsuleId}`);

    return {
      uploadUrl,
      fileUrl: this.toS3HttpsUrl(bucket, region, key, endpoint),
      filePath: `s3://${bucket}/${key}`,
      expiresIn: this.coverUploadExpirySeconds,
    };
  }

  private sanitizeCoverImageUrl(input?: string) {
    return input?.trim() ?? '';
  }

  private validateCoverUploadInput(input: CreateCoverUploadUrlDto) {
    if (input.fileSize > this.maxCoverUploadBytes) {
      this.logger.warn(`cover_upload_too_large fileSize=${input.fileSize}`);
      throw new BadRequestException('Cover image exceeds maximum allowed size');
    }

    if (!input.contentType.toLowerCase().startsWith('image/')) {
      this.logger.warn(`cover_upload_invalid_mime contentType=${input.contentType}`);
      throw new BadRequestException('Unsupported cover image content type');
    }
  }

  private sanitizeFileName(fileName: string) {
    const sanitized = fileName
      .trim()
      .replace(/\s+/g, '-')
      .replace(/[^a-zA-Z0-9.\-_]/g, '')
      .slice(0, 128);
    return sanitized || 'cover-image.bin';
  }

  private getCapsuleCoverPrefix() {
    const configured = this.config.get<string>('SUPABASE_CAPSULE_IMAGES_PREFIX')?.trim();
    const normalized = (configured && configured.length > 0 ? configured : 'capsule-images')
      .replace(/^\/+/, '')
      .replace(/\/+$/, '');

    return normalized || 'capsule-images';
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
      this.logger.error('storage_config_missing_for_capsule_cover');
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

  private sanitizeTags(tags?: string[]) {
    if (!tags) return [];

    const seen = new Set<string>();
    const sanitized: string[] = [];

    for (const raw of tags) {
      const next = raw.trim().toLowerCase();
      if (!next) continue;
      if (next.length > this.maxTagLength) continue;
      if (seen.has(next)) continue;
      seen.add(next);
      sanitized.push(next);
      if (sanitized.length >= this.maxTags) break;
    }

    return sanitized;
  }

  private parseTags(value: string) {
    try {
      const parsed = JSON.parse(value) as unknown;
      if (!Array.isArray(parsed)) return [];
      return parsed.filter((tag): tag is string => typeof tag === 'string');
    } catch {
      return [];
    }
  }

  private async applyFallbackCoverImage<T extends CapsuleRowWithMeta>(rows: T[]) {
    const capsuleIdsMissingCover = rows
      .filter((row) => row.coverImageUrl.trim().length === 0)
      .map((row) => row.id);

    if (capsuleIdsMissingCover.length === 0) {
      return rows;
    }

    const videoCandidates = await this.database.db
      .select({
        capsuleId: items.capsuleId,
        type: items.type,
        thumbnailUrl: items.thumbnailUrl,
        videoId: items.videoId,
        sourceUrl: items.sourceUrl,
        createdAt: items.createdAt,
      })
      .from(items)
      .where(inArray(items.capsuleId, capsuleIdsMissingCover))
      .orderBy(asc(items.createdAt));

    const firstVideoCoverByCapsule = this.buildFirstVideoCoverMap(videoCandidates);

    return rows.map((row) => {
      if (row.coverImageUrl.trim().length > 0) {
        return row;
      }

      const fallbackCoverImageUrl = firstVideoCoverByCapsule.get(row.id) ?? '';
      return {
        ...row,
        coverImageUrl: fallbackCoverImageUrl,
      };
    });
  }

  private buildFirstVideoCoverMap(candidates: VideoCoverCandidateRow[]) {
    const map = new Map<string, string>();

    for (const candidate of candidates) {
      if (map.has(candidate.capsuleId)) {
        continue;
      }

      const resolved = this.resolveYoutubeThumbnail(
        candidate.type,
        candidate.thumbnailUrl,
        candidate.videoId,
        candidate.sourceUrl,
      );
      if (!resolved) {
        continue;
      }

      map.set(candidate.capsuleId, resolved);
    }

    return map;
  }

  private resolveYoutubeThumbnail(
    itemType: string,
    thumbnailUrl: string | null,
    videoId: string | null,
    sourceUrl: string | null,
  ) {
    const parsedVideoIdFromUrl = this.extractYoutubeVideoId(sourceUrl);
    const sourceLooksLikeYoutube = parsedVideoIdFromUrl.length > 0;
    const typeLooksLikeYoutube = itemType === 'youtube';
    const hasVideoSignal = typeLooksLikeYoutube || sourceLooksLikeYoutube || (videoId?.trim().length ?? 0) > 0;
    if (!hasVideoSignal) {
      return '';
    }

    const directThumbnail = thumbnailUrl?.trim() ?? '';
    if (directThumbnail.length > 0) {
      return directThumbnail;
    }

    const directVideoId = videoId?.trim() ?? '';
    if (directVideoId.length > 0) {
      return `https://img.youtube.com/vi/${directVideoId}/hqdefault.jpg`;
    }

    if (!parsedVideoIdFromUrl) {
      return '';
    }

    return `https://img.youtube.com/vi/${parsedVideoIdFromUrl}/hqdefault.jpg`;
  }

  private extractYoutubeVideoId(sourceUrl: string | null) {
    if (!sourceUrl) return '';

    try {
      const parsed = new URL(sourceUrl);
      const hostname = parsed.hostname.toLowerCase();

      if (hostname.includes('youtu.be')) {
        return parsed.pathname.split('/').filter(Boolean)[0]?.trim() ?? '';
      }

      if (hostname.includes('youtube.com')) {
        const watchId = parsed.searchParams.get('v')?.trim();
        if (watchId) return watchId;

        if (parsed.pathname.startsWith('/embed/') || parsed.pathname.startsWith('/shorts/')) {
          return parsed.pathname.split('/').filter(Boolean)[1]?.trim() ?? '';
        }
      }
    } catch {
      return '';
    }

    return '';
  }

  private toCapsuleSummary(row: CapsuleRowWithMeta) {
    const updatedAtMs = new Date(row.updatedAt).getTime();
    const latestItemMs = row.latestItemAt ? new Date(row.latestItemAt).getTime() : 0;
    const lastUpdatedAt = new Date(Math.max(updatedAtMs, latestItemMs));

    return {
      id: row.id,
      userId: row.userId,
      title: row.title,
      description: row.description,
      coverImageUrl: row.coverImageUrl,
      tags: this.parseTags(row.tagsJson),
      isPublished: row.isPublished,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
      itemCount: row.itemCount,
      lastUpdatedAt,
    };
  }

  private toPublishedCapsuleSummary(row: PublishedCapsuleRowWithMeta) {
    return {
      ...this.toCapsuleSummary(row),
      authorName: row.authorName,
    };
  }
}
