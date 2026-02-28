import { IsInt, IsString, Max, Min, MinLength } from 'class-validator';

export class CreateUploadUrlDto {
  @IsString()
  capsuleId!: string;

  @IsString()
  @MinLength(1)
  fileName!: string;

  @IsString()
  @MinLength(3)
  contentType!: string;

  @IsInt()
  @Min(1)
  @Max(100 * 1024 * 1024)
  fileSize!: number;
}
