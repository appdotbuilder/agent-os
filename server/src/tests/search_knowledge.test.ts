import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { resetDB, createDB } from '../helpers';
import { db } from '../db';
import { usersTable, workspacesTable, notesTable, tasksTable } from '../db/schema';
import { searchKnowledge, type SearchKnowledgeInput } from '../handlers/search_knowledge';
import { type CreateUserInput, type CreateWorkspaceInput, type CreateNoteInput, type CreateTaskInput } from '../schema';

describe('searchKnowledge', () => {
  beforeEach(createDB);
  afterEach(resetDB);

  // Test data setup helpers
  const createTestUser = async (): Promise<number> => {
    const userInput: CreateUserInput = {
      email: 'test@example.com',
      display_name: 'Test User',
      timezone: 'UTC',
      llm_provider: 'openai',
      llm_model: 'gpt-4o-mini'
    };

    const result = await db.insert(usersTable)
      .values(userInput)
      .returning()
      .execute();

    return result[0].id;
  };

  const createTestWorkspace = async (userId: number): Promise<number> => {
    const workspaceInput: CreateWorkspaceInput = {
      owner_id: userId,
      name: 'Test Workspace',
      settings: {}
    };

    const result = await db.insert(workspacesTable)
      .values(workspaceInput)
      .returning()
      .execute();

    return result[0].id;
  };

  const createTestNote = async (workspaceId: number, userId: number, noteData: Partial<CreateNoteInput> = {}): Promise<number> => {
    const noteInput: CreateNoteInput = {
      workspace_id: workspaceId,
      title: 'Test Note',
      source: 'manual',
      content_md: 'Test content',
      transcript_text: null,
      summary_text: null,
      entities: null,
      created_by: userId,
      ...noteData
    };

    const result = await db.insert(notesTable)
      .values(noteInput)
      .returning()
      .execute();

    return result[0].id;
  };

  const createTestTask = async (workspaceId: number, taskData: Partial<CreateTaskInput> = {}): Promise<number> => {
    const taskInput: CreateTaskInput = {
      workspace_id: workspaceId,
      title: 'Test Task',
      description: 'Test task description',
      status: 'todo',
      priority: 'med',
      due_at: null,
      assignee_id: null,
      linked_note_id: null,
      ...taskData
    };

    const result = await db.insert(tasksTable)
      .values(taskInput)
      .returning()
      .execute();

    return result[0].id;
  };

  it('should search notes by title', async () => {
    const userId = await createTestUser();
    const workspaceId = await createTestWorkspace(userId);
    
    await createTestNote(workspaceId, userId, {
      title: 'Project Meeting Notes',
      content_md: 'Discussion about the new feature'
    });
    
    await createTestNote(workspaceId, userId, {
      title: 'Daily Standup',
      content_md: 'Team updates and blockers'
    });

    const input: SearchKnowledgeInput = {
      workspace_id: workspaceId,
      query: 'Project Meeting',
      include_notes: true,
      include_tasks: false
    };

    const result = await searchKnowledge(input);

    expect(result.notes).toHaveLength(1);
    expect(result.tasks).toHaveLength(0);
    expect(result.notes[0].title).toBe('Project Meeting Notes');
    expect(result.confidence_score).toBeGreaterThan(0);
  });

  it('should search notes by content', async () => {
    const userId = await createTestUser();
    const workspaceId = await createTestWorkspace(userId);
    
    await createTestNote(workspaceId, userId, {
      title: 'Meeting Notes',
      content_md: 'We discussed the new authentication feature'
    });
    
    await createTestNote(workspaceId, userId, {
      title: 'Other Notes',
      content_md: 'General discussion about database optimization'
    });

    const input: SearchKnowledgeInput = {
      workspace_id: workspaceId,
      query: 'authentication',
      include_notes: true,
      include_tasks: false
    };

    const result = await searchKnowledge(input);

    expect(result.notes).toHaveLength(1);
    expect(result.notes[0].content_md).toContain('authentication');
    expect(result.confidence_score).toBeGreaterThan(0);
  });

  it('should search tasks by title', async () => {
    const userId = await createTestUser();
    const workspaceId = await createTestWorkspace(userId);
    
    await createTestTask(workspaceId, {
      title: 'Implement user authentication',
      description: 'Add JWT-based auth system'
    });
    
    await createTestTask(workspaceId, {
      title: 'Fix database queries',
      description: 'Optimize slow queries'
    });

    const input: SearchKnowledgeInput = {
      workspace_id: workspaceId,
      query: 'authentication',
      include_notes: false,
      include_tasks: true
    };

    const result = await searchKnowledge(input);

    expect(result.notes).toHaveLength(0);
    expect(result.tasks).toHaveLength(1);
    expect(result.tasks[0].title).toBe('Implement user authentication');
    expect(result.confidence_score).toBeGreaterThan(0);
  });

  it('should search tasks by description', async () => {
    const userId = await createTestUser();
    const workspaceId = await createTestWorkspace(userId);
    
    await createTestTask(workspaceId, {
      title: 'Backend Task',
      description: 'Implement JWT authentication system'
    });
    
    await createTestTask(workspaceId, {
      title: 'Frontend Task',
      description: 'Create user interface components'
    });

    const input: SearchKnowledgeInput = {
      workspace_id: workspaceId,
      query: 'JWT',
      include_notes: false,
      include_tasks: true
    };

    const result = await searchKnowledge(input);

    expect(result.tasks).toHaveLength(1);
    expect(result.tasks[0].description).toContain('JWT');
  });

  it('should search both notes and tasks', async () => {
    const userId = await createTestUser();
    const workspaceId = await createTestWorkspace(userId);
    
    await createTestNote(workspaceId, userId, {
      title: 'API Design Notes',
      content_md: 'REST API endpoints for user management'
    });
    
    await createTestTask(workspaceId, {
      title: 'Build API endpoints',
      description: 'Implement user management API'
    });

    const input: SearchKnowledgeInput = {
      workspace_id: workspaceId,
      query: 'API',
      include_notes: true,
      include_tasks: true
    };

    const result = await searchKnowledge(input);

    expect(result.notes).toHaveLength(1);
    expect(result.tasks).toHaveLength(1);
    expect(result.notes[0].title).toContain('API');
    expect(result.tasks[0].title).toContain('API');
  });

  it('should respect workspace isolation', async () => {
    const userId = await createTestUser();
    const workspace1Id = await createTestWorkspace(userId);
    const workspace2Id = await createTestWorkspace(userId);
    
    // Create note in workspace 1
    await createTestNote(workspace1Id, userId, {
      title: 'Workspace 1 Note',
      content_md: 'Content for workspace 1'
    });
    
    // Create note in workspace 2
    await createTestNote(workspace2Id, userId, {
      title: 'Workspace 2 Note',
      content_md: 'Content for workspace 2'
    });

    const input: SearchKnowledgeInput = {
      workspace_id: workspace1Id,
      query: 'workspace',
      include_notes: true,
      include_tasks: false
    };

    const result = await searchKnowledge(input);

    expect(result.notes).toHaveLength(1);
    expect(result.notes[0].title).toBe('Workspace 1 Note');
  });

  it('should apply limit correctly', async () => {
    const userId = await createTestUser();
    const workspaceId = await createTestWorkspace(userId);
    
    // Create 5 notes with "test" in title
    for (let i = 1; i <= 5; i++) {
      await createTestNote(workspaceId, userId, {
        title: `Test Note ${i}`,
        content_md: `Content for note ${i}`
      });
    }

    const input: SearchKnowledgeInput = {
      workspace_id: workspaceId,
      query: 'test',
      include_notes: true,
      include_tasks: false,
      limit: 3
    };

    const result = await searchKnowledge(input);

    expect(result.notes.length).toBeLessThanOrEqual(3);
  });

  it('should handle empty search results', async () => {
    const userId = await createTestUser();
    const workspaceId = await createTestWorkspace(userId);
    
    await createTestNote(workspaceId, userId, {
      title: 'Different Note',
      content_md: 'Completely different content'
    });

    const input: SearchKnowledgeInput = {
      workspace_id: workspaceId,
      query: 'nonexistent',
      include_notes: true,
      include_tasks: true
    };

    const result = await searchKnowledge(input);

    expect(result.notes).toHaveLength(0);
    expect(result.tasks).toHaveLength(0);
    expect(result.confidence_score).toBe(0);
    expect(result.suggested_followups.length).toBeGreaterThan(0);
    expect(result.suggested_followups).toContain('Try a broader search term');
  });

  it('should search transcript and summary text', async () => {
    const userId = await createTestUser();
    const workspaceId = await createTestWorkspace(userId);
    
    await createTestNote(workspaceId, userId, {
      title: 'Meeting Recording',
      source: 'meeting',
      content_md: null,
      transcript_text: 'The client wants to implement blockchain technology',
      summary_text: 'Discussion about blockchain implementation'
    });

    const input: SearchKnowledgeInput = {
      workspace_id: workspaceId,
      query: 'blockchain',
      include_notes: true,
      include_tasks: false
    };

    const result = await searchKnowledge(input);

    expect(result.notes).toHaveLength(1);
    expect(result.notes[0].transcript_text).toContain('blockchain');
  });

  it('should calculate confidence score correctly', async () => {
    const userId = await createTestUser();
    const workspaceId = await createTestWorkspace(userId);
    
    // Create a note with exact title match
    await createTestNote(workspaceId, userId, {
      title: 'Exact Match',
      content_md: 'Some content'
    });

    const input: SearchKnowledgeInput = {
      workspace_id: workspaceId,
      query: 'Exact Match',
      include_notes: true,
      include_tasks: false,
      limit: 10
    };

    const result = await searchKnowledge(input);

    expect(result.confidence_score).toBeGreaterThan(0.1);
    expect(typeof result.confidence_score).toBe('number');
    expect(result.confidence_score).toBeLessThanOrEqual(1.0);
  });

  it('should generate appropriate suggested followups', async () => {
    const userId = await createTestUser();
    const workspaceId = await createTestWorkspace(userId);
    
    // Create notes with different sources
    await createTestNote(workspaceId, userId, {
      title: 'Manual Note',
      source: 'manual',
      content_md: 'Manual content'
    });
    
    await createTestNote(workspaceId, userId, {
      title: 'Meeting Note',
      source: 'meeting',
      content_md: 'Meeting content'
    });
    
    // Create tasks with different priorities
    await createTestTask(workspaceId, {
      title: 'High Priority Task',
      priority: 'high',
      status: 'todo'
    });

    const input: SearchKnowledgeInput = {
      workspace_id: workspaceId,
      query: 'content',
      include_notes: true,
      include_tasks: true
    };

    const result = await searchKnowledge(input);

    expect(result.suggested_followups.length).toBeGreaterThan(0);
    expect(result.suggested_followups.length).toBeLessThanOrEqual(3);
    expect(Array.isArray(result.suggested_followups)).toBe(true);
  });

  it('should use default values for optional parameters', async () => {
    const userId = await createTestUser();
    const workspaceId = await createTestWorkspace(userId);
    
    await createTestNote(workspaceId, userId, {
      title: 'Test Note',
      content_md: 'Test content'
    });
    
    await createTestTask(workspaceId, {
      title: 'Test Task',
      description: 'Test description'
    });

    // Minimal input - should use defaults
    const input: SearchKnowledgeInput = {
      workspace_id: workspaceId,
      query: 'test'
    };

    const result = await searchKnowledge(input);

    // Should include both notes and tasks by default
    expect(result.notes.length + result.tasks.length).toBeGreaterThan(0);
    expect(typeof result.confidence_score).toBe('number');
    expect(Array.isArray(result.suggested_followups)).toBe(true);
  });
});