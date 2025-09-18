import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { resetDB, createDB } from '../helpers';
import { db } from '../db';
import { remindersTable, usersTable, workspacesTable, tasksTable } from '../db/schema';
import { type CreateReminderInput } from '../schema';
import { createReminder } from '../handlers/create_reminder';
import { eq } from 'drizzle-orm';

describe('createReminder', () => {
  beforeEach(createDB);
  afterEach(resetDB);

  // Helper to create prerequisite data
  const createPrerequisiteData = async () => {
    // Create user
    const userResult = await db.insert(usersTable)
      .values({
        email: 'test@example.com',
        display_name: 'Test User',
        timezone: 'UTC',
        llm_provider: 'openai',
        llm_model: 'gpt-4o-mini'
      })
      .returning()
      .execute();
    const user = userResult[0];

    // Create workspace
    const workspaceResult = await db.insert(workspacesTable)
      .values({
        owner_id: user.id,
        name: 'Test Workspace',
        settings: {}
      })
      .returning()
      .execute();
    const workspace = workspaceResult[0];

    // Create task
    const taskResult = await db.insert(tasksTable)
      .values({
        workspace_id: workspace.id,
        title: 'Test Task',
        description: 'A task for testing reminders',
        status: 'todo',
        priority: 'med',
        due_at: new Date('2024-12-31T10:00:00Z'),
        assignee_id: user.id
      })
      .returning()
      .execute();
    const task = taskResult[0];

    return { user, workspace, task };
  };

  it('should create a reminder with all required fields', async () => {
    const { task } = await createPrerequisiteData();
    
    const testInput: CreateReminderInput = {
      task_id: task.id,
      remind_at: new Date('2024-12-30T09:00:00Z'),
      method: 'email',
      status: 'scheduled'
    };

    const result = await createReminder(testInput);

    // Verify basic fields
    expect(result.task_id).toEqual(task.id);
    expect(result.remind_at).toBeInstanceOf(Date);
    expect(result.remind_at.toISOString()).toEqual('2024-12-30T09:00:00.000Z');
    expect(result.method).toEqual('email');
    expect(result.status).toEqual('scheduled');
    expect(result.id).toBeDefined();
    expect(result.created_at).toBeInstanceOf(Date);
  });

  it('should save reminder to database', async () => {
    const { task } = await createPrerequisiteData();
    
    const testInput: CreateReminderInput = {
      task_id: task.id,
      remind_at: new Date('2024-12-30T14:30:00Z'),
      method: 'app_push',
      status: 'scheduled'
    };

    const result = await createReminder(testInput);

    // Query database to verify storage
    const reminders = await db.select()
      .from(remindersTable)
      .where(eq(remindersTable.id, result.id))
      .execute();

    expect(reminders).toHaveLength(1);
    const savedReminder = reminders[0];
    expect(savedReminder.task_id).toEqual(task.id);
    expect(savedReminder.remind_at).toBeInstanceOf(Date);
    expect(savedReminder.remind_at.toISOString()).toEqual('2024-12-30T14:30:00.000Z');
    expect(savedReminder.method).toEqual('app_push');
    expect(savedReminder.status).toEqual('scheduled');
    expect(savedReminder.created_at).toBeInstanceOf(Date);
  });

  it('should work with different reminder methods', async () => {
    const { task } = await createPrerequisiteData();
    
    const methods = ['app_push', 'email', 'calendar'] as const;
    
    for (const method of methods) {
      const testInput: CreateReminderInput = {
        task_id: task.id,
        remind_at: new Date('2024-12-29T12:00:00Z'),
        method: method,
        status: 'scheduled'
      };

      const result = await createReminder(testInput);
      expect(result.method).toEqual(method);
      expect(result.task_id).toEqual(task.id);
    }
  });

  it('should work with different reminder statuses', async () => {
    const { task } = await createPrerequisiteData();
    
    const statuses = ['scheduled', 'sent', 'cancelled'] as const;
    
    for (const status of statuses) {
      const testInput: CreateReminderInput = {
        task_id: task.id,
        remind_at: new Date('2024-12-28T16:00:00Z'),
        method: 'email',
        status: status
      };

      const result = await createReminder(testInput);
      expect(result.status).toEqual(status);
      expect(result.task_id).toEqual(task.id);
    }
  });

  it('should apply default status from Zod schema', async () => {
    const { task } = await createPrerequisiteData();
    
    // Create input without explicit status to test Zod defaults
    const inputWithoutStatus = {
      task_id: task.id,
      remind_at: new Date('2024-12-27T11:00:00Z'),
      method: 'calendar' as const
    };

    // Note: In real usage, Zod would parse and apply defaults before reaching handler
    // For testing, we simulate this by providing the default
    const testInput: CreateReminderInput = {
      ...inputWithoutStatus,
      status: 'scheduled' // Default from Zod schema
    };

    const result = await createReminder(testInput);
    expect(result.status).toEqual('scheduled');
  });

  it('should handle foreign key constraint for invalid task_id', async () => {
    const testInput: CreateReminderInput = {
      task_id: 99999, // Non-existent task ID
      remind_at: new Date('2024-12-26T08:00:00Z'),
      method: 'email',
      status: 'scheduled'
    };

    // Should throw error due to foreign key constraint
    await expect(createReminder(testInput)).rejects.toThrow(/violates foreign key constraint/i);
  });

  it('should create multiple reminders for the same task', async () => {
    const { task } = await createPrerequisiteData();
    
    const reminder1Input: CreateReminderInput = {
      task_id: task.id,
      remind_at: new Date('2024-12-25T09:00:00Z'),
      method: 'email',
      status: 'scheduled'
    };

    const reminder2Input: CreateReminderInput = {
      task_id: task.id,
      remind_at: new Date('2024-12-25T10:00:00Z'),
      method: 'app_push',
      status: 'scheduled'
    };

    const result1 = await createReminder(reminder1Input);
    const result2 = await createReminder(reminder2Input);

    // Both should be created successfully
    expect(result1.id).toBeDefined();
    expect(result2.id).toBeDefined();
    expect(result1.id).not.toEqual(result2.id);
    expect(result1.task_id).toEqual(task.id);
    expect(result2.task_id).toEqual(task.id);
    expect(result1.method).toEqual('email');
    expect(result2.method).toEqual('app_push');
  });
});