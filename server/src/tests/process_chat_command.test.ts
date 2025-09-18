import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { resetDB, createDB } from '../helpers';
import { db } from '../db';
import { usersTable, workspacesTable, agentEventsTable } from '../db/schema';
import { processChatCommand, type ChatCommandInput } from '../handlers/process_chat_command';
import { eq } from 'drizzle-orm';

describe('processChatCommand', () => {
    beforeEach(createDB);
    afterEach(resetDB);

    let testUser: any;
    let testWorkspace: any;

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
    });

    describe('task command', () => {
        it('should create draft agent event for task creation', async () => {
            const input: ChatCommandInput = {
                workspace_id: testWorkspace.id,
                user_id: testUser.id,
                command: 'task',
                args: 'Complete project documentation'
            };

            const result = await processChatCommand(input);

            expect(result.response).toContain('Task creation initiated');
            expect(result.response).toContain('Complete project documentation');
            expect(result.actions_triggered).toEqual(['create_task']);
            expect(result.needs_confirmation).toBe(true);
            expect(result.draft_event_ids).toHaveLength(1);

            // Verify agent event was created in database
            const events = await db.select()
                .from(agentEventsTable)
                .where(eq(agentEventsTable.id, result.draft_event_ids![0]))
                .execute();

            expect(events).toHaveLength(1);
            expect(events[0].agent).toBe('TaskAgent');
            expect(events[0].action).toBe('create_task');
            expect(events[0].status).toBe('draft');
            expect((events[0].input as any).title).toBe('Complete project documentation');
            expect((events[0].input as any).created_by).toBe(testUser.id);
        });

        it('should handle case insensitive task command', async () => {
            const input: ChatCommandInput = {
                workspace_id: testWorkspace.id,
                user_id: testUser.id,
                command: 'TASK',
                args: 'Review code changes'
            };

            const result = await processChatCommand(input);

            expect(result.actions_triggered).toEqual(['create_task']);
            expect(result.needs_confirmation).toBe(true);
        });
    });

    describe('schedule command', () => {
        it('should create draft agent event for calendar scheduling', async () => {
            const input: ChatCommandInput = {
                workspace_id: testWorkspace.id,
                user_id: testUser.id,
                command: 'schedule',
                args: 'Team meeting tomorrow at 2pm'
            };

            const result = await processChatCommand(input);

            expect(result.response).toContain('Event scheduling initiated');
            expect(result.response).toContain('Team meeting tomorrow at 2pm');
            expect(result.actions_triggered).toEqual(['create_calendar_event']);
            expect(result.needs_confirmation).toBe(true);
            expect(result.draft_event_ids).toHaveLength(1);

            // Verify agent event was created
            const events = await db.select()
                .from(agentEventsTable)
                .where(eq(agentEventsTable.id, result.draft_event_ids![0]))
                .execute();

            expect(events[0].agent).toBe('SchedulerAgent');
            expect(events[0].action).toBe('create_calendar_event');
            expect(events[0].status).toBe('draft');
            expect((events[0].input as any).event_details).toBe('Team meeting tomorrow at 2pm');
        });
    });

    describe('note command', () => {
        it('should create executed agent event for note creation', async () => {
            const input: ChatCommandInput = {
                workspace_id: testWorkspace.id,
                user_id: testUser.id,
                command: 'note',
                args: 'Important insights from client meeting'
            };

            const result = await processChatCommand(input);

            expect(result.response).toContain('Note created successfully');
            expect(result.response).toContain('Important insights from client meeting');
            expect(result.actions_triggered).toEqual(['create_note']);
            expect(result.needs_confirmation).toBe(false);
            expect(result.draft_event_ids).toBeUndefined();

            // Verify agent event was created with executed status
            const events = await db.select()
                .from(agentEventsTable)
                .where(eq(agentEventsTable.workspace_id, testWorkspace.id))
                .execute();

            expect(events).toHaveLength(1);
            expect(events[0].agent).toBe('NoteTakingAgent');
            expect(events[0].action).toBe('create_note');
            expect(events[0].status).toBe('executed');
            expect((events[0].input as any).content).toBe('Important insights from client meeting');
            expect((events[0].output as any).processing_status).toBe('completed');
        });

        it('should truncate long note content in response', async () => {
            const longContent = 'A'.repeat(150);
            const input: ChatCommandInput = {
                workspace_id: testWorkspace.id,
                user_id: testUser.id,
                command: 'note',
                args: longContent
            };

            const result = await processChatCommand(input);

            expect(result.response).toContain('...');
            expect(result.response.length).toBeLessThan(longContent.length + 50);
        });
    });

    describe('summarise command', () => {
        it('should create executed agent event for summarization', async () => {
            const input: ChatCommandInput = {
                workspace_id: testWorkspace.id,
                user_id: testUser.id,
                command: 'summarise',
                args: 'recent meetings'
            };

            const result = await processChatCommand(input);

            expect(result.response).toContain('Summary generated successfully');
            expect(result.actions_triggered).toEqual(['generate_summary']);
            expect(result.needs_confirmation).toBe(false);

            // Verify agent event
            const events = await db.select()
                .from(agentEventsTable)
                .where(eq(agentEventsTable.workspace_id, testWorkspace.id))
                .execute();

            expect(events[0].agent).toBe('NoteTakingAgent');
            expect(events[0].action).toBe('generate_summary');
            expect(events[0].status).toBe('executed');
            expect((events[0].input as any).request).toBe('recent meetings');
        });

        it('should handle summarize spelling variant', async () => {
            const input: ChatCommandInput = {
                workspace_id: testWorkspace.id,
                user_id: testUser.id,
                command: 'summarize',
                args: 'project status'
            };

            const result = await processChatCommand(input);

            expect(result.actions_triggered).toEqual(['generate_summary']);
        });

        it('should handle empty args for summarise', async () => {
            const input: ChatCommandInput = {
                workspace_id: testWorkspace.id,
                user_id: testUser.id,
                command: 'summarise',
                args: ''
            };

            const result = await processChatCommand(input);

            expect(result.actions_triggered).toEqual(['generate_summary']);
            
            const events = await db.select()
                .from(agentEventsTable)
                .where(eq(agentEventsTable.workspace_id, testWorkspace.id))
                .execute();

            expect((events[0].input as any).request).toBe('Summarize recent content');
        });
    });

    describe('remind command', () => {
        it('should create draft agent event for reminder creation', async () => {
            const input: ChatCommandInput = {
                workspace_id: testWorkspace.id,
                user_id: testUser.id,
                command: 'remind',
                args: 'Follow up with client in 3 days'
            };

            const result = await processChatCommand(input);

            expect(result.response).toContain('Reminder setup initiated');
            expect(result.response).toContain('Follow up with client in 3 days');
            expect(result.actions_triggered).toEqual(['create_reminder']);
            expect(result.needs_confirmation).toBe(true);
            expect(result.draft_event_ids).toHaveLength(1);

            // Verify agent event
            const events = await db.select()
                .from(agentEventsTable)
                .where(eq(agentEventsTable.id, result.draft_event_ids![0]))
                .execute();

            expect(events[0].agent).toBe('ReminderAgent');
            expect(events[0].action).toBe('create_reminder');
            expect(events[0].status).toBe('draft');
        });
    });

    describe('unknown command', () => {
        it('should route unknown commands to knowledge search', async () => {
            const input: ChatCommandInput = {
                workspace_id: testWorkspace.id,
                user_id: testUser.id,
                command: 'search',
                args: 'client contact information'
            };

            const result = await processChatCommand(input);

            expect(result.response).toContain('Processing query');
            expect(result.response).toContain('search client contact information');
            expect(result.actions_triggered).toEqual(['search_knowledge']);
            expect(result.needs_confirmation).toBe(false);

            // Verify agent event
            const events = await db.select()
                .from(agentEventsTable)
                .where(eq(agentEventsTable.workspace_id, testWorkspace.id))
                .execute();

            expect(events[0].agent).toBe('KnowledgeAgent');
            expect(events[0].action).toBe('search_knowledge');
            expect(events[0].status).toBe('executed');
            expect((events[0].input as any).query).toBe('search client contact information');
        });
    });

    describe('context handling', () => {
        it('should include context in agent event input', async () => {
            const input: ChatCommandInput = {
                workspace_id: testWorkspace.id,
                user_id: testUser.id,
                command: 'task',
                args: 'Review proposal',
                context: { priority: 'high', due_date: '2024-01-15' }
            };

            const result = await processChatCommand(input);

            const events = await db.select()
                .from(agentEventsTable)
                .where(eq(agentEventsTable.id, result.draft_event_ids![0]))
                .execute();

            expect((events[0].input as any).context).toEqual({ priority: 'high', due_date: '2024-01-15' });
        });

        it('should handle missing context gracefully', async () => {
            const input: ChatCommandInput = {
                workspace_id: testWorkspace.id,
                user_id: testUser.id,
                command: 'note',
                args: 'Simple note'
            };

            const result = await processChatCommand(input);

            const events = await db.select()
                .from(agentEventsTable)
                .where(eq(agentEventsTable.workspace_id, testWorkspace.id))
                .execute();

            expect((events[0].input as any).context).toEqual({});
        });
    });

    describe('validation', () => {
        it('should throw error for invalid workspace_id', async () => {
            const input: ChatCommandInput = {
                workspace_id: 99999,
                user_id: testUser.id,
                command: 'task',
                args: 'Test task'
            };

            await expect(processChatCommand(input)).rejects.toThrow(/Workspace with id 99999 not found/);
        });

        it('should throw error for invalid user_id', async () => {
            const input: ChatCommandInput = {
                workspace_id: testWorkspace.id,
                user_id: 99999,
                command: 'task',
                args: 'Test task'
            };

            await expect(processChatCommand(input)).rejects.toThrow(/User with id 99999 not found/);
        });
    });

    describe('agent event timestamps', () => {
        it('should set created_at timestamp on agent events', async () => {
            const input: ChatCommandInput = {
                workspace_id: testWorkspace.id,
                user_id: testUser.id,
                command: 'note',
                args: 'Timestamped note'
            };

            const beforeTime = new Date();
            await processChatCommand(input);
            const afterTime = new Date();

            const events = await db.select()
                .from(agentEventsTable)
                .where(eq(agentEventsTable.workspace_id, testWorkspace.id))
                .execute();

            expect(events[0].created_at).toBeInstanceOf(Date);
            expect(events[0].created_at >= beforeTime).toBe(true);
            expect(events[0].created_at <= afterTime).toBe(true);
        });
    });
});