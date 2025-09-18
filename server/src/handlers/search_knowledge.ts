import { db } from '../db';
import { notesTable, tasksTable } from '../db/schema';
import { type Note, type Task } from '../schema';
import { eq, and, or, ilike, desc } from 'drizzle-orm';

export interface SearchKnowledgeInput {
    workspace_id: number;
    query: string;
    include_notes?: boolean;
    include_tasks?: boolean;
    limit?: number;
}

export interface SearchKnowledgeOutput {
    notes: Note[];
    tasks: Task[];
    confidence_score: number;
    suggested_followups: string[];
}

export async function searchKnowledge(input: SearchKnowledgeInput): Promise<SearchKnowledgeOutput> {
    const {
        workspace_id,
        query,
        include_notes = true,
        include_tasks = true,
        limit = 10
    } = input;

    try {
        const searchTerms = query.toLowerCase().trim();
        const notes: Note[] = [];
        const tasks: Task[] = [];

        // Search notes if requested
        if (include_notes) {
            let noteResults;

            if (searchTerms) {
                // Search with text query
                noteResults = await db.select()
                    .from(notesTable)
                    .where(
                        and(
                            eq(notesTable.workspace_id, workspace_id),
                            or(
                                ilike(notesTable.title, `%${searchTerms}%`),
                                ilike(notesTable.content_md, `%${searchTerms}%`),
                                ilike(notesTable.transcript_text, `%${searchTerms}%`),
                                ilike(notesTable.summary_text, `%${searchTerms}%`)
                            )
                        )
                    )
                    .orderBy(desc(notesTable.updated_at))
                    .limit(Math.ceil(limit / 2))
                    .execute();
            } else {
                // Return all notes for workspace if no search terms
                noteResults = await db.select()
                    .from(notesTable)
                    .where(eq(notesTable.workspace_id, workspace_id))
                    .orderBy(desc(notesTable.updated_at))
                    .limit(Math.ceil(limit / 2))
                    .execute();
            }
            
            // Convert database results to proper Note types
            const convertedNotes: Note[] = noteResults.map(note => ({
                id: note.id,
                workspace_id: note.workspace_id,
                title: note.title,
                source: note.source,
                content_md: note.content_md,
                transcript_text: note.transcript_text,
                summary_text: note.summary_text,
                entities: note.entities as Record<string, any> | null,
                created_by: note.created_by,
                created_at: note.created_at,
                updated_at: note.updated_at
            }));
            
            notes.push(...convertedNotes);
        }

        // Search tasks if requested
        if (include_tasks) {
            let taskResults;

            if (searchTerms) {
                // Search with text query
                taskResults = await db.select()
                    .from(tasksTable)
                    .where(
                        and(
                            eq(tasksTable.workspace_id, workspace_id),
                            or(
                                ilike(tasksTable.title, `%${searchTerms}%`),
                                ilike(tasksTable.description, `%${searchTerms}%`)
                            )
                        )
                    )
                    .orderBy(desc(tasksTable.updated_at))
                    .limit(Math.ceil(limit / 2))
                    .execute();
            } else {
                // Return all tasks for workspace if no search terms
                taskResults = await db.select()
                    .from(tasksTable)
                    .where(eq(tasksTable.workspace_id, workspace_id))
                    .orderBy(desc(tasksTable.updated_at))
                    .limit(Math.ceil(limit / 2))
                    .execute();
            }
            
            // Convert database results to proper Task types
            const convertedTasks: Task[] = taskResults.map(task => ({
                id: task.id,
                workspace_id: task.workspace_id,
                title: task.title,
                description: task.description,
                status: task.status,
                priority: task.priority,
                due_at: task.due_at,
                assignee_id: task.assignee_id,
                linked_note_id: task.linked_note_id,
                created_at: task.created_at,
                updated_at: task.updated_at
            }));
            
            tasks.push(...convertedTasks);
        }

        // Calculate confidence score based on number of results and search quality
        const totalResults = notes.length + tasks.length;
        const maxPossibleResults = limit;
        const baseConfidence = Math.min(totalResults / maxPossibleResults, 1.0);
        
        // Boost confidence if we have exact matches in titles
        const hasExactTitleMatch = [
            ...notes.map(n => n.title.toLowerCase()),
            ...tasks.map(t => t.title.toLowerCase())
        ].some(title => title.includes(searchTerms));
        
        const confidence_score = hasExactTitleMatch 
            ? Math.min(baseConfidence * 1.2, 1.0) 
            : baseConfidence;

        // Generate suggested follow-ups based on results
        const suggested_followups: string[] = [];
        
        if (notes.length > 0) {
            const noteSources = [...new Set(notes.map(n => n.source))];
            if (noteSources.length > 1) {
                suggested_followups.push(`Show only ${noteSources[0]} notes`);
            }
        }
        
        if (tasks.length > 0) {
            const taskStatuses = [...new Set(tasks.map(t => t.status))];
            const taskPriorities = [...new Set(tasks.map(t => t.priority))];
            
            if (taskStatuses.includes('todo')) {
                suggested_followups.push('Show only pending tasks');
            }
            if (taskPriorities.includes('high')) {
                suggested_followups.push('Show only high priority items');
            }
        }
        
        if (totalResults === 0) {
            suggested_followups.push('Try a broader search term', 'Check spelling or use synonyms');
        } else if (totalResults >= limit) {
            suggested_followups.push('Refine search with more specific terms');
        }

        return {
            notes: notes.slice(0, limit),
            tasks: tasks.slice(0, limit),
            confidence_score: Math.round(confidence_score * 100) / 100, // Round to 2 decimal places
            suggested_followups: suggested_followups.slice(0, 3) // Limit to 3 suggestions
        };
    } catch (error) {
        console.error('Knowledge search failed:', error);
        throw error;
    }
}