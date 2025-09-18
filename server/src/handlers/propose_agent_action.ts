import { db } from '../db';
import { agentEventsTable, workspacesTable } from '../db/schema';
import { type AgentProposalInput, type AgentProposalOutput } from '../schema';
import { eq } from 'drizzle-orm';

export const proposeAgentAction = async (input: AgentProposalInput): Promise<AgentProposalOutput> => {
  try {
    // Verify workspace exists
    const workspace = await db.select()
      .from(workspacesTable)
      .where(eq(workspacesTable.id, input.workspace_id))
      .execute();

    if (workspace.length === 0) {
      throw new Error(`Workspace with id ${input.workspace_id} not found`);
    }

    // Create draft agent event
    const result = await db.insert(agentEventsTable)
      .values({
        workspace_id: input.workspace_id,
        agent: input.agent,
        action: input.action,
        input: input.input,
        output: null, // Draft events have no output yet
        status: 'draft' // This will be 'awaiting_confirmation' after user sees it
      })
      .returning()
      .execute();

    const agentEvent = result[0];

    // Generate preview based on action type and input
    const preview = generateActionPreview(input.action, input.input);

    return {
      event_id: agentEvent.id,
      rationale: input.rationale,
      preview
    };
  } catch (error) {
    console.error('Agent proposal creation failed:', error);
    throw error;
  }
};

// Helper function to generate action previews
function generateActionPreview(action: string, actionInput: Record<string, any>): Record<string, any> {
  const basePreview = {
    action_type: action,
    timestamp: new Date().toISOString()
  };

  switch (action.toLowerCase()) {
    case 'create_task':
      return {
        ...basePreview,
        estimated_impact: 'low',
        requires_external_access: false,
        task_title: actionInput['title'] || 'Untitled Task',
        task_priority: actionInput['priority'] || 'med',
        due_date: actionInput['due_at'] || null
      };

    case 'send_email':
    case 'schedule_meeting':
    case 'create_calendar_event':
      return {
        ...basePreview,
        estimated_impact: 'medium',
        requires_external_access: true,
        recipients: actionInput['attendees'] || actionInput['recipients'] || [],
        subject: actionInput['title'] || actionInput['subject'] || 'No subject'
      };

    case 'update_task':
    case 'complete_task':
      return {
        ...basePreview,
        estimated_impact: 'low',
        requires_external_access: false,
        task_id: actionInput['id'] || actionInput['task_id'],
        changes: Object.keys(actionInput).filter(key => !['id', 'task_id'].includes(key))
      };

    case 'create_note':
      return {
        ...basePreview,
        estimated_impact: 'low',
        requires_external_access: false,
        note_title: actionInput['title'] || 'Untitled Note',
        content_length: (actionInput['content_md'] || '').length
      };

    default:
      return {
        ...basePreview,
        estimated_impact: 'unknown',
        requires_external_access: true,
        input_keys: Object.keys(actionInput)
      };
  }
}