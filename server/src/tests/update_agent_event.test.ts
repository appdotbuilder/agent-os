import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { resetDB, createDB } from '../helpers';
import { db } from '../db';
import { usersTable, workspacesTable, agentEventsTable } from '../db/schema';
import { type UpdateAgentEventInput } from '../schema';
import { updateAgentEvent } from '../handlers/update_agent_event';
import { eq } from 'drizzle-orm';

describe('updateAgentEvent', () => {
  beforeEach(createDB);
  afterEach(resetDB);

  let testUserId: number;
  let testWorkspaceId: number;
  let testAgentEventId: number;

  beforeEach(async () => {
    // Create test user directly
    const users = await db.insert(usersTable)
      .values({
        email: 'test@example.com',
        display_name: 'Test User',
        timezone: 'UTC',
        llm_provider: 'openai',
        llm_model: 'gpt-4o-mini'
      })
      .returning()
      .execute();
    testUserId = users[0].id;

    // Create test workspace directly
    const workspaces = await db.insert(workspacesTable)
      .values({
        owner_id: testUserId,
        name: 'Test Workspace',
        settings: { theme: 'dark' }
      })
      .returning()
      .execute();
    testWorkspaceId = workspaces[0].id;

    // Create test agent event directly
    const agentEvents = await db.insert(agentEventsTable)
      .values({
        workspace_id: testWorkspaceId,
        agent: 'task_manager',
        action: 'create_task',
        input: { title: 'Test Task', priority: 'high' },
        output: null,
        status: 'draft'
      })
      .returning()
      .execute();
    testAgentEventId = agentEvents[0].id;
  });

  it('should update agent event output only', async () => {
    const updateInput: UpdateAgentEventInput = {
      id: testAgentEventId,
      output: { task_id: 123, success: true }
    };

    const result = await updateAgentEvent(updateInput);

    // Verify updated fields
    expect(result.id).toEqual(testAgentEventId);
    expect(result.output).toEqual({ task_id: 123, success: true });
    expect(result.status).toEqual('draft'); // Should remain unchanged
    expect(result.agent).toEqual('task_manager'); // Should remain unchanged
    expect(result.action).toEqual('create_task'); // Should remain unchanged
    expect(result.workspace_id).toEqual(testWorkspaceId); // Should remain unchanged
  });

  it('should update agent event status only', async () => {
    const updateInput: UpdateAgentEventInput = {
      id: testAgentEventId,
      status: 'executed'
    };

    const result = await updateAgentEvent(updateInput);

    // Verify updated fields
    expect(result.id).toEqual(testAgentEventId);
    expect(result.status).toEqual('executed');
    expect(result.output).toBeNull(); // Should remain unchanged
    expect(result.agent).toEqual('task_manager'); // Should remain unchanged
    expect(result.action).toEqual('create_task'); // Should remain unchanged
    expect(result.workspace_id).toEqual(testWorkspaceId); // Should remain unchanged
  });

  it('should update both output and status', async () => {
    const updateInput: UpdateAgentEventInput = {
      id: testAgentEventId,
      output: { result: 'completed', timestamp: '2023-12-01T00:00:00Z' },
      status: 'executed'
    };

    const result = await updateAgentEvent(updateInput);

    // Verify both updated fields
    expect(result.id).toEqual(testAgentEventId);
    expect(result.output).toEqual({ result: 'completed', timestamp: '2023-12-01T00:00:00Z' });
    expect(result.status).toEqual('executed');
    expect(result.agent).toEqual('task_manager'); // Should remain unchanged
    expect(result.action).toEqual('create_task'); // Should remain unchanged
    expect(result.workspace_id).toEqual(testWorkspaceId); // Should remain unchanged
  });

  it('should save updates to database', async () => {
    const updateInput: UpdateAgentEventInput = {
      id: testAgentEventId,
      output: { final_result: 'success' },
      status: 'executed'
    };

    await updateAgentEvent(updateInput);

    // Verify in database
    const agentEvents = await db.select()
      .from(agentEventsTable)
      .where(eq(agentEventsTable.id, testAgentEventId))
      .execute();

    expect(agentEvents).toHaveLength(1);
    expect(agentEvents[0].output).toEqual({ final_result: 'success' });
    expect(agentEvents[0].status).toEqual('executed');
    expect(agentEvents[0].agent).toEqual('task_manager');
    expect(agentEvents[0].action).toEqual('create_task');
  });

  it('should handle null output correctly', async () => {
    // First set some initial output
    await db.update(agentEventsTable)
      .set({ output: { initial: 'data' } })
      .where(eq(agentEventsTable.id, testAgentEventId))
      .execute();

    // Update output to null
    const updateInput: UpdateAgentEventInput = {
      id: testAgentEventId,
      output: null
    };

    const result = await updateAgentEvent(updateInput);

    // Verify null output
    expect(result.output).toBeNull();
    expect(result.status).toEqual('draft'); // Should remain unchanged
  });

  it('should throw error for non-existent agent event', async () => {
    const updateInput: UpdateAgentEventInput = {
      id: 999999, // Non-existent ID
      status: 'executed'
    };

    expect(updateAgentEvent(updateInput)).rejects.toThrow(/Agent event with id 999999 not found/i);
  });

  it('should handle all valid status enum values', async () => {
    const statusValues = ['draft', 'awaiting_confirmation', 'executed', 'error'] as const;

    for (const status of statusValues) {
      const updateInput: UpdateAgentEventInput = {
        id: testAgentEventId,
        status: status
      };

      const result = await updateAgentEvent(updateInput);
      expect(result.status).toEqual(status);
    }
  });

  it('should handle complex JSON output structures', async () => {
    // Complex JSON output
    const complexOutput = {
      tasks: [
        { id: 1, title: 'Task 1', completed: true },
        { id: 2, title: 'Task 2', completed: false }
      ],
      metadata: {
        processed_at: '2023-12-01T12:00:00Z',
        version: '1.0',
        nested: {
          deep: {
            value: 'test'
          }
        }
      },
      summary: 'Successfully processed 2 tasks'
    };

    const updateInput: UpdateAgentEventInput = {
      id: testAgentEventId,
      output: complexOutput
    };

    const result = await updateAgentEvent(updateInput);

    // Verify complex structure is preserved
    expect(result.output).toEqual(complexOutput);
    expect((result.output as any)?.['tasks']).toHaveLength(2);
    expect((result.output as any)?.['metadata']?.['nested']?.['deep']?.['value']).toEqual('test');
  });
});