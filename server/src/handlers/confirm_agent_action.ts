import { db } from '../db';
import { agentEventsTable, tasksTable, notesTable, remindersTable } from '../db/schema';
import { type ConfirmAgentEventInput } from '../schema';
import { eq, and } from 'drizzle-orm';

export async function confirmAgentAction(input: ConfirmAgentEventInput): Promise<{ success: boolean; message: string }> {
  try {
    // First, verify the agent event exists and is in awaiting_confirmation status
    const agentEvents = await db.select()
      .from(agentEventsTable)
      .where(
        and(
          eq(agentEventsTable.id, input.event_id),
          eq(agentEventsTable.status, 'awaiting_confirmation')
        )
      )
      .execute();

    if (agentEvents.length === 0) {
      return {
        success: false,
        message: 'Agent event not found or not in awaiting confirmation status'
      };
    }

    const agentEvent = agentEvents[0];

    if (input.approved) {
      // Execute the approved action based on agent type and action
      let executionResult: any = null;
      let executionError: string | null = null;

      try {
        executionResult = await executeAgentAction(agentEvent);
      } catch (error) {
        executionError = error instanceof Error ? error.message : 'Unknown execution error';
        console.error('Agent action execution failed:', error);
      }

      // Update the agent event with execution results
      await db.update(agentEventsTable)
        .set({
          status: executionError ? 'error' : 'executed',
          output: executionError ? { error: executionError } : executionResult
        })
        .where(eq(agentEventsTable.id, input.event_id))
        .execute();

      if (executionError) {
        return {
          success: false,
          message: `Agent action approved but execution failed: ${executionError}`
        };
      }

      return {
        success: true,
        message: 'Agent action approved and executed successfully'
      };
    } else {
      // Mark the event as cancelled (using error status for rejection)
      await db.update(agentEventsTable)
        .set({
          status: 'error',
          output: { error: 'Action rejected by user' }
        })
        .where(eq(agentEventsTable.id, input.event_id))
        .execute();

      return {
        success: true,
        message: 'Agent action rejected and cancelled'
      };
    }
  } catch (error) {
    console.error('Confirm agent action failed:', error);
    throw error;
  }
}

// Helper function to execute different types of agent actions
async function executeAgentAction(agentEvent: any): Promise<any> {
  const { agent, action, input: actionInput, workspace_id } = agentEvent;

  switch (agent) {
    case 'task_manager':
      return await executeTaskManagerAction(action, actionInput, workspace_id);
    
    case 'note_processor':
      return await executeNoteProcessorAction(action, actionInput, workspace_id);
    
    case 'reminder_agent':
      return await executeReminderAgentAction(action, actionInput);
    
    default:
      throw new Error(`Unknown agent type: ${agent}`);
  }
}

// Execute task manager actions
async function executeTaskManagerAction(action: string, actionInput: any, workspaceId: number): Promise<any> {
  switch (action) {
    case 'create_task':
      const taskResult = await db.insert(tasksTable)
        .values({
          workspace_id: workspaceId,
          title: actionInput.title,
          description: actionInput.description || null,
          status: actionInput.status || 'todo',
          priority: actionInput.priority || 'med',
          due_at: actionInput.due_at ? new Date(actionInput.due_at) : null,
          assignee_id: actionInput.assignee_id || null,
          linked_note_id: actionInput.linked_note_id || null
        })
        .returning()
        .execute();

      return { task_id: taskResult[0].id, created: true };

    case 'update_task':
      // First verify the task exists
      const existingTasks = await db.select()
        .from(tasksTable)
        .where(eq(tasksTable.id, actionInput.task_id))
        .execute();

      if (existingTasks.length === 0) {
        throw new Error(`Task with id ${actionInput.task_id} not found`);
      }

      const updateData: any = {};
      if (actionInput.title !== undefined) updateData.title = actionInput.title;
      if (actionInput.description !== undefined) updateData.description = actionInput.description;
      if (actionInput.status !== undefined) updateData.status = actionInput.status;
      if (actionInput.priority !== undefined) updateData.priority = actionInput.priority;
      if (actionInput.due_at !== undefined) updateData.due_at = actionInput.due_at ? new Date(actionInput.due_at) : null;
      if (actionInput.assignee_id !== undefined) updateData.assignee_id = actionInput.assignee_id;
      if (actionInput.linked_note_id !== undefined) updateData.linked_note_id = actionInput.linked_note_id;

      await db.update(tasksTable)
        .set(updateData)
        .where(eq(tasksTable.id, actionInput.task_id))
        .execute();

      return { task_id: actionInput.task_id, updated: true };

    default:
      throw new Error(`Unknown task manager action: ${action}`);
  }
}

// Execute note processor actions
async function executeNoteProcessorAction(action: string, actionInput: any, workspaceId: number): Promise<any> {
  switch (action) {
    case 'update_note':
      // First verify the note exists
      const existingNotes = await db.select()
        .from(notesTable)
        .where(eq(notesTable.id, actionInput.note_id))
        .execute();

      if (existingNotes.length === 0) {
        throw new Error(`Note with id ${actionInput.note_id} not found`);
      }

      const updateData: any = {};
      if (actionInput.title !== undefined) updateData.title = actionInput.title;
      if (actionInput.content_md !== undefined) updateData.content_md = actionInput.content_md;
      if (actionInput.summary_text !== undefined) updateData.summary_text = actionInput.summary_text;
      if (actionInput.entities !== undefined) updateData.entities = actionInput.entities;

      await db.update(notesTable)
        .set(updateData)
        .where(eq(notesTable.id, actionInput.note_id))
        .execute();

      return { note_id: actionInput.note_id, updated: true };

    default:
      throw new Error(`Unknown note processor action: ${action}`);
  }
}

// Execute reminder agent actions
async function executeReminderAgentAction(action: string, actionInput: any): Promise<any> {
  switch (action) {
    case 'create_reminder':
      // First verify the task exists
      const existingTasksForReminder = await db.select()
        .from(tasksTable)
        .where(eq(tasksTable.id, actionInput.task_id))
        .execute();

      if (existingTasksForReminder.length === 0) {
        throw new Error(`Task with id ${actionInput.task_id} not found`);
      }

      const reminderResult = await db.insert(remindersTable)
        .values({
          task_id: actionInput.task_id,
          remind_at: new Date(actionInput.remind_at),
          method: actionInput.method,
          status: actionInput.status || 'scheduled'
        })
        .returning()
        .execute();

      return { reminder_id: reminderResult[0].id, created: true };

    case 'update_reminder':
      // First verify the reminder exists
      const existingReminders = await db.select()
        .from(remindersTable)
        .where(eq(remindersTable.id, actionInput.reminder_id))
        .execute();

      if (existingReminders.length === 0) {
        throw new Error(`Reminder with id ${actionInput.reminder_id} not found`);
      }

      const updateData: any = {};
      if (actionInput.remind_at !== undefined) updateData.remind_at = new Date(actionInput.remind_at);
      if (actionInput.method !== undefined) updateData.method = actionInput.method;
      if (actionInput.status !== undefined) updateData.status = actionInput.status;

      await db.update(remindersTable)
        .set(updateData)
        .where(eq(remindersTable.id, actionInput.reminder_id))
        .execute();

      return { reminder_id: actionInput.reminder_id, updated: true };

    default:
      throw new Error(`Unknown reminder agent action: ${action}`);
  }
}