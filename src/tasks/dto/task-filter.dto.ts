// src/tasks/dto/task-filter.dto.ts

import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsEnum, IsBoolean } from 'class-validator';
import { Transform, TransformFnParams } from 'class-transformer';

export enum TaskSortBy {
  RECENTLY_CREATED = 'recentlyCreated',
  OLDEST = 'oldest',
  COMPLETED_FIRST = 'completedFirst',
  INCOMPLETE_FIRST = 'incompleteFirst',
}

export class TaskFilterDto {
  @ApiPropertyOptional({
    enum: TaskSortBy,
    description: 'Sort / filter strategy',
    example: TaskSortBy.RECENTLY_CREATED,
  })
  @IsEnum(TaskSortBy)
  @IsOptional()
  sortBy?: TaskSortBy;

  @ApiPropertyOptional({
    description: 'Filter by completion status',
    example: false,
  })
  @IsOptional()
  @IsBoolean()
  @Transform(({ value }: TransformFnParams) => {
    if (value === 'true' || value === true) return true;
    if (value === 'false' || value === false) return false;
    return undefined;
  })
  completed?: boolean;
}