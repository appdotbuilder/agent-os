import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { resetDB, createDB } from '../helpers';
import { db } from '../db';
import { usersTable, workspacesTable, tasksTable, remindersTable } from '../db/schema';
import { type UpdateReminderInput } from '../schema';
import { updateReminder } from '../handlers/update_reminder';
import { eq } from 'drizzle-orm';

describe('updateReminder', () => {
  beforeEach(createDB);
  afterEach(resetDB);

  let userId: number;
  let workspaceId: number;
  let taskId: number;
  let reminderId: number;

  beforeEach(async () => {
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
    userId = userResult[0].id;

    // Create workspace
    const workspaceResult = await db.insert(workspacesTable)
      .values({
        owner_id: userId,
        name: 'Test Workspace',
        settings: {}
      })
      .returning()
      .execute();
    workspaceId = workspaceResult[0].id;

    // Create task
    const taskResult = await db.insert(tasksTable)
      .values({
        workspace_id: workspaceId,
        title: 'Test Task',
        description: 'A task for testing',
        status: 'todo',
        priority: 'med'
      })
      .returning()
      .execute();
    taskId = taskResult[0].id;

    // Create reminder
    const reminderResult = await db.insert(remindersTable)
      .values({
        task_id: taskId,
        remind_at: new Date('2024-12-25T10:00:00Z'),
        method: 'app_push',
        status: 'scheduled'
      })
      .returning()
      .execute();
    reminderId = reminderResult[0].id;
  });

  it('should update reminder status', async () => {
    const input: UpdateReminderInput = {
      id: reminderId,
      status: 'sent'
    };

    const result = await updateReminder(input);

    expect(result.id).toEqual(reminderId);
    expect(result.task_id).toEqual(taskId);
    expect(result.status).toEqual('sent');
    expect(result.method).toEqual('app_push'); // Should remain unchanged
    expect(result.remind_at).toBeInstanceOf(Date);
  });

  it('should update reminder method', async () => {
    const input: UpdateReminderInput = {
      id: reminderId,
      method: 'email'
    };

    const result = await updateReminder(input);

    expect(result.id).toEqual(reminderId);
    expect(result.method).toEqual('email');
    expect(result.status).toEqual('scheduled'); // Should remain unchanged
    expect(result.task_id).toEqual(taskId);
  });

  it('should update reminder timing', async () => {
    const newTime = new Date('2024-12-26T15:30:00Z');
    const input: UpdateReminderInput = {
      id: reminderId,
      remind_at: newTime
    };

    const result = await updateReminder(input);

    expect(result.id).toEqual(reminderId);
    expect(result.remind_at).toEqual(newTime);
    expect(result.status).toEqual('scheduled'); // Should remain unchanged
    expect(result.method).toEqual('app_push'); // Should remain unchanged
  });

  it('should update multiple fields simultaneously', async () => {
    const newTime = new Date('2024-12-30T12:00:00Z');
    const input: UpdateReminderInput = {
      id: reminderId,
      remind_at: newTime,
      method: 'calendar',
      status: 'cancelled'
    };

    const result = await updateReminder(input);

    expect(result.id).toEqual(reminderId);
    expect(result.remind_at).toEqual(newTime);
    expect(result.method).toEqual('calendar');
    expect(result.status).toEqual('cancelled');
    expect(result.task_id).toEqual(taskId);
  });

  it('should persist changes to database', async () => {
    const input: UpdateReminderInput = {
      id: reminderId,
      status: 'sent',
      method: 'email'
    };

    await updateReminder(input);

    // Query database directly to verify persistence
    const reminders = await db.select()
      .from(remindersTable)
      .where(eq(remindersTable.id, reminderId))
      .execute();

    expect(reminders).toHaveLength(1);
    expect(reminders[0].status).toEqual('sent');
    expect(reminders[0].method).toEqual('email');
    expect(reminders[0].task_id).toEqual(taskId);
  });

  it('should handle updating only non-timing fields', async () => {
    const input: UpdateReminderInput = {
      id: reminderId,
      status: 'cancelled',
      method: 'email'
    };

    const result = await updateReminder(input);

    expect(result.id).toEqual(reminderId);
    expect(result.status).toEqual('cancelled');
    expect(result.method).toEqual('email');
    expect(result.remind_at).toBeInstanceOf(Date); // Should remain unchanged
    expect(result.remind_at).toEqual(new Date('2024-12-25T10:00:00Z'));
  });

  it('should throw error for non-existent reminder', async () => {
    const input: UpdateReminderInput = {
      id: 99999,
      status: 'sent'
    };

    await expect(updateReminder(input)).rejects.toThrow(/Reminder with id 99999 not found/i);
  });

  it('should maintain scheduling integrity when updating from sent back to scheduled', async () => {
    // First update to sent
    await updateReminder({
      id: reminderId,
      status: 'sent'
    });

    // Then update back to scheduled with new time
    const futureTime = new Date('2025-01-15T09:00:00Z');
    const input: UpdateReminderInput = {
      id: reminderId,
      status: 'scheduled',
      remind_at: futureTime
    };

    const result = await updateReminder(input);

    expect(result.status).toEqual('scheduled');
    expect(result.remind_at).toEqual(futureTime);
    
    // Verify in database
    const updatedReminder = await db.select()
      .from(remindersTable)
      .where(eq(remindersTable.id, reminderId))
      .execute();

    expect(updatedReminder[0].status).toEqual('scheduled');
    expect(updatedReminder[0].remind_at).toEqual(futureTime);
  });

  it('should handle partial updates without affecting unchanged fields', async () => {
    // Get initial state
    const initialReminder = await db.select()
      .from(remindersTable)
      .where(eq(remindersTable.id, reminderId))
      .execute();

    const initialTime = initialReminder[0].remind_at;
    const initialMethod = initialReminder[0].method;

    // Update only status
    const input: UpdateReminderInput = {
      id: reminderId,
      status: 'cancelled'
    };

    const result = await updateReminder(input);

    expect(result.status).toEqual('cancelled');
    expect(result.remind_at).toEqual(initialTime); // Should remain unchanged
    expect(result.method).toEqual(initialMethod); // Should remain unchanged
    expect(result.task_id).toEqual(taskId);
  });
});