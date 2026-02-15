import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateGoalDto } from './dto/create-goal.dto';
import { UpdateGoalDto } from './dto/update-goal.dto';
import { GoalFilterDto, GoalSortBy } from './dto/goal-filter.dto';
import { GoalWithTasks } from './interfaces/goal.interface';
import { Goal, Prisma, Task } from '@prisma/client';

type GoalWithTaskRelations = Goal & {
  goalTasks: { task: Task }[];
};

@Injectable()
export class GoalsService {
  constructor(private readonly prisma: PrismaService) {}

  // ─── Helpers ──────────────────────────────────────────────────────────────

  private toGoalWithTasks(goal: GoalWithTaskRelations): GoalWithTasks {
    const { goalTasks, ...rest } = goal;
    return { ...rest, tasks: goalTasks.map((gt) => gt.task) };
  }

  private calculatePercentage(tasks: Task[]): number {
    if (tasks.length === 0) return 0;
    const done = tasks.filter((t) => t.completed).length;
    return Math.round((done / tasks.length) * 100);
  }

  /**
   * Validates that every taskId belongs to the requesting user.
   * Throws BadRequestException for foreign / non-existent tasks.
   */
  private async validateTaskOwnership(
    taskIds: string[],
    userId: string,
  ): Promise<void> {
    if (taskIds.length === 0) return;
    const tasks = await this.prisma.task.findMany({
      where: { id: { in: taskIds }, userId },
      select: { id: true },
    });
    if (tasks.length !== taskIds.length) {
      throw new BadRequestException(
        'One or more taskIds are invalid or do not belong to you',
      );
    }
  }

  private goalInclude = {
    goalTasks: { include: { task: true } },
  } as const;

  // ─── Create ───────────────────────────────────────────────────────────────

  async create(userId: string, dto: CreateGoalDto): Promise<GoalWithTasks> {
    const taskIds = dto.taskIds ?? [];
    await this.validateTaskOwnership(taskIds, userId);

    // Fetch tasks to compute initial percentage
    const tasks = taskIds.length
      ? await this.prisma.task.findMany({ where: { id: { in: taskIds } } })
      : [];

    const percentage = this.calculatePercentage(tasks);

    const goal = await this.prisma.goal.create({
      data: {
        goalName: dto.goalName,
        description: dto.description,
        completeByTarget: new Date(dto.completeByTarget),
        percentageCompleted: percentage,
        userId,
        goalTasks: {
          create: taskIds.map((taskId) => ({ taskId })),
        },
      },
      include: this.goalInclude,
    });

    return this.toGoalWithTasks(goal as GoalWithTaskRelations);
  }

  // ─── Find all goals for authenticated user (with filters) ─────────────────

  async findAll(userId: string, filter: GoalFilterDto): Promise<GoalWithTasks[]> {
    const where: Prisma.GoalWhereInput = { userId };

    let orderBy: Prisma.GoalOrderByWithRelationInput;

    switch (filter.sortBy) {
      case GoalSortBy.RECENTLY_CREATED:
        orderBy = { createdAt: 'desc' };
        break;
      case GoalSortBy.OLDEST:
        orderBy = { createdAt: 'asc' };
        break;
      case GoalSortBy.CLOSEST_TO_COMPLETION:
        // Highest percentage first (closest to 100 %)
        orderBy = { percentageCompleted: 'desc' };
        break;
      case GoalSortBy.FURTHEST_FROM_COMPLETION:
        orderBy = { percentageCompleted: 'asc' };
        break;
      case GoalSortBy.CLOSEST_DUE_DATE:
        orderBy = { completeByTarget: 'asc' };
        break;
      case GoalSortBy.FURTHEST_DUE_DATE:
        orderBy = { completeByTarget: 'desc' };
        break;
      default:
        orderBy = { createdAt: 'desc' };
    }

    const goals = await this.prisma.goal.findMany({
      where,
      orderBy,
      include: this.goalInclude,
    });

    return goals.map((g) => this.toGoalWithTasks(g as GoalWithTaskRelations));
  }

  // ─── Find one ─────────────────────────────────────────────────────────────

  async findOne(id: string, userId: string): Promise<GoalWithTasks> {
    const goal = await this.prisma.goal.findUnique({
      where: { id },
      include: this.goalInclude,
    });

    if (!goal) throw new NotFoundException(`Goal ${id} not found`);
    if (goal.userId !== userId) {
      throw new ForbiddenException('You do not have access to this goal');
    }

    return this.toGoalWithTasks(goal as GoalWithTaskRelations);
  }

  // ─── Update ───────────────────────────────────────────────────────────────

  async update(
    id: string,
    userId: string,
    dto: UpdateGoalDto,
  ): Promise<GoalWithTasks> {
    await this.findOne(id, userId); // ownership check

    const updateData: Prisma.GoalUpdateInput = {};

    if (dto.goalName !== undefined) updateData.goalName = dto.goalName;
    if (dto.description !== undefined) updateData.description = dto.description;
    if (dto.completeByTarget !== undefined) {
      updateData.completeByTarget = new Date(dto.completeByTarget);
    }

    // If tasks are being replaced, validate & recompute
    if (dto.taskIds !== undefined) {
      await this.validateTaskOwnership(dto.taskIds, userId);

      const tasks = dto.taskIds.length
        ? await this.prisma.task.findMany({
            where: { id: { in: dto.taskIds } },
          })
        : [];

      updateData.percentageCompleted = this.calculatePercentage(tasks);

      // Replace join table entries atomically
      updateData.goalTasks = {
        deleteMany: {},
        create: dto.taskIds.map((taskId) => ({ taskId })),
      };
    }

    const goal = await this.prisma.goal.update({
      where: { id },
      data: updateData,
      include: this.goalInclude,
    });

    return this.toGoalWithTasks(goal as GoalWithTaskRelations);
  }

  // ─── Add a single task to a goal ──────────────────────────────────────────

  async addTask(
    goalId: string,
    taskId: string,
    userId: string,
  ): Promise<GoalWithTasks> {
    await this.findOne(goalId, userId);
    await this.validateTaskOwnership([taskId], userId);

    // Upsert to avoid duplicate key error if already linked
    await this.prisma.goalTask.upsert({
      where: { goalId_taskId: { goalId, taskId } },
      create: { goalId, taskId },
      update: {},
    });

    return this.recalculateAndReturn(goalId, userId);
  }

  // ─── Remove a single task from a goal ─────────────────────────────────────

  async removeTask(
    goalId: string,
    taskId: string,
    userId: string,
  ): Promise<GoalWithTasks> {
    await this.findOne(goalId, userId);

    await this.prisma.goalTask.deleteMany({ where: { goalId, taskId } });

    return this.recalculateAndReturn(goalId, userId);
  }

  // ─── Delete goal ──────────────────────────────────────────────────────────

  async remove(id: string, userId: string): Promise<{ message: string }> {
    await this.findOne(id, userId);
    await this.prisma.goal.delete({ where: { id } });
    return { message: 'Goal deleted successfully' };
  }

  // ─── Internal: recalculate after task changes ─────────────────────────────

  private async recalculateAndReturn(
    goalId: string,
    userId: string,
  ): Promise<GoalWithTasks> {
    const goalWithTasks = await this.findOne(goalId, userId);
    const percentage = this.calculatePercentage(goalWithTasks.tasks);

    const updated = await this.prisma.goal.update({
      where: { id: goalId },
      data: { percentageCompleted: percentage },
      include: this.goalInclude,
    });

    return this.toGoalWithTasks(updated as GoalWithTaskRelations);
  }
}