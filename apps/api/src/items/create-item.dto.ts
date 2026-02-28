import {
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  IsUrl,
  Max,
  Min,
  MinLength,
} from 'class-validator';

enum ItemType {
  YOUTUBE = 'youtube',
  ARTICLE = 'article',
  DOCUMENT = 'document',
}

export class CreateItemDto {
  @IsString()
  capsuleId!: string;

  @IsEnum(ItemType)
  type!: 'youtube' | 'article' | 'document';

  @IsUrl()
  @IsOptional()
  sourceUrl?: string;

  @IsString()
  @IsOptional()
  videoId?: string;

  @IsUrl()
  @IsOptional()
  thumbnailUrl?: string;

  @IsString()
  @IsOptional()
  filePath?: string;

  @IsString()
  @IsOptional()
  fileName?: string;

  @IsString()
  @IsOptional()
  fileMimeType?: string;

  @IsInt()
  @Min(1)
  @Max(100 * 1024 * 1024)
  @IsOptional()
  fileSize?: number;

  @IsString()
  @MinLength(2)
  title!: string;

  @IsString()
  @IsOptional()
  description?: string;
}
