import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { resetDB, createDB } from '../helpers';
import { db } from '../db';
import { usersTable, workspacesTable, agentEventsTable } from '../db/schema';
import { type GetAgentEventsInput } from '../schema';
import { getAgentEvents, getAgentEvent } from '../handlers/get_agent_events';

describe('getAgentEvents', () => {
  beforeEach(createDB);
  afterEach(resetDB);

  it('should return agent events for a workspace', async () => {
    // Create test user
    const [user] = await db.insert(usersTable)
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
    const [workspace] = await db.insert(workspacesTable)
      .values({
        owner_id: user.id,
        name: 'Test Workspace',
        settings: {}
      })
      .returning()
      .execute();

    // Create test agent events
    await db.insert(agentEventsTable)
      .values([
        {
          workspace_id: workspace.id,
          agent: 'task_agent',
          action: 'create_task',
          input: { title: 'Test Task 1' },
          output: { task_id: 1 },
          status: 'executed'
        },
        {
          workspace_id: workspace.id,
          agent: 'calendar_agent',
          action: 'create_event',
          input: { title: 'Meeting' },
          output: null,
          status: 'draft'
        }
      ])
      .execute();

    const input: GetAgentEventsInput = {
      workspace_id: workspace.id
    };

    const results = await getAgentEvents(input);

    expect(results).toHaveLength(2);
    expect(results[0].workspace_id).toEqual(workspace.id);
    expect(results[0].agent).toBeDefined();
    expect(results[0].action).toBeDefined();
    expect(results[0].input).toEqual(expect.any(Object));
    expect(results[0].status).toBeDefined();
    expect(results[0].created_at).toBeInstanceOf(Date);
    expect(results[0].id).toBeDefined();
  });

  it('should filter by status when provided', async () => {
    // Create test user and workspace
    const [user] = await db.insert(usersTable)
      .values({
        email: 'test@example.com',
        display_name: 'Test User',
        timezone: 'UTC',
        llm_provider: 'openai',
        llm_model: 'gpt-4o-mini'
      })
      .returning()
      .execute();

    const [workspace] = await db.insert(workspacesTable)
      .values({
        owner_id: user.id,
        name: 'Test Workspace',
        settings: {}
      })
      .returning()
      .execute();

    // Create agent events with different statuses
    await db.insert(agentEventsTable)
      .values([
        {
          workspace_id: workspace.id,
          agent: 'task_agent',
          action: 'create_task',
          input: { title: 'Draft Task' },
          output: null,
          status: 'draft'
        },
        {
          workspace_id: workspace.id,
          agent: 'task_agent',
          action: 'create_task',
          input: { title: 'Executed Task' },
          output: { task_id: 1 },
          status: 'executed'
        }
      ])
      .execute();

    const input: GetAgentEventsInput = {
      workspace_id: workspace.id,
      status: 'draft'
    };

    const results = await getAgentEvents(input);

    expect(results).toHaveLength(1);
    expect(results[0].status).toEqual('draft');
    expect(results[0].input).toEqual({ title: 'Draft Task' });
  });

  it('should apply pagination when limit and offset are provided', async () => {
    // Create test user and workspace
    const [user] = await db.insert(usersTable)
      .values({
        email: 'test@example.com',
        display_name: 'Test User',
        timezone: 'UTC',
        llm_provider: 'openai',
        llm_model: 'gpt-4o-mini'
      })
      .returning()
      .execute();

    const [workspace] = await db.insert(workspacesTable)
      .values({
        owner_id: user.id,
        name: 'Test Workspace',
        settings: {}
      })
      .returning()
      .execute();

    // Create multiple agent events
    await db.insert(agentEventsTable)
      .values([
        {
          workspace_id: workspace.id,
          agent: 'agent_1',
          action: 'action_1',
          input: { data: '1' },
          output: null,
          status: 'draft'
        },
        {
          workspace_id: workspace.id,
          agent: 'agent_2',
          action: 'action_2',
          input: { data: '2' },
          output: null,
          status: 'draft'
        },
        {
          workspace_id: workspace.id,
          agent: 'agent_3',
          action: 'action_3',
          input: { data: '3' },
          output: null,
          status: 'draft'
        }
      ])
      .execute();

    const input: GetAgentEventsInput = {
      workspace_id: workspace.id,
      limit: 2,
      offset: 1
    };

    const results = await getAgentEvents(input);

    expect(results).toHaveLength(2);
    // Results should be ordered by created_at desc, so after offset 1, we get the second and third newest
  });

  it('should return empty array for non-existent workspace', async () => {
    const input: GetAgentEventsInput = {
      workspace_id: 999999 // Non-existent workspace
    };

    const results = await getAgentEvents(input);

    expect(results).toHaveLength(0);
  });

  it('should order results by created_at descending', async () => {
    // Create test user and workspace
    const [user] = await db.insert(usersTable)
      .values({
        email: 'test@example.com',
        display_name: 'Test User',
        timezone: 'UTC',
        llm_provider: 'openai',
        llm_model: 'gpt-4o-mini'
      })
      .returning()
      .execute();

    const [workspace] = await db.insert(workspacesTable)
      .values({
        owner_id: user.id,
        name: 'Test Workspace',
        settings: {}
      })
      .returning()
      .execute();

    // Create agent events with slight delays to ensure different timestamps
    const [event1] = await db.insert(agentEventsTable)
      .values({
        workspace_id: workspace.id,
        agent: 'first_agent',
        action: 'first_action',
        input: { order: 1 },
        output: null,
        status: 'draft'
      })
      .returning()
      .execute();

    // Small delay to ensure different timestamps
    await new Promise(resolve => setTimeout(resolve, 10));

    const [event2] = await db.insert(agentEventsTable)
      .values({
        workspace_id: workspace.id,
        agent: 'second_agent',
        action: 'second_action',
        input: { order: 2 },
        output: null,
        status: 'draft'
      })
      .returning()
      .execute();

    const input: GetAgentEventsInput = {
      workspace_id: workspace.id
    };

    const results = await getAgentEvents(input);

    expect(results).toHaveLength(2);
    // Most recent event should come first (descending order)
    expect(results[0].created_at.getTime()).toBeGreaterThanOrEqual(results[1].created_at.getTime());
    expect(results[0].agent).toEqual('second_agent'); // More recent event
    expect(results[1].agent).toEqual('first_agent'); // Older event
  });
});

describe('getAgentEvent', () => {
  beforeEach(createDB);
  afterEach(resetDB);

  it('should return agent event by id', async () => {
    // Create test user and workspace
    const [user] = await db.insert(usersTable)
      .values({
        email: 'test@example.com',
        display_name: 'Test User',
        timezone: 'UTC',
        llm_provider: 'openai',
        llm_model: 'gpt-4o-mini'
      })
      .returning()
      .execute();

    const [workspace] = await db.insert(workspacesTable)
      .values({
        owner_id: user.id,
        name: 'Test Workspace',
        settings: {}
      })
      .returning()
      .execute();

    // Create test agent event
    const [agentEvent] = await db.insert(agentEventsTable)
      .values({
        workspace_id: workspace.id,
        agent: 'test_agent',
        action: 'test_action',
        input: { test: 'data' },
        output: { result: 'success' },
        status: 'executed'
      })
      .returning()
      .execute();

    const result = await getAgentEvent(agentEvent.id);

    expect(result).not.toBeNull();
    expect(result!.id).toEqual(agentEvent.id);
    expect(result!.workspace_id).toEqual(workspace.id);
    expect(result!.agent).toEqual('test_agent');
    expect(result!.action).toEqual('test_action');
    expect(result!.input).toEqual({ test: 'data' });
    expect(result!.output).toEqual({ result: 'success' });
    expect(result!.status).toEqual('executed');
    expect(result!.created_at).toBeInstanceOf(Date);
  });

  it('should return null for non-existent agent event', async () => {
    const result = await getAgentEvent(999999);

    expect(result).toBeNull();
  });

  it('should handle agent event with null output', async () => {
    // Create test user and workspace
    const [user] = await db.insert(usersTable)
      .values({
        email: 'test@example.com',
        display_name: 'Test User',
        timezone: 'UTC',
        llm_provider: 'openai',
        llm_model: 'gpt-4o-mini'
      })
      .returning()
      .execute();

    const [workspace] = await db.insert(workspacesTable)
      .values({
        owner_id: user.id,
        name: 'Test Workspace',
        settings: {}
      })
      .returning()
      .execute();

    // Create agent event with null output
    const [agentEvent] = await db.insert(agentEventsTable)
      .values({
        workspace_id: workspace.id,
        agent: 'draft_agent',
        action: 'pending_action',
        input: { pending: true },
        output: null,
        status: 'draft'
      })
      .returning()
      .execute();

    const result = await getAgentEvent(agentEvent.id);

    expect(result).not.toBeNull();
    expect(result!.output).toBeNull();
    expect(result!.status).toEqual('draft');
    expect(result!.input).toEqual({ pending: true });
  });
});