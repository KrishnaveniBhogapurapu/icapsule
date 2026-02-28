import { IsInt, IsString, Min } from 'class-validator';

export class UpsertProgressDto {
  @IsString()
  itemId!: string;

  @IsInt()
  @Min(0)
  lastPositionSeconds!: number;
}
