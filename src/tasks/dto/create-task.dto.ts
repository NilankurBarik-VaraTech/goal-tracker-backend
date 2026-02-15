import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsString, IsNotEmpty, IsOptional, IsBoolean, MaxLength } from 'class-validator';

export class CreateTaskDto {
  @ApiProperty({ example: 'Read 20 pages', description: 'Task name' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  taskName: string;

  @ApiPropertyOptional({ example: 'Read from "Atomic Habits"' })
  @IsString()
  @IsOptional()
  @MaxLength(1000)
  description?: string;

  @ApiPropertyOptional({ example: false, default: false })
  @IsBoolean()
  @IsOptional()
  completed?: boolean;
}