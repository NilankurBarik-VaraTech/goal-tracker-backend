import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsString,
  IsNotEmpty,
  IsOptional,
  IsDateString,
  IsArray,
  IsUUID,
  ArrayUnique,
  MaxLength,
} from 'class-validator';

export class CreateGoalDto {
  @ApiProperty({ example: 'Get fit by summer', description: 'Goal name' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  goalName: string;

  @ApiPropertyOptional({ example: 'Workout 5 days a week and eat clean' })
  @IsString()
  @IsOptional()
  @MaxLength(1000)
  description?: string;

  @ApiProperty({
    example: '2025-12-31T00:00:00.000Z',
    description: 'Target completion date (ISO 8601)',
  })
  @IsDateString()
  @IsNotEmpty()
  completeByTarget: string;

  @ApiPropertyOptional({
    example: ['uuid-of-task-1', 'uuid-of-task-2'],
    description: 'UUIDs of tasks to include in this goal',
    type: [String],
  })
  @IsArray()
  @IsUUID('4', { each: true })
  @ArrayUnique()
  @IsOptional()
  taskIds?: string[];
}