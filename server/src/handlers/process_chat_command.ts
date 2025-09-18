import { db } from '../db';
import { agentEventsTable, workspacesTable, usersTable } from '../db/schema';
import { eq } from 'drizzle-orm';

export interface ChatCommandInput {
    workspace_id: number;
    user_id: number;
    command: string;
    args: string;
    context?: any;
}

export interface ChatCommandOutput {
    response: string;
    actions_triggered: string[];
    needs_confirmation: boolean;
    draft_event_ids?: number[];
}

export async function processChatCommand(input: ChatCommandInput): Promise<ChatCommandOutput> {
    const { workspace_id, user_id, command, args, context } = input;
    
    // Validate workspace exists
    const workspace = await db.select()
        .from(workspacesTable)
        .where(eq(workspacesTable.id, workspace_id))
        .limit(1)
        .execute();
    
    if (workspace.length === 0) {
        throw new Error(`Workspace with id ${workspace_id} not found`);
    }
    
    // Validate user exists
    const user = await db.select()
        .from(usersTable)
        .where(eq(usersTable.id, user_id))
        .limit(1)
        .execute();
    
    if (user.length === 0) {
        throw new Error(`User with id ${user_id} not found`);
    }
    
    switch (command.toLowerCase()) {
        case 'task': {
            // Create draft agent event for task creation
            const result = await db.insert(agentEventsTable)
                .values({
                    workspace_id,
                    agent: 'TaskAgent',
                    action: 'create_task',
                    input: { 
                        title: args,
                        created_by: user_id,
                        context: context || {}
                    },
                    status: 'draft'
                })
                .returning()
                .execute();
            
            return {
                response: `Task creation initiated: "${args}". Please review and confirm the proposed task.`,
                actions_triggered: ['create_task'],
                needs_confirmation: true,
                draft_event_ids: [result[0].id]
            };
        }
        
        case 'schedule': {
            // Create draft agent event for calendar scheduling
            const result = await db.insert(agentEventsTable)
                .values({
                    workspace_id,
                    agent: 'SchedulerAgent',
                    action: 'create_calendar_event',
                    input: { 
                        event_details: args,
                        requested_by: user_id,
                        context: context || {}
                    },
                    status: 'draft'
                })
                .returning()
                .execute();
            
            return {
                response: `Event scheduling initiated: "${args}". Please review and confirm the proposed calendar event.`,
                actions_triggered: ['create_calendar_event'],
                needs_confirmation: true,
                draft_event_ids: [result[0].id]
            };
        }
        
        case 'note': {
            // Create executed agent event for note creation (no confirmation needed)
            const result = await db.insert(agentEventsTable)
                .values({
                    workspace_id,
                    agent: 'NoteTakingAgent',
                    action: 'create_note',
                    input: { 
                        content: args,
                        created_by: user_id,
                        context: context || {}
                    },
                    output: {
                        note_title: args.split('\n')[0] || args.substring(0, 50),
                        processing_status: 'completed'
                    },
                    status: 'executed'
                })
                .returning()
                .execute();
            
            return {
                response: `Note created successfully: "${args.substring(0, 100)}${args.length > 100 ? '...' : ''}"`,
                actions_triggered: ['create_note'],
                needs_confirmation: false
            };
        }
        
        case 'summarise':
        case 'summarize': {
            // Create executed agent event for content summarization
            const result = await db.insert(agentEventsTable)
                .values({
                    workspace_id,
                    agent: 'NoteTakingAgent',
                    action: 'generate_summary',
                    input: { 
                        request: args || 'Summarize recent content',
                        requested_by: user_id,
                        context: context || {}
                    },
                    output: {
                        summary_type: args || 'general',
                        processing_status: 'completed'
                    },
                    status: 'executed'
                })
                .returning()
                .execute();
            
            return {
                response: 'Summary generated successfully. Processing recent workspace content and generating insights.',
                actions_triggered: ['generate_summary'],
                needs_confirmation: false
            };
        }
        
        case 'remind': {
            // Create draft agent event for reminder creation
            const result = await db.insert(agentEventsTable)
                .values({
                    workspace_id,
                    agent: 'ReminderAgent',
                    action: 'create_reminder',
                    input: { 
                        reminder_details: args,
                        created_by: user_id,
                        context: context || {}
                    },
                    status: 'draft'
                })
                .returning()
                .execute();
            
            return {
                response: `Reminder setup initiated: "${args}". Please review and confirm the proposed reminder.`,
                actions_triggered: ['create_reminder'],
                needs_confirmation: true,
                draft_event_ids: [result[0].id]
            };
        }
        
        default: {
            // Create executed agent event for knowledge queries
            const result = await db.insert(agentEventsTable)
                .values({
                    workspace_id,
                    agent: 'KnowledgeAgent',
                    action: 'search_knowledge',
                    input: { 
                        query: `${command} ${args}`,
                        requested_by: user_id,
                        context: context || {}
                    },
                    output: {
                        query_type: 'general_search',
                        processing_status: 'completed'
                    },
                    status: 'executed'
                })
                .returning()
                .execute();
            
            return {
                response: `Processing query: "${command} ${args}". Searching knowledge base and generating response.`,
                actions_triggered: ['search_knowledge'],
                needs_confirmation: false
            };
        }
    }
}