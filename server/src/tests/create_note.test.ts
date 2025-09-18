import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { resetDB, createDB } from '../helpers';
import { db } from '../db';
import { usersTable, workspacesTable, notesTable } from '../db/schema';
import { type CreateNoteInput } from '../schema';
import { createNote } from '../handlers/create_note';
import { eq } from 'drizzle-orm';

// Test data - create prerequisite records first
let testUser: { id: number };
let testWorkspace: { id: number };

const testInput: CreateNoteInput = {
  workspace_id: 0, // Will be set after workspace creation
  title: 'Test Meeting Notes',
  source: 'meeting',
  content_md: '# Meeting Summary\n\nDiscussed project timeline and deliverables.',
  transcript_text: 'We discussed the project timeline and key deliverables for Q4.',
  summary_text: 'Q4 project planning meeting with timeline discussion.',
  entities: { 
    people: ['John Doe', 'Jane Smith'], 
    topics: ['timeline', 'deliverables'],
    dates: ['2024-Q4']
  },
  created_by: 0 // Will be set after user creation
};

describe('createNote', () => {
  beforeEach(async () => {
    await createDB();
    
    // Create test user first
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
    testUser = userResult[0];

    // Create test workspace
    const workspaceResult = await db.insert(workspacesTable)
      .values({
        owner_id: testUser.id,
        name: 'Test Workspace',
        settings: { theme: 'light' }
      })
      .returning()
      .execute();
    testWorkspace = workspaceResult[0];

    // Update test input with actual IDs
    testInput.workspace_id = testWorkspace.id;
    testInput.created_by = testUser.id;
  });

  afterEach(resetDB);

  it('should create a note with full content', async () => {
    const result = await createNote(testInput);

    // Verify all fields are correctly set
    expect(result.workspace_id).toEqual(testWorkspace.id);
    expect(result.title).toEqual('Test Meeting Notes');
    expect(result.source).toEqual('meeting');
    expect(result.content_md).toEqual('# Meeting Summary\n\nDiscussed project timeline and deliverables.');
    expect(result.transcript_text).toEqual('We discussed the project timeline and key deliverables for Q4.');
    expect(result.summary_text).toEqual('Q4 project planning meeting with timeline discussion.');
    expect(result.entities).toEqual({
      people: ['John Doe', 'Jane Smith'],
      topics: ['timeline', 'deliverables'],
      dates: ['2024-Q4']
    });
    expect(result.created_by).toEqual(testUser.id);
    expect(result.id).toBeDefined();
    expect(result.created_at).toBeInstanceOf(Date);
    expect(result.updated_at).toBeInstanceOf(Date);
  });

  it('should save note to database', async () => {
    const result = await createNote(testInput);

    // Verify note was saved to database
    const notes = await db.select()
      .from(notesTable)
      .where(eq(notesTable.id, result.id))
      .execute();

    expect(notes).toHaveLength(1);
    expect(notes[0].title).toEqual('Test Meeting Notes');
    expect(notes[0].source).toEqual('meeting');
    expect(notes[0].workspace_id).toEqual(testWorkspace.id);
    expect(notes[0].created_by).toEqual(testUser.id);
    expect(notes[0].created_at).toBeInstanceOf(Date);
    expect(notes[0].updated_at).toBeInstanceOf(Date);
  });

  it('should create manual note with minimal content', async () => {
    const manualInput: CreateNoteInput = {
      workspace_id: testWorkspace.id,
      title: 'Quick Note',
      source: 'manual',
      content_md: 'Just a quick reminder.',
      transcript_text: null,
      summary_text: null,
      entities: null,
      created_by: testUser.id
    };

    const result = await createNote(manualInput);

    expect(result.title).toEqual('Quick Note');
    expect(result.source).toEqual('manual');
    expect(result.content_md).toEqual('Just a quick reminder.');
    expect(result.transcript_text).toBeNull();
    expect(result.summary_text).toBeNull();
    expect(result.entities).toBeNull();
  });

  it('should create imported note with entities', async () => {
    const importInput: CreateNoteInput = {
      workspace_id: testWorkspace.id,
      title: 'Imported Research Notes',
      source: 'import',
      content_md: '# Research Findings\n\nKey insights from external sources.',
      transcript_text: null,
      summary_text: 'Summary of imported research data.',
      entities: {
        sources: ['Research Paper A', 'Blog Post B'],
        keywords: ['machine learning', 'data analysis'],
        confidence: 0.85
      },
      created_by: testUser.id
    };

    const result = await createNote(importInput);

    expect(result.source).toEqual('import');
    expect(result.entities).toEqual({
      sources: ['Research Paper A', 'Blog Post B'],
      keywords: ['machine learning', 'data analysis'],
      confidence: 0.85
    });
  });

  it('should handle notes with complex JSON entities', async () => {
    const complexInput: CreateNoteInput = {
      workspace_id: testWorkspace.id,
      title: 'Complex Meeting',
      source: 'meeting',
      content_md: '# Strategic Planning Session',
      transcript_text: null,
      summary_text: null,
      entities: {
        participants: [
          { name: 'Alice', role: 'PM' },
          { name: 'Bob', role: 'Developer' }
        ],
        action_items: [
          { task: 'Review docs', assignee: 'Alice', due: '2024-12-31' },
          { task: 'Update code', assignee: 'Bob', due: '2024-12-15' }
        ],
        metadata: {
          duration: 60,
          location: 'Conference Room A',
          recording_id: 'rec_12345'
        }
      },
      created_by: testUser.id
    };

    const result = await createNote(complexInput);

    expect(result.entities).toEqual(complexInput.entities);
    
    // Verify complex JSON structure is preserved in database
    const savedNote = await db.select()
      .from(notesTable)
      .where(eq(notesTable.id, result.id))
      .execute();

    expect(savedNote[0].entities).toEqual(complexInput.entities);
  });

  it('should create note with all nullable fields as null', async () => {
    const minimalInput: CreateNoteInput = {
      workspace_id: testWorkspace.id,
      title: 'Minimal Note',
      source: 'manual',
      content_md: null,
      transcript_text: null,
      summary_text: null,
      entities: null,
      created_by: testUser.id
    };

    const result = await createNote(minimalInput);

    expect(result.title).toEqual('Minimal Note');
    expect(result.content_md).toBeNull();
    expect(result.transcript_text).toBeNull();
    expect(result.summary_text).toBeNull();
    expect(result.entities).toBeNull();
  });

  it('should fail when workspace does not exist', async () => {
    const invalidInput: CreateNoteInput = {
      ...testInput,
      workspace_id: 99999 // Non-existent workspace
    };

    await expect(createNote(invalidInput)).rejects.toThrow(/violates foreign key constraint/i);
  });

  it('should fail when created_by user does not exist', async () => {
    const invalidInput: CreateNoteInput = {
      ...testInput,
      created_by: 99999 // Non-existent user
    };

    await expect(createNote(invalidInput)).rejects.toThrow(/violates foreign key constraint/i);
  });
});