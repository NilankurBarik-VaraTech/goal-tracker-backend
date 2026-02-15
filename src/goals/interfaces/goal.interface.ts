import { Task } from '@prisma/client';

export interface GoalWithTasks {
  id: string;
  goalName: string;
  description: string | null;
  completeByTarget: Date;
  percentageCompleted: number;
  createdAt: Date;
  updatedAt: Date;
  userId: string;
  tasks: Task[];
}