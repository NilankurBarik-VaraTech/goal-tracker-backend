import { ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsString,
  IsOptional,
  IsDateString,
  IsArray,
  IsUUID,
  ArrayUnique,
  MaxLength,
} from 'class-validator';

export class UpdateGoalDto {
  @ApiPropertyOptional({ example: 'Get very fit by summer' })
  @IsString()
  @IsOptional()
  @MaxLength(200)
  goalName?: string;

  @ApiPropertyOptional({ example: 'Updated description' })
  @IsString()
  @IsOptional()
  @MaxLength(1000)
  description?: string;

  @ApiPropertyOptional({ example: '2026-06-30T00:00:00.000Z' })
  @IsDateString()
  @IsOptional()
  completeByTarget?: string;

  @ApiPropertyOptional({
    example: ['uuid-of-task-1', 'uuid-of-task-2'],
    description: 'Replace the full task list with these UUIDs',
    type: [String],
  })
  @IsArray()
  @IsUUID('4', { each: true })
  @ArrayUnique()
  @IsOptional()
  taskIds?: string[];
}