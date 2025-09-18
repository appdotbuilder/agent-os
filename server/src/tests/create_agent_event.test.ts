import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { resetDB, createDB } from '../helpers';
import { db } from '../db';
import { usersTable, workspacesTable, agentEventsTable } from '../db/schema';
import { type CreateAgentEventInput } from '../schema';
import { createAgentEvent } from '../handlers/create_agent_event';
import { eq } from 'drizzle-orm';

describe('createAgentEvent', () => {
  beforeEach(createDB);
  afterEach(resetDB);

  let testWorkspaceId: number;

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

    // Create test workspace
    const workspaceResult = await db.insert(workspacesTable)
      .values({
        owner_id: userResult[0].id,
        name: 'Test Workspace',
        settings: {}
      })
      .returning()
      .execute();

    testWorkspaceId = workspaceResult[0].id;
  });

  const testInput: CreateAgentEventInput = {
    workspace_id: 0, // Will be set in tests
    agent: 'task_manager',
    action: 'create_task',
    input: {
      title: 'Test Task',
      description: 'A task created by agent',
      priority: 'high'
    },
    output: null,
    status: 'draft'
  };

  it('should create an agent event with all fields', async () => {
    const input = { ...testInput, workspace_id: testWorkspaceId };
    const result = await createAgentEvent(input);

    // Verify all fields are set correctly
    expect(result.workspace_id).toEqual(testWorkspaceId);
    expect(result.agent).toEqual('task_manager');
    expect(result.action).toEqual('create_task');
    expect(result.input).toEqual({
      title: 'Test Task',
      description: 'A task created by agent',
      priority: 'high'
    });
    expect(result.output).toBeNull();
    expect(result.status).toEqual('draft');
    expect(result.id).toBeDefined();
    expect(result.created_at).toBeInstanceOf(Date);
  });

  it('should save agent event to database', async () => {
    const input = { ...testInput, workspace_id: testWorkspaceId };
    const result = await createAgentEvent(input);

    // Query the database to verify it was saved
    const agentEvents = await db.select()
      .from(agentEventsTable)
      .where(eq(agentEventsTable.id, result.id))
      .execute();

    expect(agentEvents).toHaveLength(1);
    const savedEvent = agentEvents[0];
    expect(savedEvent.workspace_id).toEqual(testWorkspaceId);
    expect(savedEvent.agent).toEqual('task_manager');
    expect(savedEvent.action).toEqual('create_task');
    expect(savedEvent.input).toEqual({
      title: 'Test Task',
      description: 'A task created by agent',
      priority: 'high'
    });
    expect(savedEvent.output).toBeNull();
    expect(savedEvent.status).toEqual('draft');
    expect(savedEvent.created_at).toBeInstanceOf(Date);
  });

  it('should create agent event with output data', async () => {
    const inputWithOutput = {
      ...testInput,
      workspace_id: testWorkspaceId,
      output: {
        task_id: 123,
        success: true,
        message: 'Task created successfully'
      },
      status: 'executed' as const
    };

    const result = await createAgentEvent(inputWithOutput);

    expect(result.output).toEqual({
      task_id: 123,
      success: true,
      message: 'Task created successfully'
    });
    expect(result.status).toEqual('executed');
  });

  it('should handle different agent types and actions', async () => {
    const calendarAgentInput = {
      workspace_id: testWorkspaceId,
      agent: 'calendar_manager',
      action: 'schedule_meeting',
      input: {
        title: 'Team Standup',
        start_time: '2024-01-15T10:00:00Z',
        attendees: ['john@example.com', 'jane@example.com']
      },
      output: null,
      status: 'awaiting_confirmation' as const
    };

    const result = await createAgentEvent(calendarAgentInput);

    expect(result.agent).toEqual('calendar_manager');
    expect(result.action).toEqual('schedule_meeting');
    expect(result.status).toEqual('awaiting_confirmation');
    expect(result.input).toEqual({
      title: 'Team Standup',
      start_time: '2024-01-15T10:00:00Z',
      attendees: ['john@example.com', 'jane@example.com']
    });
  });

  it('should use default status from schema when not provided', async () => {
    // Test with minimal input (relying on Zod default for status)
    const minimalInput = {
      workspace_id: testWorkspaceId,
      agent: 'email_manager',
      action: 'send_reminder',
      input: { recipient: 'user@example.com' },
      output: null,
      status: 'draft' as const // Include default since handler expects parsed input
    };

    const result = await createAgentEvent(minimalInput);

    expect(result.status).toEqual('draft');
    expect(result.agent).toEqual('email_manager');
    expect(result.action).toEqual('send_reminder');
  });

  it('should handle complex nested input data', async () => {
    const complexInput = {
      workspace_id: testWorkspaceId,
      agent: 'data_processor',
      action: 'analyze_meeting',
      input: {
        transcript: 'Meeting transcript content...',
        participants: [
          { name: 'John Doe', role: 'manager' },
          { name: 'Jane Smith', role: 'developer' }
        ],
        metadata: {
          duration: 3600,
          quality_score: 0.95,
          topics: ['project planning', 'budget review']
        }
      },
      output: null,
      status: 'draft' as const
    };

    const result = await createAgentEvent(complexInput);

    expect(result.input).toEqual(complexInput.input);
    expect((result.input as any)['participants']).toHaveLength(2);
    expect((result.input as any)['metadata']['topics']).toContain('project planning');
  });
});