import { IsInt, IsString, Max, Min, MinLength } from 'class-validator';

export class CreateCoverUploadUrlDto {
  @IsString()
  @MinLength(1)
  fileName!: string;

  @IsString()
  @MinLength(3)
  contentType!: string;

  @IsInt()
  @Min(1)
  @Max(10 * 1024 * 1024)
  fileSize!: number;
}
