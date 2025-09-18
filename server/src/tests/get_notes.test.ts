import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { resetDB, createDB } from '../helpers';
import { db } from '../db';
import { usersTable, workspacesTable, notesTable } from '../db/schema';
import { type GetNotesInput, type CreateUserInput, type CreateWorkspaceInput, type CreateNoteInput } from '../schema';
import { getNotes, getNote } from '../handlers/get_notes';

// Test data setup
const testUser: CreateUserInput = {
  email: 'test@example.com',
  display_name: 'Test User',
  timezone: 'UTC',
  llm_provider: 'openai',
  llm_model: 'gpt-4o-mini'
};

const testWorkspace: CreateWorkspaceInput = {
  owner_id: 0, // Will be set after user creation
  name: 'Test Workspace',
  settings: {}
};

const testNote1: CreateNoteInput = {
  workspace_id: 0, // Will be set after workspace creation
  title: 'Test Note 1',
  source: 'manual',
  content_md: '# Test Note 1\n\nThis is a test note.',
  transcript_text: null,
  summary_text: 'A test note summary',
  entities: { tags: ['test', 'note'] },
  created_by: 0 // Will be set after user creation
};

const testNote2: CreateNoteInput = {
  workspace_id: 0,
  title: 'Meeting Note',
  source: 'meeting',
  content_md: null,
  transcript_text: 'This is a meeting transcript',
  summary_text: 'Meeting summary',
  entities: { attendees: ['John', 'Jane'] },
  created_by: 0
};

const testNote3: CreateNoteInput = {
  workspace_id: 0,
  title: 'Imported Note',
  source: 'import',
  content_md: 'Imported content',
  transcript_text: null,
  summary_text: null,
  entities: null,
  created_by: 0
};

describe('getNotes', () => {
  beforeEach(createDB);
  afterEach(resetDB);

  it('should get all notes from a workspace', async () => {
    // Create user first
    const userResult = await db.insert(usersTable)
      .values(testUser)
      .returning()
      .execute();
    const userId = userResult[0].id;

    // Create workspace
    const workspaceResult = await db.insert(workspacesTable)
      .values({ ...testWorkspace, owner_id: userId })
      .returning()
      .execute();
    const workspaceId = workspaceResult[0].id;

    // Create notes with slight delays to ensure proper ordering
    const note1 = { ...testNote1, workspace_id: workspaceId, created_by: userId };
    await db.insert(notesTable).values([note1]).execute();
    
    // Small delay to ensure different timestamps
    await new Promise(resolve => setTimeout(resolve, 1));
    
    const note2 = { ...testNote2, workspace_id: workspaceId, created_by: userId };
    await db.insert(notesTable).values([note2]).execute();
    
    await new Promise(resolve => setTimeout(resolve, 1));
    
    const note3 = { ...testNote3, workspace_id: workspaceId, created_by: userId };
    await db.insert(notesTable).values([note3]).execute();

    const input: GetNotesInput = {
      workspace_id: workspaceId
    };

    const results = await getNotes(input);

    expect(results).toHaveLength(3);
    expect(results[0].title).toEqual('Imported Note'); // Most recent first due to ordering
    expect(results[1].title).toEqual('Meeting Note');
    expect(results[2].title).toEqual('Test Note 1');
    
    // Verify all fields are returned correctly
    expect(results[0].workspace_id).toEqual(workspaceId);
    expect(results[0].source).toEqual('import');
    expect(results[0].created_by).toEqual(userId);
    expect(results[0].created_at).toBeInstanceOf(Date);
    expect(results[0].updated_at).toBeInstanceOf(Date);
  });

  it('should filter notes by source', async () => {
    // Create user and workspace
    const userResult = await db.insert(usersTable)
      .values(testUser)
      .returning()
      .execute();
    const userId = userResult[0].id;

    const workspaceResult = await db.insert(workspacesTable)
      .values({ ...testWorkspace, owner_id: userId })
      .returning()
      .execute();
    const workspaceId = workspaceResult[0].id;

    // Create notes
    const note1 = { ...testNote1, workspace_id: workspaceId, created_by: userId };
    const note2 = { ...testNote2, workspace_id: workspaceId, created_by: userId };

    await db.insert(notesTable).values([note1, note2]).execute();

    const input: GetNotesInput = {
      workspace_id: workspaceId,
      source: 'meeting'
    };

    const results = await getNotes(input);

    expect(results).toHaveLength(1);
    expect(results[0].title).toEqual('Meeting Note');
    expect(results[0].source).toEqual('meeting');
  });

  it('should support pagination with limit and offset', async () => {
    // Create user and workspace
    const userResult = await db.insert(usersTable)
      .values(testUser)
      .returning()
      .execute();
    const userId = userResult[0].id;

    const workspaceResult = await db.insert(workspacesTable)
      .values({ ...testWorkspace, owner_id: userId })
      .returning()
      .execute();
    const workspaceId = workspaceResult[0].id;

    // Create multiple notes
    const notes = Array.from({ length: 5 }, (_, i) => ({
      workspace_id: workspaceId,
      title: `Note ${i + 1}`,
      source: 'manual' as const,
      content_md: `Content ${i + 1}`,
      transcript_text: null,
      summary_text: null,
      entities: null,
      created_by: userId
    }));

    await db.insert(notesTable).values(notes).execute();

    // Test limit only
    const limitInput: GetNotesInput = {
      workspace_id: workspaceId,
      limit: 2
    };

    const limitResults = await getNotes(limitInput);
    expect(limitResults).toHaveLength(2);

    // Test offset only
    const offsetInput: GetNotesInput = {
      workspace_id: workspaceId,
      offset: 2
    };

    const offsetResults = await getNotes(offsetInput);
    expect(offsetResults).toHaveLength(3); // Remaining notes

    // Test limit and offset together
    const paginationInput: GetNotesInput = {
      workspace_id: workspaceId,
      limit: 2,
      offset: 1
    };

    const paginationResults = await getNotes(paginationInput);
    expect(paginationResults).toHaveLength(2);
  });

  it('should return empty array when no notes found', async () => {
    // Create user and workspace but no notes
    const userResult = await db.insert(usersTable)
      .values(testUser)
      .returning()
      .execute();
    const userId = userResult[0].id;

    const workspaceResult = await db.insert(workspacesTable)
      .values({ ...testWorkspace, owner_id: userId })
      .returning()
      .execute();
    const workspaceId = workspaceResult[0].id;

    const input: GetNotesInput = {
      workspace_id: workspaceId
    };

    const results = await getNotes(input);

    expect(results).toHaveLength(0);
    expect(results).toEqual([]);
  });

  it('should only return notes from specified workspace', async () => {
    // Create user
    const userResult = await db.insert(usersTable)
      .values(testUser)
      .returning()
      .execute();
    const userId = userResult[0].id;

    // Create two workspaces
    const workspace1Result = await db.insert(workspacesTable)
      .values({ ...testWorkspace, owner_id: userId, name: 'Workspace 1' })
      .returning()
      .execute();
    const workspace1Id = workspace1Result[0].id;

    const workspace2Result = await db.insert(workspacesTable)
      .values({ ...testWorkspace, owner_id: userId, name: 'Workspace 2' })
      .returning()
      .execute();
    const workspace2Id = workspace2Result[0].id;

    // Create notes in both workspaces
    const note1 = { ...testNote1, workspace_id: workspace1Id, created_by: userId };
    const note2 = { ...testNote2, workspace_id: workspace2Id, created_by: userId };

    await db.insert(notesTable).values([note1, note2]).execute();

    // Query only workspace 1
    const input: GetNotesInput = {
      workspace_id: workspace1Id
    };

    const results = await getNotes(input);

    expect(results).toHaveLength(1);
    expect(results[0].workspace_id).toEqual(workspace1Id);
    expect(results[0].title).toEqual('Test Note 1');
  });
});

describe('getNote', () => {
  beforeEach(createDB);
  afterEach(resetDB);

  it('should get a specific note by ID', async () => {
    // Create user and workspace
    const userResult = await db.insert(usersTable)
      .values(testUser)
      .returning()
      .execute();
    const userId = userResult[0].id;

    const workspaceResult = await db.insert(workspacesTable)
      .values({ ...testWorkspace, owner_id: userId })
      .returning()
      .execute();
    const workspaceId = workspaceResult[0].id;

    // Create note
    const note = { ...testNote1, workspace_id: workspaceId, created_by: userId };
    const noteResult = await db.insert(notesTable)
      .values(note)
      .returning()
      .execute();
    const noteId = noteResult[0].id;

    const result = await getNote(noteId);

    expect(result).not.toBeNull();
    expect(result!.id).toEqual(noteId);
    expect(result!.title).toEqual('Test Note 1');
    expect(result!.source).toEqual('manual');
    expect(result!.workspace_id).toEqual(workspaceId);
    expect(result!.created_by).toEqual(userId);
    expect(result!.content_md).toEqual('# Test Note 1\n\nThis is a test note.');
    expect(result!.summary_text).toEqual('A test note summary');
    expect(result!.entities).toEqual({ tags: ['test', 'note'] });
    expect(result!.created_at).toBeInstanceOf(Date);
    expect(result!.updated_at).toBeInstanceOf(Date);
  });

  it('should return null when note not found', async () => {
    const result = await getNote(999);

    expect(result).toBeNull();
  });

  it('should handle note with null fields correctly', async () => {
    // Create user and workspace
    const userResult = await db.insert(usersTable)
      .values(testUser)
      .returning()
      .execute();
    const userId = userResult[0].id;

    const workspaceResult = await db.insert(workspacesTable)
      .values({ ...testWorkspace, owner_id: userId })
      .returning()
      .execute();
    const workspaceId = workspaceResult[0].id;

    // Create note with null fields
    const note = { ...testNote3, workspace_id: workspaceId, created_by: userId };
    const noteResult = await db.insert(notesTable)
      .values(note)
      .returning()
      .execute();
    const noteId = noteResult[0].id;

    const result = await getNote(noteId);

    expect(result).not.toBeNull();
    expect(result!.content_md).toEqual('Imported content');
    expect(result!.transcript_text).toBeNull();
    expect(result!.summary_text).toBeNull();
    expect(result!.entities).toBeNull();
  });
});