export interface TaskEntity {
  id: string;
  taskName: string;
  description: string | null;
  completed: boolean;
  createdAt: Date;
  updatedAt: Date;
  userId: string;
}

export type TaskSortField = 'createdAt' | 'completed';
export type SortOrder = 'asc' | 'desc';