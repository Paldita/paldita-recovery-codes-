import { v4 as uuid } from 'uuid';

export interface RufloTask {
  id: string;
  title: string;
  description: string;
  status: 'pending' | 'running' | 'completed' | 'failed';
  assignee?: string;
  createdAt: string;
  updatedAt: string;
}

export class RufloTaskCoordinator {
  private tasks = new Map<string, RufloTask>();

  submitTask(title: string, description: string): RufloTask {
    const task: RufloTask = {
      id: uuid(),
      title,
      description,
      status: 'pending',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    this.tasks.set(task.id, task);
    return task;
  }

  listTasks(): RufloTask[] {
    return Array.from(this.tasks.values()).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  }

  assignTask(taskId: string, assignee: string): RufloTask {
    const task = this.tasks.get(taskId);
    if (!task) {
      throw new Error(`Ruflo task not found: ${taskId}`);
    }
    task.assignee = assignee;
    task.updatedAt = new Date().toISOString();
    return task;
  }

  updateTaskStatus(taskId: string, status: RufloTask['status']): RufloTask {
    const task = this.tasks.get(taskId);
    if (!task) {
      throw new Error(`Ruflo task not found: ${taskId}`);
    }
    task.status = status;
    task.updatedAt = new Date().toISOString();
    return task;
  }

  getTask(taskId: string): RufloTask | undefined {
    return this.tasks.get(taskId);
  }

  completeTask(taskId: string): RufloTask {
    return this.updateTaskStatus(taskId, 'completed');
  }
}
