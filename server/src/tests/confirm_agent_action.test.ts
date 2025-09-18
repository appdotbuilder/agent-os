import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { resetDB, createDB } from '../helpers';
import { db } from '../db';
import { usersTable, workspacesTable, notesTable, tasksTable, remindersTable, agentEventsTable } from '../db/schema';
import { type ConfirmAgentEventInput } from '../schema';
import { confirmAgentAction } from '../handlers/confirm_agent_action';
import { eq } from 'drizzle-orm';

describe('confirmAgentAction', () => {
  beforeEach(createDB);
  afterEach(resetDB);

  let testUser: any;
  let testWorkspace: any;
  let testNote: any;
  let testTask: any;

  beforeEach(async () => {
    // Create test user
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
    testUser = userResult[0];

    // Create test workspace
    const workspaceResult = await db.insert(workspacesTable)
      .values({
        owner_id: testUser.id,
        name: 'Test Workspace',
        settings: {}
      })
      .returning()
      .execute();
    testWorkspace = workspaceResult[0];

    // Create test note
    const noteResult = await db.insert(notesTable)
      .values({
        workspace_id: testWorkspace.id,
        title: 'Test Note',
        source: 'manual',
        content_md: 'Test content',
        transcript_text: null,
        summary_text: null,
        entities: null,
        created_by: testUser.id
      })
      .returning()
      .execute();
    testNote = noteResult[0];

    // Create test task
    const taskResult = await db.insert(tasksTable)
      .values({
        workspace_id: testWorkspace.id,
        title: 'Test Task',
        description: 'Test description',
        status: 'todo',
        priority: 'med',
        due_at: null,
        assignee_id: null,
        linked_note_id: null
      })
      .returning()
      .execute();
    testTask = taskResult[0];
  });

  it('should approve and execute task manager create_task action', async () => {
    // Create agent event for task creation
    const agentEventResult = await db.insert(agentEventsTable)
      .values({
        workspace_id: testWorkspace.id,
        agent: 'task_manager',
        action: 'create_task',
        input: {
          title: 'New Agent Task',
          description: 'Created by agent',
          priority: 'high',
          assignee_id: testUser.id
        },
        output: null,
        status: 'awaiting_confirmation'
      })
      .returning()
      .execute();

    const input: ConfirmAgentEventInput = {
      event_id: agentEventResult[0].id,
      approved: true
    };

    const result = await confirmAgentAction(input);

    expect(result.success).toBe(true);
    expect(result.message).toEqual('Agent action approved and executed successfully');

    // Verify agent event was updated to executed status
    const updatedAgentEvents = await db.select()
      .from(agentEventsTable)
      .where(eq(agentEventsTable.id, agentEventResult[0].id))
      .execute();

    expect(updatedAgentEvents[0].status).toEqual('executed');
    expect(updatedAgentEvents[0].output).toBeDefined();
    expect((updatedAgentEvents[0].output as any).task_id).toBeDefined();

    // Verify task was actually created
    const tasks = await db.select()
      .from(tasksTable)
      .where(eq(tasksTable.id, (updatedAgentEvents[0].output as any).task_id))
      .execute();

    expect(tasks).toHaveLength(1);
    expect(tasks[0].title).toEqual('New Agent Task');
    expect(tasks[0].description).toEqual('Created by agent');
    expect(tasks[0].priority).toEqual('high');
    expect(tasks[0].assignee_id).toEqual(testUser.id);
  });

  it('should approve and execute task manager update_task action', async () => {
    const agentEventResult = await db.insert(agentEventsTable)
      .values({
        workspace_id: testWorkspace.id,
        agent: 'task_manager',
        action: 'update_task',
        input: {
          task_id: testTask.id,
          title: 'Updated Task Title',
          status: 'doing',
          priority: 'high'
        },
        output: null,
        status: 'awaiting_confirmation'
      })
      .returning()
      .execute();

    const input: ConfirmAgentEventInput = {
      event_id: agentEventResult[0].id,
      approved: true
    };

    const result = await confirmAgentAction(input);

    expect(result.success).toBe(true);

    // Verify task was updated
    const updatedTasks = await db.select()
      .from(tasksTable)
      .where(eq(tasksTable.id, testTask.id))
      .execute();

    expect(updatedTasks[0].title).toEqual('Updated Task Title');
    expect(updatedTasks[0].status).toEqual('doing');
    expect(updatedTasks[0].priority).toEqual('high');
  });

  it('should approve and execute note processor update_note action', async () => {
    const agentEventResult = await db.insert(agentEventsTable)
      .values({
        workspace_id: testWorkspace.id,
        agent: 'note_processor',
        action: 'update_note',
        input: {
          note_id: testNote.id,
          title: 'AI Enhanced Note',
          summary_text: 'This is an AI-generated summary',
          entities: { people: ['John Doe'], topics: ['AI', 'Testing'] }
        },
        output: null,
        status: 'awaiting_confirmation'
      })
      .returning()
      .execute();

    const input: ConfirmAgentEventInput = {
      event_id: agentEventResult[0].id,
      approved: true
    };

    const result = await confirmAgentAction(input);

    expect(result.success).toBe(true);

    // Verify note was updated
    const updatedNotes = await db.select()
      .from(notesTable)
      .where(eq(notesTable.id, testNote.id))
      .execute();

    expect(updatedNotes[0].title).toEqual('AI Enhanced Note');
    expect(updatedNotes[0].summary_text).toEqual('This is an AI-generated summary');
    expect(updatedNotes[0].entities).toEqual({ people: ['John Doe'], topics: ['AI', 'Testing'] });
  });

  it('should approve and execute reminder agent create_reminder action', async () => {
    const remindAt = new Date('2024-01-15T10:00:00Z');
    const agentEventResult = await db.insert(agentEventsTable)
      .values({
        workspace_id: testWorkspace.id,
        agent: 'reminder_agent',
        action: 'create_reminder',
        input: {
          task_id: testTask.id,
          remind_at: remindAt.toISOString(),
          method: 'email',
          status: 'scheduled'
        },
        output: null,
        status: 'awaiting_confirmation'
      })
      .returning()
      .execute();

    const input: ConfirmAgentEventInput = {
      event_id: agentEventResult[0].id,
      approved: true
    };

    const result = await confirmAgentAction(input);

    expect(result.success).toBe(true);

    // Verify reminder was created
    const reminders = await db.select()
      .from(remindersTable)
      .where(eq(remindersTable.task_id, testTask.id))
      .execute();

    expect(reminders).toHaveLength(1);
    expect(reminders[0].method).toEqual('email');
    expect(reminders[0].status).toEqual('scheduled');
    expect(reminders[0].remind_at.toISOString()).toEqual(remindAt.toISOString());
  });

  it('should reject agent action and mark as cancelled', async () => {
    const agentEventResult = await db.insert(agentEventsTable)
      .values({
        workspace_id: testWorkspace.id,
        agent: 'task_manager',
        action: 'create_task',
        input: { title: 'Rejected Task' },
        output: null,
        status: 'awaiting_confirmation'
      })
      .returning()
      .execute();

    const input: ConfirmAgentEventInput = {
      event_id: agentEventResult[0].id,
      approved: false
    };

    const result = await confirmAgentAction(input);

    expect(result.success).toBe(true);
    expect(result.message).toEqual('Agent action rejected and cancelled');

    // Verify agent event was marked as error (rejection)
    const updatedAgentEvents = await db.select()
      .from(agentEventsTable)
      .where(eq(agentEventsTable.id, agentEventResult[0].id))
      .execute();

    expect(updatedAgentEvents[0].status).toEqual('error');
    expect((updatedAgentEvents[0].output as any).error).toEqual('Action rejected by user');

    // Verify no task was created
    const tasks = await db.select()
      .from(tasksTable)
      .where(eq(tasksTable.title, 'Rejected Task'))
      .execute();

    expect(tasks).toHaveLength(0);
  });

  it('should handle non-existent agent event', async () => {
    const input: ConfirmAgentEventInput = {
      event_id: 99999,
      approved: true
    };

    const result = await confirmAgentAction(input);

    expect(result.success).toBe(false);
    expect(result.message).toEqual('Agent event not found or not in awaiting confirmation status');
  });

  it('should handle agent event not in awaiting_confirmation status', async () => {
    const agentEventResult = await db.insert(agentEventsTable)
      .values({
        workspace_id: testWorkspace.id,
        agent: 'task_manager',
        action: 'create_task',
        input: { title: 'Already Executed Task' },
        output: { task_id: 123 },
        status: 'executed' // Already executed
      })
      .returning()
      .execute();

    const input: ConfirmAgentEventInput = {
      event_id: agentEventResult[0].id,
      approved: true
    };

    const result = await confirmAgentAction(input);

    expect(result.success).toBe(false);
    expect(result.message).toEqual('Agent event not found or not in awaiting confirmation status');
  });

  it('should handle execution failure and mark event as error', async () => {
    // Create agent event with invalid task_id for update (should fail)
    const agentEventResult = await db.insert(agentEventsTable)
      .values({
        workspace_id: testWorkspace.id,
        agent: 'task_manager',
        action: 'update_task',
        input: {
          task_id: 99999, // Non-existent task
          title: 'This will fail'
        },
        output: null,
        status: 'awaiting_confirmation'
      })
      .returning()
      .execute();

    const input: ConfirmAgentEventInput = {
      event_id: agentEventResult[0].id,
      approved: true
    };

    const result = await confirmAgentAction(input);

    expect(result.success).toBe(false);
    expect(result.message).toMatch(/Agent action approved but execution failed/);

    // Verify agent event was marked as error
    const updatedAgentEvents = await db.select()
      .from(agentEventsTable)
      .where(eq(agentEventsTable.id, agentEventResult[0].id))
      .execute();

    expect(updatedAgentEvents[0].status).toEqual('error');
    expect((updatedAgentEvents[0].output as any).error).toBeDefined();
  });

  it('should handle unknown agent type', async () => {
    const agentEventResult = await db.insert(agentEventsTable)
      .values({
        workspace_id: testWorkspace.id,
        agent: 'unknown_agent',
        action: 'some_action',
        input: { test: 'data' },
        output: null,
        status: 'awaiting_confirmation'
      })
      .returning()
      .execute();

    const input: ConfirmAgentEventInput = {
      event_id: agentEventResult[0].id,
      approved: true
    };

    const result = await confirmAgentAction(input);

    expect(result.success).toBe(false);
    expect(result.message).toMatch(/Unknown agent type: unknown_agent/);
  });

  it('should handle unknown action for known agent', async () => {
    const agentEventResult = await db.insert(agentEventsTable)
      .values({
        workspace_id: testWorkspace.id,
        agent: 'task_manager',
        action: 'unknown_action',
        input: { test: 'data' },
        output: null,
        status: 'awaiting_confirmation'
      })
      .returning()
      .execute();

    const input: ConfirmAgentEventInput = {
      event_id: agentEventResult[0].id,
      approved: true
    };

    const result = await confirmAgentAction(input);

    expect(result.success).toBe(false);
    expect(result.message).toMatch(/Unknown task manager action: unknown_action/);
  });
});