import {
  Injectable,
  NotFoundException,
  ForbiddenException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateTaskDto } from './dto/create-task.dto';
import { UpdateTaskDto } from './dto/update-task.dto';
import { TaskFilterDto, TaskSortBy } from './dto/task-filter.dto';
import { Task, Prisma } from '@prisma/client';

@Injectable()
export class TasksService {
  constructor(private readonly prisma: PrismaService) {}

  // ─── Create ───────────────────────────────────────────────────────────────

  async create(userId: string, dto: CreateTaskDto): Promise<Task> {
    return this.prisma.task.create({
      data: {
        taskName: dto.taskName,
        description: dto.description,
        completed: dto.completed ?? false,
        userId,
      },
    });
  }

  // ─── Find all tasks for the authenticated user (with filters) ─────────────

    async findAll(userId: string, filter: TaskFilterDto): Promise<Task[]> {
    const where: Prisma.TaskWhereInput = { userId };

    // Add this temporarily to confirm the type coming in
    // console.log('completed value:', filter.completed, 'type:', typeof filter.completed);

    if (filter.completed !== undefined) {
      where.completed = filter.completed;
    }

    let orderBy: Prisma.TaskOrderByWithRelationInput =
      { createdAt: 'desc' };

    switch (filter.sortBy) {
      case TaskSortBy.RECENTLY_CREATED:
        orderBy = { createdAt: 'desc' };
        break;
      case TaskSortBy.OLDEST:
        orderBy = { createdAt: 'asc' };
        break;
      case TaskSortBy.COMPLETED_FIRST:
        orderBy = { completed: 'desc' };
        break;
      case TaskSortBy.INCOMPLETE_FIRST:
        orderBy = { completed: 'asc' };
        break;
    }

    return this.prisma.task.findMany({ where, orderBy });
  }

  // ─── Find one (must belong to the requesting user) ────────────────────────

  async findOne(id: string, userId: string): Promise<Task> {
    const task = await this.prisma.task.findUnique({ where: { id } });
    if (!task) throw new NotFoundException(`Task ${id} not found`);
    if (task.userId !== userId) {
      throw new ForbiddenException('You do not have access to this task');
    }
    return task;
  }

  // ─── Update ───────────────────────────────────────────────────────────────

  async update(
    id: string,
    userId: string,
    dto: UpdateTaskDto,
  ): Promise<Task> {
    await this.findOne(id, userId); // ownership check

    const updatedTask = await this.prisma.task.update({
      where: { id },
      data: dto,
    });

    // If the task's completion status changed, recalculate all affected goals
    if (dto.completed !== undefined) {
      await this.recalculateGoalsForTask(id);
    }

    return updatedTask;
  }

  // ─── Delete ───────────────────────────────────────────────────────────────

  /**
   * Deletes the task. The GoalTask join-table rows are cascade-deleted by
   * the DB (onDelete: Cascade on the GoalTask model). After deletion we
   * recalculate percentages for every goal that previously contained it.
   */
  async remove(id: string, userId: string): Promise<{ message: string }> {
    await this.findOne(id, userId); // ownership check

    // Collect goal IDs before deletion so we can recalculate afterwards
    const goalLinks = await this.prisma.goalTask.findMany({
      where: { taskId: id },
      select: { goalId: true },
    });
    const goalIds = goalLinks.map((gl) => gl.goalId);

    await this.prisma.task.delete({ where: { id } });

    // Recalculate percentage for each affected goal
    for (const goalId of goalIds) {
      await this.recalculateGoalPercentage(goalId);
    }

    return { message: 'Task deleted successfully' };
  }

  // ─── Helpers ──────────────────────────────────────────────────────────────

  /** Called after a task's completed flag changes. */
  async recalculateGoalsForTask(taskId: string): Promise<void> {
    const goalLinks = await this.prisma.goalTask.findMany({
      where: { taskId },
      select: { goalId: true },
    });
    for (const { goalId } of goalLinks) {
      await this.recalculateGoalPercentage(goalId);
    }
  }

  async recalculateGoalPercentage(goalId: string): Promise<void> {
    const goalTasks = await this.prisma.goalTask.findMany({
      where: { goalId },
      include: { task: { select: { completed: true } } },
    });

    const total = goalTasks.length;
    const done = goalTasks.filter((gt) => gt.task.completed).length;
    const percentage = total === 0 ? 0 : Math.round((done / total) * 100);

    await this.prisma.goal.update({
      where: { id: goalId },
      data: { percentageCompleted: percentage },
    });
  }
}