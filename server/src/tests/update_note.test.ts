import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { resetDB, createDB } from '../helpers';
import { db } from '../db';
import { usersTable, workspacesTable, notesTable } from '../db/schema';
import { type UpdateNoteInput } from '../schema';
import { updateNote } from '../handlers/update_note';
import { eq } from 'drizzle-orm';

describe('updateNote', () => {
  beforeEach(createDB);
  afterEach(resetDB);

  let testUserId: number;
  let testWorkspaceId: number;
  let testNoteId: number;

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
    testUserId = userResult[0].id;

    // Create test workspace
    const workspaceResult = await db.insert(workspacesTable)
      .values({
        owner_id: testUserId,
        name: 'Test Workspace',
        settings: {}
      })
      .returning()
      .execute();
    testWorkspaceId = workspaceResult[0].id;

    // Create test note
    const noteResult = await db.insert(notesTable)
      .values({
        workspace_id: testWorkspaceId,
        title: 'Original Title',
        source: 'manual',
        content_md: '# Original Content',
        transcript_text: 'Original transcript',
        summary_text: 'Original summary',
        entities: { people: ['John', 'Jane'], topics: ['meeting'] },
        created_by: testUserId
      })
      .returning()
      .execute();
    testNoteId = noteResult[0].id;
  });

  it('should update note title', async () => {
    const input: UpdateNoteInput = {
      id: testNoteId,
      title: 'Updated Title'
    };

    const result = await updateNote(input);

    expect(result.id).toEqual(testNoteId);
    expect(result.title).toEqual('Updated Title');
    expect(result.content_md).toEqual('# Original Content'); // Should remain unchanged
    expect(result.transcript_text).toEqual('Original transcript');
    expect(result.summary_text).toEqual('Original summary');
    expect(result.entities).toEqual({ people: ['John', 'Jane'], topics: ['meeting'] });
    expect(result.updated_at).toBeInstanceOf(Date);
  });

  it('should update note content markdown', async () => {
    const input: UpdateNoteInput = {
      id: testNoteId,
      content_md: '# Updated Content\n\nThis is the updated content.'
    };

    const result = await updateNote(input);

    expect(result.content_md).toEqual('# Updated Content\n\nThis is the updated content.');
    expect(result.title).toEqual('Original Title'); // Should remain unchanged
    expect(result.updated_at).toBeInstanceOf(Date);
  });

  it('should update transcript text', async () => {
    const input: UpdateNoteInput = {
      id: testNoteId,
      transcript_text: 'Updated transcript text with new content'
    };

    const result = await updateNote(input);

    expect(result.transcript_text).toEqual('Updated transcript text with new content');
    expect(result.title).toEqual('Original Title'); // Should remain unchanged
    expect(result.updated_at).toBeInstanceOf(Date);
  });

  it('should update summary text', async () => {
    const input: UpdateNoteInput = {
      id: testNoteId,
      summary_text: 'Updated summary with key points'
    };

    const result = await updateNote(input);

    expect(result.summary_text).toEqual('Updated summary with key points');
    expect(result.title).toEqual('Original Title'); // Should remain unchanged
    expect(result.updated_at).toBeInstanceOf(Date);
  });

  it('should update entities', async () => {
    const newEntities = { 
      people: ['Alice', 'Bob', 'Charlie'], 
      topics: ['project', 'deadline'],
      locations: ['Office', 'Conference Room A']
    };
    
    const input: UpdateNoteInput = {
      id: testNoteId,
      entities: newEntities
    };

    const result = await updateNote(input);

    expect(result.entities).toEqual(newEntities);
    expect(result.title).toEqual('Original Title'); // Should remain unchanged
    expect(result.updated_at).toBeInstanceOf(Date);
  });

  it('should update multiple fields at once', async () => {
    const input: UpdateNoteInput = {
      id: testNoteId,
      title: 'Multi-Update Title',
      content_md: '# Multi-Update Content',
      summary_text: 'Multi-update summary',
      entities: { tags: ['important', 'urgent'] }
    };

    const result = await updateNote(input);

    expect(result.title).toEqual('Multi-Update Title');
    expect(result.content_md).toEqual('# Multi-Update Content');
    expect(result.summary_text).toEqual('Multi-update summary');
    expect(result.entities).toEqual({ tags: ['important', 'urgent'] });
    expect(result.transcript_text).toEqual('Original transcript'); // Should remain unchanged
    expect(result.updated_at).toBeInstanceOf(Date);
  });

  it('should set fields to null when explicitly provided', async () => {
    const input: UpdateNoteInput = {
      id: testNoteId,
      content_md: null,
      summary_text: null,
      entities: null
    };

    const result = await updateNote(input);

    expect(result.content_md).toBeNull();
    expect(result.summary_text).toBeNull();
    expect(result.entities).toBeNull();
    expect(result.title).toEqual('Original Title'); // Should remain unchanged
    expect(result.transcript_text).toEqual('Original transcript'); // Should remain unchanged
  });

  it('should save updated note to database', async () => {
    const input: UpdateNoteInput = {
      id: testNoteId,
      title: 'Database Test Title',
      content_md: '# Database Test Content'
    };

    await updateNote(input);

    // Query database to verify changes were persisted
    const notes = await db.select()
      .from(notesTable)
      .where(eq(notesTable.id, testNoteId))
      .execute();

    expect(notes).toHaveLength(1);
    expect(notes[0].title).toEqual('Database Test Title');
    expect(notes[0].content_md).toEqual('# Database Test Content');
    expect(notes[0].updated_at).toBeInstanceOf(Date);
  });

  it('should throw error when note does not exist', async () => {
    const input: UpdateNoteInput = {
      id: 99999, // Non-existent ID
      title: 'Non-existent Note'
    };

    await expect(updateNote(input)).rejects.toThrow(/Note with id 99999 not found/i);
  });

  it('should preserve original created_at timestamp', async () => {
    const input: UpdateNoteInput = {
      id: testNoteId,
      title: 'Updated Title for Timestamp Test'
    };

    // Get original created_at
    const originalNote = await db.select()
      .from(notesTable)
      .where(eq(notesTable.id, testNoteId))
      .execute();
    const originalCreatedAt = originalNote[0].created_at;

    const result = await updateNote(input);

    expect(result.created_at).toEqual(originalCreatedAt);
    expect(result.updated_at).toBeInstanceOf(Date);
    expect(result.updated_at.getTime()).toBeGreaterThan(originalCreatedAt.getTime());
  });

  it('should handle empty entities object', async () => {
    const input: UpdateNoteInput = {
      id: testNoteId,
      entities: {}
    };

    const result = await updateNote(input);

    expect(result.entities).toEqual({});
    expect(result.updated_at).toBeInstanceOf(Date);
  });

  it('should update only provided fields and leave others unchanged', async () => {
    const input: UpdateNoteInput = {
      id: testNoteId,
      summary_text: 'Only summary updated'
      // No other fields provided
    };

    const result = await updateNote(input);

    expect(result.summary_text).toEqual('Only summary updated');
    // All other fields should remain as original
    expect(result.title).toEqual('Original Title');
    expect(result.content_md).toEqual('# Original Content');
    expect(result.transcript_text).toEqual('Original transcript');
    expect(result.entities).toEqual({ people: ['John', 'Jane'], topics: ['meeting'] });
    expect(result.workspace_id).toEqual(testWorkspaceId);
    expect(result.source).toEqual('manual');
    expect(result.created_by).toEqual(testUserId);
  });
});