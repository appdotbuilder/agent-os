import { db } from '../db';
import { agentEventsTable } from '../db/schema';
import { type GetAgentEventsInput, type AgentEvent } from '../schema';
import { eq, and, desc, type SQL } from 'drizzle-orm';

export async function getAgentEvents(input: GetAgentEventsInput): Promise<AgentEvent[]> {
  try {
    // Build conditions array for filtering
    const conditions: SQL<unknown>[] = [];

    // Always filter by workspace_id
    conditions.push(eq(agentEventsTable.workspace_id, input.workspace_id));

    // Optional status filter
    if (input.status) {
      conditions.push(eq(agentEventsTable.status, input.status));
    }

    // Build base query
    const baseQuery = db.select()
      .from(agentEventsTable)
      .where(conditions.length === 1 ? conditions[0] : and(...conditions))
      .orderBy(desc(agentEventsTable.created_at));

    // Apply pagination by creating a new query with limit/offset
    const paginatedQuery = input.limit !== undefined || input.offset !== undefined
      ? baseQuery.limit(input.limit ?? 1000).offset(input.offset ?? 0)
      : baseQuery;

    const results = await paginatedQuery.execute();

    // Cast JSON fields to proper types
    return results.map(result => ({
      ...result,
      input: result.input as Record<string, any>,
      output: result.output as Record<string, any> | null
    }));
  } catch (error) {
    console.error('Failed to fetch agent events:', error);
    throw error;
  }
}

export async function getAgentEvent(eventId: number): Promise<AgentEvent | null> {
  try {
    const results = await db.select()
      .from(agentEventsTable)
      .where(eq(agentEventsTable.id, eventId))
      .limit(1)
      .execute();

    if (results.length === 0) {
      return null;
    }

    const result = results[0];
    return {
      ...result,
      input: result.input as Record<string, any>,
      output: result.output as Record<string, any> | null
    };
  } catch (error) {
    console.error('Failed to fetch agent event:', error);
    throw error;
  }
}