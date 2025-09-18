import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { resetDB, createDB } from '../helpers';
import { db } from '../db';
import { usersTable, workspacesTable, tasksTable, remindersTable } from '../db/schema';
import { type GetRemindersInput, type CreateUserInput, type CreateWorkspaceInput, type CreateTaskInput, type CreateReminderInput } from '../schema';
import { getReminders, getReminder } from '../handlers/get_reminders';

describe('getReminders', () => {
  beforeEach(createDB);
  afterEach(resetDB);

  it('should get reminders for a workspace', async () => {
    // Create prerequisite data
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
    const userId = userResult[0].id;

    const workspaceResult = await db.insert(workspacesTable)
      .values({
        owner_id: userId,
        name: 'Test Workspace',
        settings: {}
      })
      .returning()
      .execute();
    const workspaceId = workspaceResult[0].id;

    const taskResult = await db.insert(tasksTable)
      .values({
        workspace_id: workspaceId,
        title: 'Test Task',
        description: 'A test task',
        status: 'todo',
        priority: 'med',
        due_at: null,
        assignee_id: null,
        linked_note_id: null
      })
      .returning()
      .execute();
    const taskId = taskResult[0].id;

    const reminderTime = new Date(Date.now() + 2 * 60 * 60 * 1000); // 2 hours from now

    await db.insert(remindersTable)
      .values({
        task_id: taskId,
        remind_at: reminderTime,
        method: 'email',
        status: 'scheduled'
      })
      .execute();

    // Test input
    const input: GetRemindersInput = {
      workspace_id: workspaceId
    };

    const result = await getReminders(input);

    // Verify results
    expect(result).toHaveLength(1);
    expect(result[0].task_id).toEqual(taskId);
    expect(result[0].method).toEqual('email');
    expect(result[0].status).toEqual('scheduled');
    expect(result[0].remind_at).toBeInstanceOf(Date);
    expect(result[0].created_at).toBeInstanceOf(Date);
    expect(result[0].id).toBeDefined();
  });

  it('should filter reminders by upcoming_hours', async () => {
    // Create prerequisite data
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
    const userId = userResult[0].id;

    const workspaceResult = await db.insert(workspacesTable)
      .values({
        owner_id: userId,
        name: 'Test Workspace',
        settings: {}
      })
      .returning()
      .execute();
    const workspaceId = workspaceResult[0].id;

    const taskResult = await db.insert(tasksTable)
      .values({
        workspace_id: workspaceId,
        title: 'Test Task',
        description: 'A test task',
        status: 'todo',
        priority: 'med',
        due_at: null,
        assignee_id: null,
        linked_note_id: null
      })
      .returning()
      .execute();
    const taskId = taskResult[0].id;

    // Create reminders at different times
    const nearReminder = new Date(Date.now() + 1 * 60 * 60 * 1000); // 1 hour from now
    const farReminder = new Date(Date.now() + 5 * 60 * 60 * 1000); // 5 hours from now

    await db.insert(remindersTable)
      .values([
        {
          task_id: taskId,
          remind_at: nearReminder,
          method: 'email',
          status: 'scheduled'
        },
        {
          task_id: taskId,
          remind_at: farReminder,
          method: 'app_push',
          status: 'scheduled'
        }
      ])
      .execute();

    // Test with 3-hour window - should only get the near reminder
    const input: GetRemindersInput = {
      workspace_id: workspaceId,
      upcoming_hours: 3
    };

    const result = await getReminders(input);

    // Should only return the reminder within 3 hours
    expect(result).toHaveLength(1);
    expect(result[0].method).toEqual('email');
    expect(result[0].remind_at.getTime()).toEqual(nearReminder.getTime());
  });

  it('should return empty array for workspace with no reminders', async () => {
    // Create prerequisite data without reminders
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
    const userId = userResult[0].id;

    const workspaceResult = await db.insert(workspacesTable)
      .values({
        owner_id: userId,
        name: 'Test Workspace',
        settings: {}
      })
      .returning()
      .execute();
    const workspaceId = workspaceResult[0].id;

    const input: GetRemindersInput = {
      workspace_id: workspaceId
    };

    const result = await getReminders(input);

    expect(result).toHaveLength(0);
  });

  it('should only return reminders for the specified workspace', async () => {
    // Create two workspaces with separate reminders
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
    const userId = userResult[0].id;

    const [workspace1, workspace2] = await db.insert(workspacesTable)
      .values([
        { owner_id: userId, name: 'Workspace 1', settings: {} },
        { owner_id: userId, name: 'Workspace 2', settings: {} }
      ])
      .returning()
      .execute();

    const [task1, task2] = await db.insert(tasksTable)
      .values([
        {
          workspace_id: workspace1.id,
          title: 'Task 1',
          description: null,
          status: 'todo',
          priority: 'med',
          due_at: null,
          assignee_id: null,
          linked_note_id: null
        },
        {
          workspace_id: workspace2.id,
          title: 'Task 2',
          description: null,
          status: 'todo',
          priority: 'med',
          due_at: null,
          assignee_id: null,
          linked_note_id: null
        }
      ])
      .returning()
      .execute();

    const reminderTime = new Date(Date.now() + 1 * 60 * 60 * 1000);

    await db.insert(remindersTable)
      .values([
        {
          task_id: task1.id,
          remind_at: reminderTime,
          method: 'email',
          status: 'scheduled'
        },
        {
          task_id: task2.id,
          remind_at: reminderTime,
          method: 'app_push',
          status: 'scheduled'
        }
      ])
      .execute();

    // Query for workspace 1 only
    const input: GetRemindersInput = {
      workspace_id: workspace1.id
    };

    const result = await getReminders(input);

    // Should only return reminder from workspace 1
    expect(result).toHaveLength(1);
    expect(result[0].task_id).toEqual(task1.id);
    expect(result[0].method).toEqual('email');
  });
});

describe('getReminder', () => {
  beforeEach(createDB);
  afterEach(resetDB);

  it('should get a specific reminder by ID', async () => {
    // Create prerequisite data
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
    const userId = userResult[0].id;

    const workspaceResult = await db.insert(workspacesTable)
      .values({
        owner_id: userId,
        name: 'Test Workspace',
        settings: {}
      })
      .returning()
      .execute();
    const workspaceId = workspaceResult[0].id;

    const taskResult = await db.insert(tasksTable)
      .values({
        workspace_id: workspaceId,
        title: 'Test Task',
        description: 'A test task',
        status: 'todo',
        priority: 'high',
        due_at: null,
        assignee_id: null,
        linked_note_id: null
      })
      .returning()
      .execute();
    const taskId = taskResult[0].id;

    const reminderTime = new Date(Date.now() + 2 * 60 * 60 * 1000);

    const reminderResult = await db.insert(remindersTable)
      .values({
        task_id: taskId,
        remind_at: reminderTime,
        method: 'calendar',
        status: 'scheduled'
      })
      .returning()
      .execute();
    const reminderId = reminderResult[0].id;

    const result = await getReminder(reminderId);

    // Verify results
    expect(result).not.toBeNull();
    expect(result!.id).toEqual(reminderId);
    expect(result!.task_id).toEqual(taskId);
    expect(result!.method).toEqual('calendar');
    expect(result!.status).toEqual('scheduled');
    expect(result!.remind_at).toBeInstanceOf(Date);
    expect(result!.created_at).toBeInstanceOf(Date);
  });

  it('should return null for non-existent reminder ID', async () => {
    const result = await getReminder(99999);
    expect(result).toBeNull();
  });

  it('should handle date conversion properly', async () => {
    // Create prerequisite data
    const userResult = await db.insert(usersTable)
      .values({
        email: 'test@example.com',
        display_name: 'Test User',
        timezone: 'UTC',
        llm_provider: 'anthropic',
        llm_model: 'claude-3-sonnet'
      })
      .returning()
      .execute();
    const userId = userResult[0].id;

    const workspaceResult = await db.insert(workspacesTable)
      .values({
        owner_id: userId,
        name: 'Test Workspace',
        settings: {}
      })
      .returning()
      .execute();
    const workspaceId = workspaceResult[0].id;

    const taskResult = await db.insert(tasksTable)
      .values({
        workspace_id: workspaceId,
        title: 'Date Test Task',
        description: null,
        status: 'doing',
        priority: 'low',
        due_at: null,
        assignee_id: null,
        linked_note_id: null
      })
      .returning()
      .execute();
    const taskId = taskResult[0].id;

    const specificTime = new Date('2024-12-15T10:30:00Z');

    const reminderResult = await db.insert(remindersTable)
      .values({
        task_id: taskId,
        remind_at: specificTime,
        method: 'app_push',
        status: 'sent'
      })
      .returning()
      .execute();
    const reminderId = reminderResult[0].id;

    const result = await getReminder(reminderId);

    expect(result).not.toBeNull();
    expect(result!.remind_at).toBeInstanceOf(Date);
    expect(result!.remind_at.toISOString()).toEqual(specificTime.toISOString());
    expect(result!.created_at).toBeInstanceOf(Date);
    expect(typeof result!.id).toEqual('number');
  });
});