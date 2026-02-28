import { IsInt, IsOptional, IsString, Max, Min, MinLength } from 'class-validator';

export class ChatQueryDto {
  @IsString()
  @MinLength(2)
  message!: string;

  @IsInt()
  @Min(1)
  @Max(10)
  @IsOptional()
  topK?: number;
}
