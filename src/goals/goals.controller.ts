import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Body,
  Param,
  Query,
  ParseUUIDPipe,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import {
  ApiTags,
  ApiBearerAuth,
  ApiOperation,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiNotFoundResponse,
  ApiForbiddenResponse,
  ApiBadRequestResponse,
  ApiParam,
  ApiQuery,
} from '@nestjs/swagger';
import { GoalsService } from './goals.service';
import { CreateGoalDto } from './dto/create-goal.dto';
import { UpdateGoalDto } from './dto/update-goal.dto';
import { GoalFilterDto, GoalSortBy } from './dto/goal-filter.dto';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { JwtPayload } from '../auth/interfaces/jwt-payload.interface';

@ApiTags('Goals')
@ApiBearerAuth('JWT-auth')
@Controller('goals')
export class GoalsController {
  constructor(private readonly goalsService: GoalsService) {}

  // POST /api/v1/goals
  @Post()
  @ApiOperation({
    summary: 'Create a new goal, optionally linking existing tasks',
  })
  @ApiCreatedResponse({ description: 'Goal created with linked tasks and computed percentage' })
  @ApiBadRequestResponse({ description: 'Invalid taskIds provided' })
  async create(@Body() dto: CreateGoalDto, @CurrentUser() user: JwtPayload) {
    return this.goalsService.create(user.sub, dto);
  }

  // GET /api/v1/goals
  @Get()
  @ApiOperation({ summary: 'List own goals with optional sort/filter' })
  @ApiQuery({ name: 'sortBy', enum: GoalSortBy, required: false })
  @ApiOkResponse({ description: 'Array of goals with embedded tasks' })
  async findAll(@Query() filter: GoalFilterDto, @CurrentUser() user: JwtPayload) {
    return this.goalsService.findAll(user.sub, filter);
  }

  // GET /api/v1/goals/:id
  @Get(':id')
  @ApiOperation({ summary: 'Get a single goal by ID' })
  @ApiParam({ name: 'id', description: 'Goal UUID' })
  @ApiOkResponse({ description: 'Goal detail with tasks' })
  @ApiNotFoundResponse({ description: 'Goal not found' })
  @ApiForbiddenResponse({ description: 'Not your goal' })
  async findOne(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.goalsService.findOne(id, user.sub);
  }

  // PATCH /api/v1/goals/:id
  @Patch(':id')
  @ApiOperation({
    summary:
      'Update a goal — pass taskIds to replace the full task list; percentage is recomputed automatically',
  })
  @ApiParam({ name: 'id', description: 'Goal UUID' })
  @ApiOkResponse({ description: 'Updated goal' })
  @ApiNotFoundResponse({ description: 'Goal not found' })
  @ApiForbiddenResponse({ description: 'Not your goal' })
  async update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateGoalDto,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.goalsService.update(id, user.sub, dto);
  }

  // POST /api/v1/goals/:id/tasks/:taskId — add a task to a goal
  @Post(':id/tasks/:taskId')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Add a single task to a goal' })
  @ApiParam({ name: 'id', description: 'Goal UUID' })
  @ApiParam({ name: 'taskId', description: 'Task UUID' })
  @ApiOkResponse({ description: 'Updated goal with new task included' })
  @ApiBadRequestResponse({ description: 'Task does not belong to you' })
  async addTask(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('taskId', ParseUUIDPipe) taskId: string,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.goalsService.addTask(id, taskId, user.sub);
  }

  // DELETE /api/v1/goals/:id/tasks/:taskId — remove a task from a goal
  @Delete(':id/tasks/:taskId')
  @ApiOperation({ summary: 'Remove a single task from a goal (task is not deleted)' })
  @ApiParam({ name: 'id', description: 'Goal UUID' })
  @ApiParam({ name: 'taskId', description: 'Task UUID' })
  @ApiOkResponse({ description: 'Updated goal with task removed and percentage recomputed' })
  async removeTask(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('taskId', ParseUUIDPipe) taskId: string,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.goalsService.removeTask(id, taskId, user.sub);
  }

  // DELETE /api/v1/goals/:id
  @Delete(':id')
  @ApiOperation({ summary: 'Delete a goal (does not delete its tasks)' })
  @ApiParam({ name: 'id', description: 'Goal UUID' })
  @ApiOkResponse({ description: 'Goal deleted' })
  @ApiNotFoundResponse({ description: 'Goal not found' })
  @ApiForbiddenResponse({ description: 'Not your goal' })
  async remove(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.goalsService.remove(id, user.sub);
  }
}