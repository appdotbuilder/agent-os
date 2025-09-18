import { db } from '../db';
import { tasksTable } from '../db/schema';
import { type GetTasksInput, type Task } from '../schema';
import { eq, and, type SQL } from 'drizzle-orm';

export async function getTasks(input: GetTasksInput): Promise<Task[]> {
  try {
    // Build conditions array for filtering
    const conditions: SQL<unknown>[] = [];
    
    // Always filter by workspace_id
    conditions.push(eq(tasksTable.workspace_id, input.workspace_id));

    // Add optional filters
    if (input.status) {
      conditions.push(eq(tasksTable.status, input.status));
    }

    if (input.priority) {
      conditions.push(eq(tasksTable.priority, input.priority));
    }

    if (input.assignee_id !== undefined) {
      conditions.push(eq(tasksTable.assignee_id, input.assignee_id));
    }

    // Build the complete query with all parameters at once
    const baseQuery = db.select()
      .from(tasksTable)
      .where(conditions.length === 1 ? conditions[0] : and(...conditions));

    // Apply pagination parameters and execute
    const results = await baseQuery
      .limit(input.limit ?? 1000) // Default limit to prevent unbounded queries
      .offset(input.offset ?? 0)
      .execute();

    return results;
  } catch (error) {
    console.error('Failed to get tasks:', error);
    throw error;
  }
}

export async function getTask(taskId: number): Promise<Task | null> {
  try {
    const results = await db.select()
      .from(tasksTable)
      .where(eq(tasksTable.id, taskId))
      .execute();

    return results[0] || null;
  } catch (error) {
    console.error('Failed to get task:', error);
    throw error;
  }
}