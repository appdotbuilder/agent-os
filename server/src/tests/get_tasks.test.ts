import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { resetDB, createDB } from '../helpers';
import { db } from '../db';
import { usersTable, workspacesTable, tasksTable } from '../db/schema';
import { type GetTasksInput, type CreateUserInput, type CreateWorkspaceInput } from '../schema';
import { getTasks, getTask } from '../handlers/get_tasks';

// Test data
const testUser: CreateUserInput = {
  email: 'test@example.com',
  display_name: 'Test User',
  timezone: 'UTC',
  llm_provider: 'openai',
  llm_model: 'gpt-4o-mini'
};

const testWorkspace: CreateWorkspaceInput = {
  owner_id: 1, // Will be set after user creation
  name: 'Test Workspace',
  settings: { theme: 'dark' }
};

describe('getTasks', () => {
  beforeEach(createDB);
  afterEach(resetDB);

  it('should get tasks from a workspace', async () => {
    // Create prerequisite data
    const userResult = await db.insert(usersTable)
      .values(testUser)
      .returning()
      .execute();

    const workspaceResult = await db.insert(workspacesTable)
      .values({ ...testWorkspace, owner_id: userResult[0].id })
      .returning()
      .execute();

    // Create test tasks
    await db.insert(tasksTable)
      .values([
        {
          workspace_id: workspaceResult[0].id,
          title: 'Task 1',
          description: 'First task',
          status: 'todo',
          priority: 'high'
        },
        {
          workspace_id: workspaceResult[0].id,
          title: 'Task 2',
          description: 'Second task',
          status: 'doing',
          priority: 'med'
        }
      ])
      .execute();

    const input: GetTasksInput = {
      workspace_id: workspaceResult[0].id
    };

    const result = await getTasks(input);

    expect(result).toHaveLength(2);
    expect(result[0].title).toEqual('Task 1');
    expect(result[0].status).toEqual('todo');
    expect(result[0].priority).toEqual('high');
    expect(result[0].workspace_id).toEqual(workspaceResult[0].id);
    expect(result[1].title).toEqual('Task 2');
    expect(result[1].status).toEqual('doing');
    expect(result[1].priority).toEqual('med');
  });

  it('should filter tasks by status', async () => {
    // Create prerequisite data
    const userResult = await db.insert(usersTable)
      .values(testUser)
      .returning()
      .execute();

    const workspaceResult = await db.insert(workspacesTable)
      .values({ ...testWorkspace, owner_id: userResult[0].id })
      .returning()
      .execute();

    // Create tasks with different statuses
    await db.insert(tasksTable)
      .values([
        {
          workspace_id: workspaceResult[0].id,
          title: 'Todo Task',
          status: 'todo',
          priority: 'med'
        },
        {
          workspace_id: workspaceResult[0].id,
          title: 'Done Task',
          status: 'done',
          priority: 'med'
        }
      ])
      .execute();

    const input: GetTasksInput = {
      workspace_id: workspaceResult[0].id,
      status: 'todo'
    };

    const result = await getTasks(input);

    expect(result).toHaveLength(1);
    expect(result[0].title).toEqual('Todo Task');
    expect(result[0].status).toEqual('todo');
  });

  it('should filter tasks by priority', async () => {
    // Create prerequisite data
    const userResult = await db.insert(usersTable)
      .values(testUser)
      .returning()
      .execute();

    const workspaceResult = await db.insert(workspacesTable)
      .values({ ...testWorkspace, owner_id: userResult[0].id })
      .returning()
      .execute();

    // Create tasks with different priorities
    await db.insert(tasksTable)
      .values([
        {
          workspace_id: workspaceResult[0].id,
          title: 'High Priority Task',
          status: 'todo',
          priority: 'high'
        },
        {
          workspace_id: workspaceResult[0].id,
          title: 'Low Priority Task',
          status: 'todo',
          priority: 'low'
        }
      ])
      .execute();

    const input: GetTasksInput = {
      workspace_id: workspaceResult[0].id,
      priority: 'high'
    };

    const result = await getTasks(input);

    expect(result).toHaveLength(1);
    expect(result[0].title).toEqual('High Priority Task');
    expect(result[0].priority).toEqual('high');
  });

  it('should filter tasks by assignee_id', async () => {
    // Create prerequisite data
    const userResult = await db.insert(usersTable)
      .values([
        testUser,
        { ...testUser, email: 'assignee@example.com', display_name: 'Assignee User' }
      ])
      .returning()
      .execute();

    const workspaceResult = await db.insert(workspacesTable)
      .values({ ...testWorkspace, owner_id: userResult[0].id })
      .returning()
      .execute();

    // Create tasks with different assignees
    await db.insert(tasksTable)
      .values([
        {
          workspace_id: workspaceResult[0].id,
          title: 'Assigned Task',
          status: 'todo',
          priority: 'med',
          assignee_id: userResult[1].id
        },
        {
          workspace_id: workspaceResult[0].id,
          title: 'Unassigned Task',
          status: 'todo',
          priority: 'med',
          assignee_id: null
        }
      ])
      .execute();

    const input: GetTasksInput = {
      workspace_id: workspaceResult[0].id,
      assignee_id: userResult[1].id
    };

    const result = await getTasks(input);

    expect(result).toHaveLength(1);
    expect(result[0].title).toEqual('Assigned Task');
    expect(result[0].assignee_id).toEqual(userResult[1].id);
  });

  it('should apply pagination with limit and offset', async () => {
    // Create prerequisite data
    const userResult = await db.insert(usersTable)
      .values(testUser)
      .returning()
      .execute();

    const workspaceResult = await db.insert(workspacesTable)
      .values({ ...testWorkspace, owner_id: userResult[0].id })
      .returning()
      .execute();

    // Create multiple tasks
    await db.insert(tasksTable)
      .values([
        {
          workspace_id: workspaceResult[0].id,
          title: 'Task 1',
          status: 'todo',
          priority: 'med'
        },
        {
          workspace_id: workspaceResult[0].id,
          title: 'Task 2',
          status: 'todo',
          priority: 'med'
        },
        {
          workspace_id: workspaceResult[0].id,
          title: 'Task 3',
          status: 'todo',
          priority: 'med'
        }
      ])
      .execute();

    // Test limit
    const limitInput: GetTasksInput = {
      workspace_id: workspaceResult[0].id,
      limit: 2
    };

    const limitResult = await getTasks(limitInput);
    expect(limitResult).toHaveLength(2);

    // Test offset
    const offsetInput: GetTasksInput = {
      workspace_id: workspaceResult[0].id,
      limit: 2,
      offset: 1
    };

    const offsetResult = await getTasks(offsetInput);
    expect(offsetResult).toHaveLength(2);
    expect(offsetResult[0].id).not.toEqual(limitResult[0].id);
  });

  it('should combine multiple filters', async () => {
    // Create prerequisite data
    const userResult = await db.insert(usersTable)
      .values([
        testUser,
        { ...testUser, email: 'assignee@example.com', display_name: 'Assignee User' }
      ])
      .returning()
      .execute();

    const workspaceResult = await db.insert(workspacesTable)
      .values({ ...testWorkspace, owner_id: userResult[0].id })
      .returning()
      .execute();

    // Create tasks with various combinations
    await db.insert(tasksTable)
      .values([
        {
          workspace_id: workspaceResult[0].id,
          title: 'Matching Task',
          status: 'todo',
          priority: 'high',
          assignee_id: userResult[1].id
        },
        {
          workspace_id: workspaceResult[0].id,
          title: 'Wrong Status',
          status: 'done',
          priority: 'high',
          assignee_id: userResult[1].id
        },
        {
          workspace_id: workspaceResult[0].id,
          title: 'Wrong Priority',
          status: 'todo',
          priority: 'low',
          assignee_id: userResult[1].id
        }
      ])
      .execute();

    const input: GetTasksInput = {
      workspace_id: workspaceResult[0].id,
      status: 'todo',
      priority: 'high',
      assignee_id: userResult[1].id
    };

    const result = await getTasks(input);

    expect(result).toHaveLength(1);
    expect(result[0].title).toEqual('Matching Task');
    expect(result[0].status).toEqual('todo');
    expect(result[0].priority).toEqual('high');
    expect(result[0].assignee_id).toEqual(userResult[1].id);
  });

  it('should return empty array when no tasks match', async () => {
    // Create prerequisite data
    const userResult = await db.insert(usersTable)
      .values(testUser)
      .returning()
      .execute();

    const workspaceResult = await db.insert(workspacesTable)
      .values({ ...testWorkspace, owner_id: userResult[0].id })
      .returning()
      .execute();

    const input: GetTasksInput = {
      workspace_id: workspaceResult[0].id,
      status: 'todo'
    };

    const result = await getTasks(input);

    expect(result).toHaveLength(0);
    expect(Array.isArray(result)).toBe(true);
  });

  it('should only return tasks from specified workspace', async () => {
    // Create prerequisite data
    const userResult = await db.insert(usersTable)
      .values(testUser)
      .returning()
      .execute();

    const workspaceResults = await db.insert(workspacesTable)
      .values([
        { ...testWorkspace, owner_id: userResult[0].id, name: 'Workspace 1' },
        { ...testWorkspace, owner_id: userResult[0].id, name: 'Workspace 2' }
      ])
      .returning()
      .execute();

    // Create tasks in both workspaces
    await db.insert(tasksTable)
      .values([
        {
          workspace_id: workspaceResults[0].id,
          title: 'Task in Workspace 1',
          status: 'todo',
          priority: 'med'
        },
        {
          workspace_id: workspaceResults[1].id,
          title: 'Task in Workspace 2',
          status: 'todo',
          priority: 'med'
        }
      ])
      .execute();

    const input: GetTasksInput = {
      workspace_id: workspaceResults[0].id
    };

    const result = await getTasks(input);

    expect(result).toHaveLength(1);
    expect(result[0].title).toEqual('Task in Workspace 1');
    expect(result[0].workspace_id).toEqual(workspaceResults[0].id);
  });
});

describe('getTask', () => {
  beforeEach(createDB);
  afterEach(resetDB);

  it('should get a specific task by ID', async () => {
    // Create prerequisite data
    const userResult = await db.insert(usersTable)
      .values(testUser)
      .returning()
      .execute();

    const workspaceResult = await db.insert(workspacesTable)
      .values({ ...testWorkspace, owner_id: userResult[0].id })
      .returning()
      .execute();

    // Create test task
    const taskResult = await db.insert(tasksTable)
      .values({
        workspace_id: workspaceResult[0].id,
        title: 'Specific Task',
        description: 'Task description',
        status: 'doing',
        priority: 'high'
      })
      .returning()
      .execute();

    const result = await getTask(taskResult[0].id);

    expect(result).not.toBeNull();
    expect(result!.id).toEqual(taskResult[0].id);
    expect(result!.title).toEqual('Specific Task');
    expect(result!.description).toEqual('Task description');
    expect(result!.status).toEqual('doing');
    expect(result!.priority).toEqual('high');
    expect(result!.workspace_id).toEqual(workspaceResult[0].id);
    expect(result!.created_at).toBeInstanceOf(Date);
    expect(result!.updated_at).toBeInstanceOf(Date);
  });

  it('should return null when task does not exist', async () => {
    const result = await getTask(999);

    expect(result).toBeNull();
  });

  it('should handle task with all nullable fields', async () => {
    // Create prerequisite data
    const userResult = await db.insert(usersTable)
      .values(testUser)
      .returning()
      .execute();

    const workspaceResult = await db.insert(workspacesTable)
      .values({ ...testWorkspace, owner_id: userResult[0].id })
      .returning()
      .execute();

    // Create task with minimal data (nullable fields as null)
    const taskResult = await db.insert(tasksTable)
      .values({
        workspace_id: workspaceResult[0].id,
        title: 'Minimal Task',
        description: null,
        status: 'todo',
        priority: 'med',
        due_at: null,
        assignee_id: null,
        linked_note_id: null
      })
      .returning()
      .execute();

    const result = await getTask(taskResult[0].id);

    expect(result).not.toBeNull();
    expect(result!.title).toEqual('Minimal Task');
    expect(result!.description).toBeNull();
    expect(result!.due_at).toBeNull();
    expect(result!.assignee_id).toBeNull();
    expect(result!.linked_note_id).toBeNull();
  });
});