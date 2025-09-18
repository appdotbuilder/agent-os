import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { resetDB, createDB } from '../helpers';
import { db } from '../db';
import { usersTable, workspacesTable, tasksTable, notesTable } from '../db/schema';
import { type UpdateTaskInput } from '../schema';
import { updateTask } from '../handlers/update_task';
import { eq } from 'drizzle-orm';

// Create test prerequisites
const createTestUser = async () => {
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
  
  return users[0];
};

const createTestWorkspace = async (ownerId: number) => {
  const workspaces = await db.insert(workspacesTable)
    .values({
      owner_id: ownerId,
      name: 'Test Workspace',
      settings: {}
    })
    .returning()
    .execute();

  return workspaces[0];
};

const createTestNote = async (workspaceId: number, createdBy: number) => {
  const notes = await db.insert(notesTable)
    .values({
      workspace_id: workspaceId,
      title: 'Test Note',
      source: 'manual',
      content_md: 'Test content',
      created_by: createdBy
    })
    .returning()
    .execute();

  return notes[0];
};

const createTestTask = async (workspaceId: number) => {
  const tasks = await db.insert(tasksTable)
    .values({
      workspace_id: workspaceId,
      title: 'Original Task',
      description: 'Original description',
      status: 'todo',
      priority: 'low',
      due_at: new Date('2024-12-31'),
      assignee_id: null,
      linked_note_id: null
    })
    .returning()
    .execute();

  return tasks[0];
};

describe('updateTask', () => {
  beforeEach(createDB);
  afterEach(resetDB);

  it('should update task title', async () => {
    const user = await createTestUser();
    const workspace = await createTestWorkspace(user.id);
    const task = await createTestTask(workspace.id);

    const updateInput: UpdateTaskInput = {
      id: task.id,
      title: 'Updated Task Title'
    };

    const result = await updateTask(updateInput);

    expect(result.id).toEqual(task.id);
    expect(result.title).toEqual('Updated Task Title');
    expect(result.description).toEqual('Original description'); // Should remain unchanged
    expect(result.status).toEqual('todo'); // Should remain unchanged
    expect(result.updated_at).toBeInstanceOf(Date);
    expect(result.updated_at.getTime()).toBeGreaterThan(task.updated_at.getTime());
  });

  it('should update task status and priority', async () => {
    const user = await createTestUser();
    const workspace = await createTestWorkspace(user.id);
    const task = await createTestTask(workspace.id);

    const updateInput: UpdateTaskInput = {
      id: task.id,
      status: 'doing',
      priority: 'high'
    };

    const result = await updateTask(updateInput);

    expect(result.id).toEqual(task.id);
    expect(result.title).toEqual('Original Task'); // Should remain unchanged
    expect(result.status).toEqual('doing');
    expect(result.priority).toEqual('high');
    expect(result.updated_at).toBeInstanceOf(Date);
  });

  it('should update assignee and linked note', async () => {
    const user = await createTestUser();
    const workspace = await createTestWorkspace(user.id);
    const task = await createTestTask(workspace.id);
    const note = await createTestNote(workspace.id, user.id);

    const updateInput: UpdateTaskInput = {
      id: task.id,
      assignee_id: user.id,
      linked_note_id: note.id
    };

    const result = await updateTask(updateInput);

    expect(result.id).toEqual(task.id);
    expect(result.assignee_id).toEqual(user.id);
    expect(result.linked_note_id).toEqual(note.id);
    expect(result.updated_at).toBeInstanceOf(Date);
  });

  it('should update due date', async () => {
    const user = await createTestUser();
    const workspace = await createTestWorkspace(user.id);
    const task = await createTestTask(workspace.id);

    const newDueDate = new Date('2025-01-15');
    const updateInput: UpdateTaskInput = {
      id: task.id,
      due_at: newDueDate
    };

    const result = await updateTask(updateInput);

    expect(result.id).toEqual(task.id);
    expect(result.due_at).toEqual(newDueDate);
    expect(result.updated_at).toBeInstanceOf(Date);
  });

  it('should set nullable fields to null', async () => {
    const user = await createTestUser();
    const workspace = await createTestWorkspace(user.id);
    const note = await createTestNote(workspace.id, user.id);
    
    // Create task with initial values
    const taskWithValues = await db.insert(tasksTable)
      .values({
        workspace_id: workspace.id,
        title: 'Task with Values',
        description: 'Has description',
        status: 'doing',
        priority: 'high',
        due_at: new Date('2024-12-31'),
        assignee_id: user.id,
        linked_note_id: note.id
      })
      .returning()
      .execute();

    const updateInput: UpdateTaskInput = {
      id: taskWithValues[0].id,
      description: null,
      due_at: null,
      assignee_id: null,
      linked_note_id: null
    };

    const result = await updateTask(updateInput);

    expect(result.id).toEqual(taskWithValues[0].id);
    expect(result.description).toBeNull();
    expect(result.due_at).toBeNull();
    expect(result.assignee_id).toBeNull();
    expect(result.linked_note_id).toBeNull();
    expect(result.updated_at).toBeInstanceOf(Date);
  });

  it('should update multiple fields at once', async () => {
    const user = await createTestUser();
    const workspace = await createTestWorkspace(user.id);
    const task = await createTestTask(workspace.id);
    const note = await createTestNote(workspace.id, user.id);

    const newDueDate = new Date('2025-06-01');
    const updateInput: UpdateTaskInput = {
      id: task.id,
      title: 'Multi-Update Task',
      description: 'Updated description',
      status: 'done',
      priority: 'high',
      due_at: newDueDate,
      assignee_id: user.id,
      linked_note_id: note.id
    };

    const result = await updateTask(updateInput);

    expect(result.id).toEqual(task.id);
    expect(result.workspace_id).toEqual(workspace.id);
    expect(result.title).toEqual('Multi-Update Task');
    expect(result.description).toEqual('Updated description');
    expect(result.status).toEqual('done');
    expect(result.priority).toEqual('high');
    expect(result.due_at).toEqual(newDueDate);
    expect(result.assignee_id).toEqual(user.id);
    expect(result.linked_note_id).toEqual(note.id);
    expect(result.created_at).toEqual(task.created_at); // Should remain unchanged
    expect(result.updated_at).toBeInstanceOf(Date);
    expect(result.updated_at.getTime()).toBeGreaterThan(task.updated_at.getTime());
  });

  it('should save changes to database', async () => {
    const user = await createTestUser();
    const workspace = await createTestWorkspace(user.id);
    const task = await createTestTask(workspace.id);

    const updateInput: UpdateTaskInput = {
      id: task.id,
      title: 'Database Update Test',
      status: 'done'
    };

    await updateTask(updateInput);

    // Verify changes persisted to database
    const updatedTasks = await db.select()
      .from(tasksTable)
      .where(eq(tasksTable.id, task.id))
      .execute();

    expect(updatedTasks).toHaveLength(1);
    const dbTask = updatedTasks[0];
    expect(dbTask.title).toEqual('Database Update Test');
    expect(dbTask.status).toEqual('done');
    expect(dbTask.updated_at).toBeInstanceOf(Date);
    expect(dbTask.updated_at.getTime()).toBeGreaterThan(task.updated_at.getTime());
  });

  it('should throw error when task not found', async () => {
    const updateInput: UpdateTaskInput = {
      id: 99999, // Non-existent ID
      title: 'This should fail'
    };

    await expect(updateTask(updateInput)).rejects.toThrow(/Task with id 99999 not found/);
  });

  it('should handle partial updates without affecting other fields', async () => {
    const user = await createTestUser();
    const workspace = await createTestWorkspace(user.id);
    const task = await createTestTask(workspace.id);

    // Only update status
    const updateInput: UpdateTaskInput = {
      id: task.id,
      status: 'doing'
    };

    const result = await updateTask(updateInput);

    // Verify only status changed
    expect(result.id).toEqual(task.id);
    expect(result.workspace_id).toEqual(task.workspace_id);
    expect(result.title).toEqual(task.title); // Unchanged
    expect(result.description).toEqual(task.description); // Unchanged
    expect(result.status).toEqual('doing'); // Changed
    expect(result.priority).toEqual(task.priority); // Unchanged
    expect(result.due_at).toEqual(task.due_at); // Unchanged
    expect(result.assignee_id).toEqual(task.assignee_id); // Unchanged
    expect(result.linked_note_id).toEqual(task.linked_note_id); // Unchanged
    expect(result.created_at).toEqual(task.created_at); // Unchanged
    expect(result.updated_at).toBeInstanceOf(Date);
    expect(result.updated_at.getTime()).toBeGreaterThan(task.updated_at.getTime());
  });

  it('should handle foreign key constraints for assignee_id', async () => {
    const user = await createTestUser();
    const workspace = await createTestWorkspace(user.id);
    const task = await createTestTask(workspace.id);

    const updateInput: UpdateTaskInput = {
      id: task.id,
      assignee_id: 99999 // Non-existent user ID
    };

    await expect(updateTask(updateInput)).rejects.toThrow();
  });

  it('should handle foreign key constraints for linked_note_id', async () => {
    const user = await createTestUser();
    const workspace = await createTestWorkspace(user.id);
    const task = await createTestTask(workspace.id);

    const updateInput: UpdateTaskInput = {
      id: task.id,
      linked_note_id: 99999 // Non-existent note ID
    };

    await expect(updateTask(updateInput)).rejects.toThrow();
  });
});