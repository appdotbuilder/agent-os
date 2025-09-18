import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { resetDB, createDB } from '../helpers';
import { db } from '../db';
import { usersTable, workspacesTable, notesTable } from '../db/schema';
import { type FinalizeMeetingInput } from '../schema';
import { finalizeMeeting } from '../handlers/finalize_meeting';
import { eq } from 'drizzle-orm';

// Test data setup
const createTestUser = async () => {
  const result = await db.insert(usersTable)
    .values({
      email: 'test@example.com',
      display_name: 'Test User',
      timezone: 'UTC',
      llm_provider: 'openai',
      llm_model: 'gpt-4o-mini'
    })
    .returning()
    .execute();
  return result[0];
};

const createTestWorkspace = async (ownerId: number) => {
  const result = await db.insert(workspacesTable)
    .values({
      owner_id: ownerId,
      name: 'Test Workspace',
      settings: {}
    })
    .returning()
    .execute();
  return result[0];
};

// Sample meeting transcript with various content
const sampleTranscript = `Good morning everyone. John Smith and Sarah Johnson are joining us today for the quarterly review. We discussed the project timeline and decided to move the deadline to March 15, 2024. There's an important risk regarding the budget overrun that we need to address urgently. Sarah agreed to follow up with the finance team by tomorrow. We also need to complete the code review by end of week. The team concluded that we should prepare a detailed report for the next meeting.`;

describe('finalizeMeeting', () => {
  beforeEach(createDB);
  afterEach(resetDB);

  it('should create a meeting note with processed content', async () => {
    // Setup test data
    const user = await createTestUser();
    const workspace = await createTestWorkspace(user.id);

    const testInput: FinalizeMeetingInput = {
      workspace_id: workspace.id,
      transcript: sampleTranscript,
      title: 'Quarterly Review Meeting',
      created_by: user.id
    };

    // Execute handler
    const result = await finalizeMeeting(testInput);

    // Validate return structure
    expect(result.note_id).toBeTypeOf('number');
    expect(result.note_id).toBeGreaterThan(0);
    expect(result.summary).toBeTypeOf('string');
    expect(result.summary.length).toBeGreaterThan(0);
    expect(result.entities).toBeTypeOf('object');
    expect(result.suggested_tasks).toBeInstanceOf(Array);

    // Validate entities structure
    expect(result.entities['decisions']).toBeInstanceOf(Array);
    expect(result.entities['risks']).toBeInstanceOf(Array);
    expect(result.entities['people']).toBeInstanceOf(Array);
    expect(result.entities['dates']).toBeInstanceOf(Array);
  });

  it('should save note to database correctly', async () => {
    // Setup test data
    const user = await createTestUser();
    const workspace = await createTestWorkspace(user.id);

    const testInput: FinalizeMeetingInput = {
      workspace_id: workspace.id,
      transcript: sampleTranscript,
      title: 'Test Meeting',
      created_by: user.id
    };

    // Execute handler
    const result = await finalizeMeeting(testInput);

    // Verify note was created in database
    const savedNotes = await db.select()
      .from(notesTable)
      .where(eq(notesTable.id, result.note_id))
      .execute();

    expect(savedNotes).toHaveLength(1);
    const savedNote = savedNotes[0];

    expect(savedNote.workspace_id).toEqual(workspace.id);
    expect(savedNote.title).toEqual('Test Meeting');
    expect(savedNote.source).toEqual('meeting');
    expect(savedNote.transcript_text).toEqual(sampleTranscript);
    expect(savedNote.summary_text).toBeTypeOf('string');
    expect(savedNote.summary_text).toEqual(result.summary);
    expect(savedNote.entities).toEqual(result.entities);
    expect(savedNote.created_by).toEqual(user.id);
    expect(savedNote.created_at).toBeInstanceOf(Date);
    expect(savedNote.updated_at).toBeInstanceOf(Date);
  });

  it('should extract people entities correctly', async () => {
    // Setup test data
    const user = await createTestUser();
    const workspace = await createTestWorkspace(user.id);

    const transcriptWithPeople = 'Meeting with John Smith, Sarah Johnson, and Mike Davis to discuss the project.';
    
    const testInput: FinalizeMeetingInput = {
      workspace_id: workspace.id,
      transcript: transcriptWithPeople,
      title: 'Team Meeting',
      created_by: user.id
    };

    const result = await finalizeMeeting(testInput);

    expect(result.entities['people']).toBeInstanceOf(Array);
    expect(result.entities['people'].length).toBeGreaterThan(0);
    expect(result.entities['people']).toContain('John Smith');
    expect(result.entities['people']).toContain('Sarah Johnson');
    expect(result.entities['people']).toContain('Mike Davis');
  });

  it('should extract decision entities correctly', async () => {
    // Setup test data
    const user = await createTestUser();
    const workspace = await createTestWorkspace(user.id);

    const transcriptWithDecisions = 'We decided to proceed with option A. The team agreed to the new timeline. Management approved the budget increase.';
    
    const testInput: FinalizeMeetingInput = {
      workspace_id: workspace.id,
      transcript: transcriptWithDecisions,
      title: 'Decision Meeting',
      created_by: user.id
    };

    const result = await finalizeMeeting(testInput);

    expect(result.entities['decisions']).toBeInstanceOf(Array);
    expect(result.entities['decisions'].length).toBeGreaterThan(0);
    expect(result.entities['decisions'].some((decision: string) => 
      decision.toLowerCase().includes('decided')
    )).toBe(true);
  });

  it('should extract risk entities correctly', async () => {
    // Setup test data
    const user = await createTestUser();
    const workspace = await createTestWorkspace(user.id);

    const transcriptWithRisks = 'There is a risk of budget overrun. We have concerns about the timeline. The main issue is resource availability.';
    
    const testInput: FinalizeMeetingInput = {
      workspace_id: workspace.id,
      transcript: transcriptWithRisks,
      title: 'Risk Assessment',
      created_by: user.id
    };

    const result = await finalizeMeeting(testInput);

    expect(result.entities['risks']).toBeInstanceOf(Array);
    expect(result.entities['risks'].length).toBeGreaterThan(0);
    expect(result.entities['risks'].some((risk: string) => 
      risk.toLowerCase().includes('risk') || 
      risk.toLowerCase().includes('concern') || 
      risk.toLowerCase().includes('issue')
    )).toBe(true);
  });

  it('should suggest tasks with appropriate priorities', async () => {
    // Setup test data
    const user = await createTestUser();
    const workspace = await createTestWorkspace(user.id);

    const transcriptWithTasks = 'We need to complete the urgent code review immediately. Sarah should follow up with the client when possible. Please prepare the presentation for tomorrow.';
    
    const testInput: FinalizeMeetingInput = {
      workspace_id: workspace.id,
      transcript: transcriptWithTasks,
      title: 'Action Items Meeting',
      created_by: user.id
    };

    const result = await finalizeMeeting(testInput);

    expect(result.suggested_tasks).toBeInstanceOf(Array);
    expect(result.suggested_tasks.length).toBeGreaterThan(0);

    // Check task structure
    result.suggested_tasks.forEach(task => {
      expect(task).toHaveProperty('title');
      expect(task).toHaveProperty('priority');
      expect(task).toHaveProperty('due_at');
      expect(task.title).toBeTypeOf('string');
      expect(['low', 'med', 'high']).toContain(task.priority);
      expect(task.due_at === null || task.due_at instanceof Date).toBe(true);
    });

    // Check for priority assignment
    const hasHighPriority = result.suggested_tasks.some(task => task.priority === 'high');
    expect(hasHighPriority).toBe(true); // 'urgent' and 'immediately' should create high priority
  });

  it('should handle empty transcript gracefully', async () => {
    // Setup test data
    const user = await createTestUser();
    const workspace = await createTestWorkspace(user.id);

    const testInput: FinalizeMeetingInput = {
      workspace_id: workspace.id,
      transcript: '',
      title: 'Empty Meeting',
      created_by: user.id
    };

    const result = await finalizeMeeting(testInput);

    expect(result.note_id).toBeGreaterThan(0);
    expect(result.summary).toBeTypeOf('string');
    expect(result.entities).toBeTypeOf('object');
    expect(result.suggested_tasks).toBeInstanceOf(Array);
    
    // Should have empty or minimal entities
    expect(result.entities['people']).toBeInstanceOf(Array);
    expect(result.entities['decisions']).toBeInstanceOf(Array);
    expect(result.entities['risks']).toBeInstanceOf(Array);
    expect(result.entities['dates']).toBeInstanceOf(Array);
  });

  it('should handle very long transcript by limiting extracted data', async () => {
    // Setup test data
    const user = await createTestUser();
    const workspace = await createTestWorkspace(user.id);

    // Create a long transcript with many potential entities
    const longTranscript = Array(20).fill(
      'John Smith decided something important. Sarah Johnson has concerns about risks. We need to follow up urgently.'
    ).join(' ');

    const testInput: FinalizeMeetingInput = {
      workspace_id: workspace.id,
      transcript: longTranscript,
      title: 'Long Meeting',
      created_by: user.id
    };

    const result = await finalizeMeeting(testInput);

    // Verify limits are applied
    expect(result.entities['people'].length).toBeLessThanOrEqual(10);
    expect(result.entities['decisions'].length).toBeLessThanOrEqual(5);
    expect(result.entities['risks'].length).toBeLessThanOrEqual(5);
    expect(result.suggested_tasks.length).toBeLessThanOrEqual(5);
  });

  it('should extract due dates from task descriptions', async () => {
    // Setup test data
    const user = await createTestUser();
    const workspace = await createTestWorkspace(user.id);

    const transcriptWithDates = 'We need to complete this today. Sarah should follow up tomorrow. Please finish the report by end of week. Review this next week.';
    
    const testInput: FinalizeMeetingInput = {
      workspace_id: workspace.id,
      transcript: transcriptWithDates,
      title: 'Date Planning Meeting',
      created_by: user.id
    };

    const result = await finalizeMeeting(testInput);

    expect(result.suggested_tasks.length).toBeGreaterThan(0);

    // Check that some tasks have due dates
    const tasksWithDueDates = result.suggested_tasks.filter(task => task.due_at !== null);
    expect(tasksWithDueDates.length).toBeGreaterThan(0);

    // Verify due dates are reasonable (within next 30 days)
    const thirtyDaysFromNow = new Date();
    thirtyDaysFromNow.setDate(thirtyDaysFromNow.getDate() + 30);
    
    tasksWithDueDates.forEach(task => {
      expect(task.due_at!.getTime()).toBeLessThanOrEqual(thirtyDaysFromNow.getTime());
    });
  });
});