import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { resetDB, createDB } from '../helpers';
import { db } from '../db';
import { usersTable, workspacesTable, agentEventsTable } from '../db/schema';
import { type AgentProposalInput } from '../schema';
import { proposeAgentAction } from '../handlers/propose_agent_action';
import { eq } from 'drizzle-orm';

describe('proposeAgentAction', () => {
  let testUserId: number;
  let testWorkspaceId: number;

  beforeEach(async () => {
    await createDB();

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
    testUserId = userResult[0].id;

    // Create test workspace
    const workspaceResult = await db.insert(workspacesTable)
      .values({
        owner_id: testUserId,
        name: 'Test Workspace',
        settings: {}
      })
      .returning()
      .execute();
    testWorkspaceId = workspaceResult[0].id;
  });

  afterEach(resetDB);

  describe('basic functionality', () => {
    it('should create draft agent event and return proposal', async () => {
      const testInput: AgentProposalInput = {
        workspace_id: testWorkspaceId,
        agent: 'task_manager',
        action: 'create_task',
        input: {
          title: 'Review quarterly reports',
          priority: 'high',
          due_at: new Date('2024-12-31')
        },
        rationale: 'User mentioned needing to review quarterly reports during the meeting'
      };

      const result = await proposeAgentAction(testInput);

      // Verify return structure
      expect(result.event_id).toBeTypeOf('number');
      expect(result.event_id).toBeGreaterThan(0);
      expect(result.rationale).toBe(testInput.rationale);
      expect(result.preview).toBeDefined();
      expect(result.preview['action_type']).toBe('create_task');
    });

    it('should save draft agent event to database', async () => {
      const testInput: AgentProposalInput = {
        workspace_id: testWorkspaceId,
        agent: 'meeting_scheduler',
        action: 'schedule_meeting',
        input: {
          title: 'Project sync',
          attendees: ['alice@example.com', 'bob@example.com']
        },
        rationale: 'Team needs to sync on project status'
      };

      const result = await proposeAgentAction(testInput);

      // Query database to verify event was created
      const events = await db.select()
        .from(agentEventsTable)
        .where(eq(agentEventsTable.id, result.event_id))
        .execute();

      expect(events).toHaveLength(1);
      const event = events[0];
      expect(event.workspace_id).toBe(testWorkspaceId);
      expect(event.agent).toBe('meeting_scheduler');
      expect(event.action).toBe('schedule_meeting');
      expect(event.status).toBe('draft');
      expect(event.output).toBeNull();
      expect(event.input).toEqual(testInput.input);
      expect(event.created_at).toBeInstanceOf(Date);
    });
  });

  describe('action preview generation', () => {
    it('should generate preview for create_task action', async () => {
      const testInput: AgentProposalInput = {
        workspace_id: testWorkspaceId,
        agent: 'task_manager',
        action: 'create_task',
        input: {
          title: 'Update documentation',
          priority: 'med',
          due_at: new Date('2024-12-15')
        },
        rationale: 'Documentation is outdated'
      };

      const result = await proposeAgentAction(testInput);

      expect(result.preview['action_type']).toBe('create_task');
      expect(result.preview['estimated_impact']).toBe('low');
      expect(result.preview['requires_external_access']).toBe(false);
      expect(result.preview['task_title']).toBe('Update documentation');
      expect(result.preview['task_priority']).toBe('med');
      expect(result.preview['due_date']).toEqual(testInput.input['due_at']);
      expect(result.preview['timestamp']).toBeDefined();
    });

    it('should generate preview for email/meeting actions', async () => {
      const testInput: AgentProposalInput = {
        workspace_id: testWorkspaceId,
        agent: 'email_assistant',
        action: 'send_email',
        input: {
          recipients: ['team@example.com'],
          subject: 'Weekly status update',
          body: 'Here is the weekly update...'
        },
        rationale: 'Need to send weekly update to team'
      };

      const result = await proposeAgentAction(testInput);

      expect(result.preview['action_type']).toBe('send_email');
      expect(result.preview['estimated_impact']).toBe('medium');
      expect(result.preview['requires_external_access']).toBe(true);
      expect(result.preview['recipients']).toEqual(['team@example.com']);
      expect(result.preview['subject']).toBe('Weekly status update');
    });

    it('should generate preview for update_task action', async () => {
      const testInput: AgentProposalInput = {
        workspace_id: testWorkspaceId,
        agent: 'task_manager',
        action: 'update_task',
        input: {
          id: 123,
          status: 'done',
          priority: 'high'
        },
        rationale: 'Task has been completed'
      };

      const result = await proposeAgentAction(testInput);

      expect(result.preview['action_type']).toBe('update_task');
      expect(result.preview['estimated_impact']).toBe('low');
      expect(result.preview['requires_external_access']).toBe(false);
      expect(result.preview['task_id']).toBe(123);
      expect(result.preview['changes']).toEqual(['status', 'priority']);
    });

    it('should generate default preview for unknown actions', async () => {
      const testInput: AgentProposalInput = {
        workspace_id: testWorkspaceId,
        agent: 'custom_agent',
        action: 'unknown_action',
        input: {
          param1: 'value1',
          param2: 'value2'
        },
        rationale: 'Custom action needed'
      };

      const result = await proposeAgentAction(testInput);

      expect(result.preview['action_type']).toBe('unknown_action');
      expect(result.preview['estimated_impact']).toBe('unknown');
      expect(result.preview['requires_external_access']).toBe(true);
      expect(result.preview['input_keys']).toEqual(['param1', 'param2']);
    });

    it('should handle missing optional fields in task creation', async () => {
      const testInput: AgentProposalInput = {
        workspace_id: testWorkspaceId,
        agent: 'task_manager',
        action: 'create_task',
        input: {}, // Empty input
        rationale: 'Minimal task creation'
      };

      const result = await proposeAgentAction(testInput);

      expect(result.preview['task_title']).toBe('Untitled Task');
      expect(result.preview['task_priority']).toBe('med');
      expect(result.preview['due_date']).toBeNull();
    });
  });

  describe('error handling', () => {
    it('should throw error for non-existent workspace', async () => {
      const testInput: AgentProposalInput = {
        workspace_id: 99999, // Non-existent workspace
        agent: 'task_manager',
        action: 'create_task',
        input: { title: 'Test task' },
        rationale: 'Test rationale'
      };

      await expect(proposeAgentAction(testInput)).rejects.toThrow(/workspace.*not found/i);
    });
  });

  describe('complex scenarios', () => {
    it('should handle calendar event creation with multiple attendees', async () => {
      const testInput: AgentProposalInput = {
        workspace_id: testWorkspaceId,
        agent: 'calendar_assistant',
        action: 'create_calendar_event',
        input: {
          title: 'Team standup',
          attendees: ['alice@example.com', 'bob@example.com', 'charlie@example.com'],
          start_time: new Date('2024-12-01T09:00:00Z'),
          end_time: new Date('2024-12-01T09:30:00Z')
        },
        rationale: 'Regular team standup meeting needed'
      };

      const result = await proposeAgentAction(testInput);

      expect(result.preview['action_type']).toBe('create_calendar_event');
      expect(result.preview['estimated_impact']).toBe('medium');
      expect(result.preview['requires_external_access']).toBe(true);
      expect(result.preview['recipients']).toHaveLength(3);
      expect(result.preview['subject']).toBe('Team standup');

      // Verify database record
      const events = await db.select()
        .from(agentEventsTable)
        .where(eq(agentEventsTable.id, result.event_id))
        .execute();

      // Compare input, accounting for Date serialization in JSON
      const storedInput = events[0].input as Record<string, any>;
      expect(storedInput['title']).toBe(testInput.input['title']);
      expect(storedInput['attendees']).toEqual(testInput.input['attendees']);
      // Dates get serialized to strings in JSON
      expect(storedInput['start_time']).toBe(testInput.input['start_time'].toISOString());
      expect(storedInput['end_time']).toBe(testInput.input['end_time'].toISOString());
    });

    it('should handle note creation action', async () => {
      const testInput: AgentProposalInput = {
        workspace_id: testWorkspaceId,
        agent: 'note_taker',
        action: 'create_note',
        input: {
          title: 'Meeting notes - Sprint planning',
          content_md: '# Sprint Planning\n\n- Discussed upcoming features\n- Assigned tasks to team members',
          source: 'meeting'
        },
        rationale: 'Automatically captured meeting notes'
      };

      const result = await proposeAgentAction(testInput);

      expect(result.preview['action_type']).toBe('create_note');
      expect(result.preview['estimated_impact']).toBe('low');
      expect(result.preview['requires_external_access']).toBe(false);
      expect(result.preview['note_title']).toBe('Meeting notes - Sprint planning');
      expect(result.preview['content_length']).toBe(testInput.input['content_md'].length);
    });
  });
});