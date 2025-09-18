import { type GetNotesInput, type Note } from '../schema';

export async function getNotes(input: GetNotesInput): Promise<Note[]> {
    // This is a placeholder declaration! Real code should be implemented here.
    // The goal of this handler is fetching notes from a workspace with optional
    // filtering by source type and pagination support.
    return Promise.resolve([]);
}

export async function getNote(noteId: number): Promise<Note | null> {
    // This is a placeholder declaration! Real code should be implemented here.
    // The goal of this handler is fetching a specific note by ID from the database.
    return Promise.resolve(null);
}