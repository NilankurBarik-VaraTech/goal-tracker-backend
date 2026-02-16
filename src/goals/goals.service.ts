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

  private goalInclude = {
    goalTasks: { include: { task: true } },
  } as const;

  // ─── Create ───────────────────────────────────────────────────────────────

  async create(userId: string, dto: CreateGoalDto): Promise<GoalWithTasks> {
    const taskIds = dto.taskIds ?? [];
    const completeByTarget = new Date(dto.completeByTarget);

    // Validate that completeByTarget is in the future
    if (completeByTarget <= new Date()) {
      throw new BadRequestException(
        'completeByTarget must be a date in the future',
      );
    }

    const goal = await this.prisma.$transaction(async (tx) => {
      // Validate task ownership within transaction
      if (taskIds.length > 0) {
        const tasks = await tx.task.findMany({
          where: { id: { in: taskIds }, userId },
          select: { id: true },
        });
        if (tasks.length !== taskIds.length) {
          throw new BadRequestException(
            'One or more taskIds are invalid or do not belong to you',
          );
        }
      }

      // Fetch tasks to compute initial percentage
      const tasks = taskIds.length
        ? await tx.task.findMany({ where: { id: { in: taskIds } } })
        : [];

      const percentage = this.calculatePercentage(tasks);

      return tx.goal.create({
        data: {
          goalName: dto.goalName,
          description: dto.description,
          completeByTarget: completeByTarget,
          percentageCompleted: percentage,
          userId,
          goalTasks: {
            create: taskIds.map((taskId) => ({ taskId })),
          },
        },
        include: this.goalInclude,
      });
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
    const goal = await this.prisma.$transaction(async (tx) => {
      // Ownership check within transaction
      const existingGoal = await tx.goal.findUnique({
        where: { id },
        include: this.goalInclude,
      });

      if (!existingGoal) throw new NotFoundException(`Goal ${id} not found`);
      if (existingGoal.userId !== userId) {
        throw new ForbiddenException('You do not have access to this goal');
      }

      const updateData: Prisma.GoalUpdateInput = {};

      if (dto.goalName !== undefined) updateData.goalName = dto.goalName;
      if (dto.description !== undefined) updateData.description = dto.description;
      if (dto.completeByTarget !== undefined) {
        const newCompleteByTarget = new Date(dto.completeByTarget);
        // Validate that completeByTarget is not before the goal's createdAt
        if (newCompleteByTarget <= existingGoal.createdAt) {
          throw new BadRequestException(
            'completeByTarget must be after the goal creation date',
          );
        }
        updateData.completeByTarget = newCompleteByTarget;
      }

      // If tasks are being replaced, validate & recompute
      if (dto.taskIds !== undefined) {
        // Validate task ownership within transaction
        if (dto.taskIds.length > 0) {
          const tasks = await tx.task.findMany({
            where: { id: { in: dto.taskIds }, userId },
            select: { id: true },
          });
          if (tasks.length !== dto.taskIds.length) {
            throw new BadRequestException(
              'One or more taskIds are invalid or do not belong to you',
            );
          }
        }

        const tasks = dto.taskIds.length
          ? await tx.task.findMany({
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

      return tx.goal.update({
        where: { id },
        data: updateData,
        include: this.goalInclude,
      });
    });

    return this.toGoalWithTasks(goal as GoalWithTaskRelations);
  }

  // ─── Add a single task to a goal ──────────────────────────────────────────

  async addTask(
    goalId: string,
    taskId: string,
    userId: string,
  ): Promise<GoalWithTasks> {
    const goal = await this.prisma.$transaction(async (tx) => {
      // Validate goal ownership within transaction
      const existingGoal = await tx.goal.findUnique({ where: { id: goalId } });
      if (!existingGoal) throw new NotFoundException(`Goal ${goalId} not found`);
      if (existingGoal.userId !== userId) {
        throw new ForbiddenException('You do not have access to this goal');
      }

      // Validate task ownership within transaction
      const task = await tx.task.findUnique({ where: { id: taskId } });
      if (!task || task.userId !== userId) {
        throw new BadRequestException('Task does not belong to you');
      }

      // Upsert to avoid duplicate key error if already linked
      await tx.goalTask.upsert({
        where: { goalId_taskId: { goalId, taskId } },
        create: { goalId, taskId },
        update: {},
      });

      // Recalculate percentage
      const goalTasks = await tx.goalTask.findMany({
        where: { goalId },
        include: { task: { select: { completed: true } } },
      });

      const total = goalTasks.length;
      const done = goalTasks.filter((gt) => gt.task.completed).length;
      const percentage = total === 0 ? 0 : Math.round((done / total) * 100);

      return tx.goal.update({
        where: { id: goalId },
        data: { percentageCompleted: percentage },
        include: this.goalInclude,
      });
    });

    return this.toGoalWithTasks(goal as GoalWithTaskRelations);
  }

  // ─── Remove a single task from a goal ─────────────────────────────────────

  async removeTask(
    goalId: string,
    taskId: string,
    userId: string,
  ): Promise<GoalWithTasks> {
    const goal = await this.prisma.$transaction(async (tx) => {
      // Validate goal ownership within transaction
      const existingGoal = await tx.goal.findUnique({ where: { id: goalId } });
      if (!existingGoal) throw new NotFoundException(`Goal ${goalId} not found`);
      if (existingGoal.userId !== userId) {
        throw new ForbiddenException('You do not have access to this goal');
      }

      // Delete the task link
      await tx.goalTask.deleteMany({ where: { goalId, taskId } });

      // Recalculate percentage
      const goalTasks = await tx.goalTask.findMany({
        where: { goalId },
        include: { task: { select: { completed: true } } },
      });

      const total = goalTasks.length;
      const done = goalTasks.filter((gt) => gt.task.completed).length;
      const percentage = total === 0 ? 0 : Math.round((done / total) * 100);

      return tx.goal.update({
        where: { id: goalId },
        data: { percentageCompleted: percentage },
        include: this.goalInclude,
      });
    });

    return this.toGoalWithTasks(goal as GoalWithTaskRelations);
  }

  // ─── Delete goal ──────────────────────────────────────────────────────────

  async remove(id: string, userId: string): Promise<{ message: string }> {
    await this.prisma.$transaction(async (tx) => {
      // Verify ownership before deletion
      const goal = await tx.goal.findUnique({ where: { id } });
      if (!goal) throw new NotFoundException(`Goal ${id} not found`);
      if (goal.userId !== userId) {
        throw new ForbiddenException('You do not have access to this goal');
      }

      await tx.goal.delete({ where: { id } });
    });

    return { message: 'Goal deleted successfully' };
  }

}