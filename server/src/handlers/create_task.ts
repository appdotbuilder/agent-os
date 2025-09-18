import { db } from '../db';
import { tasksTable, workspacesTable, usersTable, notesTable } from '../db/schema';
import { type CreateTaskInput, type Task } from '../schema';
import { eq } from 'drizzle-orm';

export const createTask = async (input: CreateTaskInput): Promise<Task> => {
  try {
    // Verify workspace exists
    const workspace = await db.select()
      .from(workspacesTable)
      .where(eq(workspacesTable.id, input.workspace_id))
      .execute();

    if (workspace.length === 0) {
      throw new Error(`Workspace with id ${input.workspace_id} not found`);
    }

    // Verify assignee exists if provided
    if (input.assignee_id) {
      const assignee = await db.select()
        .from(usersTable)
        .where(eq(usersTable.id, input.assignee_id))
        .execute();

      if (assignee.length === 0) {
        throw new Error(`User with id ${input.assignee_id} not found`);
      }
    }

    // Verify linked note exists if provided
    if (input.linked_note_id) {
      const note = await db.select()
        .from(notesTable)
        .where(eq(notesTable.id, input.linked_note_id))
        .execute();

      if (note.length === 0) {
        throw new Error(`Note with id ${input.linked_note_id} not found`);
      }
    }

    // Insert task record
    const result = await db.insert(tasksTable)
      .values({
        workspace_id: input.workspace_id,
        title: input.title,
        description: input.description,
        status: input.status,
        priority: input.priority,
        due_at: input.due_at,
        assignee_id: input.assignee_id,
        linked_note_id: input.linked_note_id
      })
      .returning()
      .execute();

    return result[0];
  } catch (error) {
    console.error('Task creation failed:', error);
    throw error;
  }
};