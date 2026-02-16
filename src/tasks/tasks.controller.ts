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
} from '@nestjs/common';
import {
  ApiTags,
  ApiBearerAuth,
  ApiOperation,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiNotFoundResponse,
  ApiForbiddenResponse,
  ApiParam,
  ApiQuery,
} from '@nestjs/swagger';
import { TasksService } from './tasks.service';
import { CreateTaskDto } from './dto/create-task.dto';
import { UpdateTaskDto } from './dto/update-task.dto';
import { TaskFilterDto, TaskSortBy } from './dto/task-filter.dto';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { JwtPayload } from '../auth/interfaces/jwt-payload.interface';

@ApiTags('Tasks')
@ApiBearerAuth('JWT-auth')
@Controller('tasks')
export class TasksController {
  constructor(private readonly tasksService: TasksService) {}

  // POST /api/v1/tasks
  @Post()
  @ApiOperation({ summary: 'Create a new task (owned by the authenticated user)' })
  @ApiCreatedResponse({ description: 'Task created' })
  async create(@Body() dto: CreateTaskDto, @CurrentUser() user: JwtPayload) {
    return this.tasksService.create(user.sub, dto);
  }

  // GET /api/v1/tasks
  @Get()
  @ApiOperation({ summary: 'List own tasks with optional sort/filter' })
  @ApiQuery({ name: 'sortBy', enum: TaskSortBy, required: false })
  @ApiQuery({ name: 'completed', type: Boolean, required: false })
  @ApiOkResponse({ description: 'Array of tasks' })
  async findAll(@Query() filter: TaskFilterDto, @CurrentUser() user: JwtPayload) {
    return this.tasksService.findAll(user.sub, filter);
  }

  // GET /api/v1/tasks/:id
  @Get(':id')
  @ApiOperation({ summary: 'Get a single task by ID' })
  @ApiParam({ name: 'id', description: 'Task UUID' })
  @ApiOkResponse({ description: 'Task detail' })
  @ApiNotFoundResponse({ description: 'Task not found' })
  @ApiForbiddenResponse({ description: 'Not your task' })
  async findOne(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.tasksService.findOne(id, user.sub);
  }

  // PATCH /api/v1/tasks/:id
  @Patch(':id')
  @ApiOperation({ summary: 'Update a task (marks completed, renames, etc.)' })
  @ApiParam({ name: 'id', description: 'Task UUID' })
  @ApiOkResponse({ description: 'Updated task' })
  @ApiNotFoundResponse({ description: 'Task not found' })
  @ApiForbiddenResponse({ description: 'Not your task' })
  async update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateTaskDto,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.tasksService.update(id, user.sub, dto);
  }

  // DELETE /api/v1/tasks/:id
  @Delete(':id')
  @ApiOperation({
    summary:
      'Delete a task — automatically removes it from any goals that include it and recalculates their percentages',
  })
  @ApiParam({ name: 'id', description: 'Task UUID' })
  @ApiOkResponse({ description: 'Task deleted' })
  @ApiNotFoundResponse({ description: 'Task not found' })
  @ApiForbiddenResponse({ description: 'Not your task' })
  async remove(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.tasksService.remove(id, user.sub);
  }
}