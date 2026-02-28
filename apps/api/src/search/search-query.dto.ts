import { IsEnum, IsOptional, IsString, MinLength } from 'class-validator';

export enum SearchMode {
  VIDEO = 'video',
  WEB = 'web',
}

export class SearchQueryDto {
  @IsString()
  @MinLength(2)
  query!: string;

  @IsEnum(SearchMode)
  @IsOptional()
  mode?: SearchMode;

  @IsString()
  @IsOptional()
  pageToken?: string;
}
