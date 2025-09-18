import { db } from '../db';
import { notesTable } from '../db/schema';
import { type GetNotesInput, type Note } from '../schema';
import { eq, and, desc } from 'drizzle-orm';

export async function getNotes(input: GetNotesInput): Promise<Note[]> {
  try {
    // Build conditions
    const conditions = [];
    conditions.push(eq(notesTable.workspace_id, input.workspace_id));

    if (input.source) {
      conditions.push(eq(notesTable.source, input.source));
    }

    // Build the complete query in one chain
    const queryBuilder = db.select().from(notesTable)
      .where(conditions.length === 1 ? conditions[0] : and(...conditions))
      .orderBy(desc(notesTable.created_at));

    // Apply pagination conditionally
    let finalQuery;
    if (input.limit !== undefined && input.offset !== undefined) {
      finalQuery = queryBuilder.limit(input.limit).offset(input.offset);
    } else if (input.limit !== undefined) {
      finalQuery = queryBuilder.limit(input.limit);
    } else if (input.offset !== undefined) {
      finalQuery = queryBuilder.offset(input.offset);
    } else {
      finalQuery = queryBuilder;
    }

    const results = await finalQuery.execute();

    // Transform the results to match our expected Note type
    return results.map(note => ({
      ...note,
      entities: note.entities as Record<string, any> | null
    }));
  } catch (error) {
    console.error('Getting notes failed:', error);
    throw error;
  }
}

export async function getNote(noteId: number): Promise<Note | null> {
  try {
    const results = await db.select()
      .from(notesTable)
      .where(eq(notesTable.id, noteId))
      .execute();

    if (results.length === 0) {
      return null;
    }

    const note = results[0];
    return {
      ...note,
      entities: note.entities as Record<string, any> | null
    };
  } catch (error) {
    console.error('Getting note failed:', error);
    throw error;
  }
}