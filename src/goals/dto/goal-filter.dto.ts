import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsEnum } from 'class-validator';

export enum GoalSortBy {
  RECENTLY_CREATED = 'recentlyCreated',
  OLDEST = 'oldest',
  CLOSEST_TO_COMPLETION = 'closestToCompletion',
  FURTHEST_FROM_COMPLETION = 'furthestFromCompletion',
  CLOSEST_DUE_DATE = 'closestDueDate',
  FURTHEST_DUE_DATE = 'furthestDueDate',
}

export class GoalFilterDto {
  @ApiPropertyOptional({
    enum: GoalSortBy,
    description: 'Sort / filter strategy for goals',
    example: GoalSortBy.CLOSEST_TO_COMPLETION,
  })
  @IsEnum(GoalSortBy)
  @IsOptional()
  sortBy?: GoalSortBy;
}