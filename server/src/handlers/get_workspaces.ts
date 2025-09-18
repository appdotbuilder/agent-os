import { db } from '../db';
import { workspacesTable } from '../db/schema';
import { type Workspace } from '../schema';
import { eq } from 'drizzle-orm';

export async function getWorkspaces(userId: number): Promise<Workspace[]> {
  try {
    // Get all workspaces owned by the user
    const results = await db.select()
      .from(workspacesTable)
      .where(eq(workspacesTable.owner_id, userId))
      .execute();

    // Convert settings from unknown to Record<string, any>
    return results.map(workspace => ({
      ...workspace,
      settings: workspace.settings as Record<string, any>
    }));
  } catch (error) {
    console.error('Failed to get workspaces:', error);
    throw error;
  }
}

export async function getWorkspace(workspaceId: number): Promise<Workspace | null> {
  try {
    // Get a specific workspace by ID
    const results = await db.select()
      .from(workspacesTable)
      .where(eq(workspacesTable.id, workspaceId))
      .execute();

    if (results.length === 0) {
      return null;
    }

    // Convert settings from unknown to Record<string, any>
    const workspace = results[0];
    return {
      ...workspace,
      settings: workspace.settings as Record<string, any>
    };
  } catch (error) {
    console.error('Failed to get workspace:', error);
    throw error;
  }
}