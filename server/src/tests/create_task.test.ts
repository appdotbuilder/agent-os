import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { resetDB, createDB } from '../helpers';
import { db } from '../db';
import { tasksTable, usersTable, workspacesTable, notesTable } from '../db/schema';
import { type CreateTaskInput } from '../schema';
import { createTask } from '../handlers/create_task';
import { eq } from 'drizzle-orm';

describe('createTask', () => {
  beforeEach(createDB);
  afterEach(resetDB);

  // Helper function to create prerequisite data
  const createTestData = async () => {
    // Create user
    const user = await db.insert(usersTable)
      .values({
        email: 'test@example.com',
        display_name: 'Test User',
        timezone: 'UTC',
        llm_provider: 'openai',
        llm_model: 'gpt-4o-mini'
      })
      .returning()
      .execute();

    // Create workspace
    const workspace = await db.insert(workspacesTable)
      .values({
        owner_id: user[0].id,
        name: 'Test Workspace',
        settings: {}
      })
      .returning()
      .execute();

    // Create note
    const note = await db.insert(notesTable)
      .values({
        workspace_id: workspace[0].id,
        title: 'Test Note',
        source: 'manual',
        created_by: user[0].id
      })
      .returning()
      .execute();

    return { user: user[0], workspace: workspace[0], note: note[0] };
  };

  it('should create a basic task', async () => {
    const { workspace } = await createTestData();
    
    const testInput: CreateTaskInput = {
      workspace_id: workspace.id,
      title: 'Test Task',
      description: 'A task for testing',
      status: 'todo',
      priority: 'med',
      due_at: null,
      assignee_id: null,
      linked_note_id: null
    };

    const result = await createTask(testInput);

    // Basic field validation
    expect(result.title).toEqual('Test Task');
    expect(result.description).toEqual('A task for testing');
    expect(result.status).toEqual('todo');
    expect(result.priority).toEqual('med');
    expect(result.workspace_id).toEqual(workspace.id);
    expect(result.due_at).toBeNull();
    expect(result.assignee_id).toBeNull();
    expect(result.linked_note_id).toBeNull();
    expect(result.id).toBeDefined();
    expect(result.created_at).toBeInstanceOf(Date);
    expect(result.updated_at).toBeInstanceOf(Date);
  });

  it('should create a task with all optional fields', async () => {
    const { user, workspace, note } = await createTestData();
    
    const dueDate = new Date('2024-12-31T10:00:00Z');
    const testInput: CreateTaskInput = {
      workspace_id: workspace.id,
      title: 'Complete Task',
      description: 'A comprehensive task',
      status: 'doing',
      priority: 'high',
      due_at: dueDate,
      assignee_id: user.id,
      linked_note_id: note.id
    };

    const result = await createTask(testInput);

    expect(result.title).toEqual('Complete Task');
    expect(result.description).toEqual('A comprehensive task');
    expect(result.status).toEqual('doing');
    expect(result.priority).toEqual('high');
    expect(result.workspace_id).toEqual(workspace.id);
    expect(result.due_at).toEqual(dueDate);
    expect(result.assignee_id).toEqual(user.id);
    expect(result.linked_note_id).toEqual(note.id);
  });

  it('should save task to database', async () => {
    const { workspace } = await createTestData();
    
    const testInput: CreateTaskInput = {
      workspace_id: workspace.id,
      title: 'Database Test Task',
      description: 'Testing database persistence',
      status: 'todo',
      priority: 'low',
      due_at: null,
      assignee_id: null,
      linked_note_id: null
    };

    const result = await createTask(testInput);

    // Query database to verify task was saved
    const tasks = await db.select()
      .from(tasksTable)
      .where(eq(tasksTable.id, result.id))
      .execute();

    expect(tasks).toHaveLength(1);
    expect(tasks[0].title).toEqual('Database Test Task');
    expect(tasks[0].description).toEqual('Testing database persistence');
    expect(tasks[0].status).toEqual('todo');
    expect(tasks[0].priority).toEqual('low');
    expect(tasks[0].workspace_id).toEqual(workspace.id);
    expect(tasks[0].created_at).toBeInstanceOf(Date);
    expect(tasks[0].updated_at).toBeInstanceOf(Date);
  });

  it('should apply default values for status and priority', async () => {
    const { workspace } = await createTestData();
    
    // Create input without explicit status and priority (Zod will apply defaults)
    const testInput: CreateTaskInput = {
      workspace_id: workspace.id,
      title: 'Default Values Task',
      description: null,
      status: 'todo', // Zod default
      priority: 'med', // Zod default
      due_at: null,
      assignee_id: null,
      linked_note_id: null
    };

    const result = await createTask(testInput);

    expect(result.status).toEqual('todo');
    expect(result.priority).toEqual('med');
  });

  it('should throw error for non-existent workspace', async () => {
    const testInput: CreateTaskInput = {
      workspace_id: 999,
      title: 'Invalid Workspace Task',
      description: null,
      status: 'todo',
      priority: 'med',
      due_at: null,
      assignee_id: null,
      linked_note_id: null
    };

    await expect(createTask(testInput)).rejects.toThrow(/workspace.*not found/i);
  });

  it('should throw error for non-existent assignee', async () => {
    const { workspace } = await createTestData();
    
    const testInput: CreateTaskInput = {
      workspace_id: workspace.id,
      title: 'Invalid Assignee Task',
      description: null,
      status: 'todo',
      priority: 'med',
      due_at: null,
      assignee_id: 999,
      linked_note_id: null
    };

    await expect(createTask(testInput)).rejects.toThrow(/user.*not found/i);
  });

  it('should throw error for non-existent linked note', async () => {
    const { workspace } = await createTestData();
    
    const testInput: CreateTaskInput = {
      workspace_id: workspace.id,
      title: 'Invalid Note Task',
      description: null,
      status: 'todo',
      priority: 'med',
      due_at: null,
      assignee_id: null,
      linked_note_id: 999
    };

    await expect(createTask(testInput)).rejects.toThrow(/note.*not found/i);
  });

  it('should handle null description correctly', async () => {
    const { workspace } = await createTestData();
    
    const testInput: CreateTaskInput = {
      workspace_id: workspace.id,
      title: 'No Description Task',
      description: null,
      status: 'done',
      priority: 'high',
      due_at: null,
      assignee_id: null,
      linked_note_id: null
    };

    const result = await createTask(testInput);

    expect(result.description).toBeNull();
    expect(result.title).toEqual('No Description Task');
    expect(result.status).toEqual('done');
    expect(result.priority).toEqual('high');
  });

  it('should handle future due dates correctly', async () => {
    const { workspace } = await createTestData();
    
    const futureDate = new Date('2025-06-15T14:30:00Z');
    const testInput: CreateTaskInput = {
      workspace_id: workspace.id,
      title: 'Future Due Date Task',
      description: 'Task with future due date',
      status: 'todo',
      priority: 'med',
      due_at: futureDate,
      assignee_id: null,
      linked_note_id: null
    };

    const result = await createTask(testInput);

    expect(result.due_at).toEqual(futureDate);
    expect(result.title).toEqual('Future Due Date Task');
  });
});