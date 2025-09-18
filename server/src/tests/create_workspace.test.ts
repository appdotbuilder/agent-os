import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { resetDB, createDB } from '../helpers';
import { db } from '../db';
import { workspacesTable, usersTable } from '../db/schema';
import { type CreateWorkspaceInput } from '../schema';
import { createWorkspace } from '../handlers/create_workspace';
import { eq } from 'drizzle-orm';

describe('createWorkspace', () => {
  let testUser: { id: number };

  beforeEach(async () => {
    await createDB();
    
    // Create a test user first (required for foreign key constraint)
    const userResult = await db.insert(usersTable)
      .values({
        email: 'testuser@example.com',
        display_name: 'Test User',
        timezone: 'UTC',
        llm_provider: 'openai',
        llm_model: 'gpt-4o-mini'
      })
      .returning()
      .execute();
    
    testUser = userResult[0];
  });

  afterEach(resetDB);

  it('should create a workspace with default settings', async () => {
    const testInput: CreateWorkspaceInput = {
      owner_id: testUser.id,
      name: 'Test Workspace'
    };

    const result = await createWorkspace(testInput);

    // Basic field validation
    expect(result.id).toBeDefined();
    expect(result.owner_id).toEqual(testUser.id);
    expect(result.name).toEqual('Test Workspace');
    expect(result.settings).toEqual({});
    expect(result.created_at).toBeInstanceOf(Date);
  });

  it('should create a workspace with custom settings', async () => {
    const customSettings = {
      privacy: 'private',
      notifications: true,
      theme: 'dark'
    };

    const testInput: CreateWorkspaceInput = {
      owner_id: testUser.id,
      name: 'Custom Workspace',
      settings: customSettings
    };

    const result = await createWorkspace(testInput);

    expect(result.name).toEqual('Custom Workspace');
    expect(result.settings).toEqual(customSettings);
    expect(result.owner_id).toEqual(testUser.id);
  });

  it('should save workspace to database', async () => {
    const testInput: CreateWorkspaceInput = {
      owner_id: testUser.id,
      name: 'Database Test Workspace',
      settings: { test: 'value' }
    };

    const result = await createWorkspace(testInput);

    // Query database to verify workspace was saved
    const workspaces = await db.select()
      .from(workspacesTable)
      .where(eq(workspacesTable.id, result.id))
      .execute();

    expect(workspaces).toHaveLength(1);
    expect(workspaces[0].name).toEqual('Database Test Workspace');
    expect(workspaces[0].owner_id).toEqual(testUser.id);
    expect(workspaces[0].settings).toEqual({ test: 'value' });
    expect(workspaces[0].created_at).toBeInstanceOf(Date);
  });

  it('should handle missing settings gracefully', async () => {
    const testInput: CreateWorkspaceInput = {
      owner_id: testUser.id,
      name: 'Minimal Workspace'
      // settings field omitted
    };

    const result = await createWorkspace(testInput);

    expect(result.settings).toEqual({});
    expect(result.name).toEqual('Minimal Workspace');
  });

  it('should fail with invalid owner_id', async () => {
    const testInput: CreateWorkspaceInput = {
      owner_id: 99999, // Non-existent user ID
      name: 'Invalid Owner Workspace'
    };

    // Should throw error due to foreign key constraint violation
    await expect(createWorkspace(testInput)).rejects.toThrow(/violates foreign key constraint|FOREIGN KEY/i);
  });

  it('should create multiple workspaces for same owner', async () => {
    const workspace1Input: CreateWorkspaceInput = {
      owner_id: testUser.id,
      name: 'First Workspace',
      settings: { priority: 1 }
    };

    const workspace2Input: CreateWorkspaceInput = {
      owner_id: testUser.id,
      name: 'Second Workspace',
      settings: { priority: 2 }
    };

    const result1 = await createWorkspace(workspace1Input);
    const result2 = await createWorkspace(workspace2Input);

    // Both should be created successfully with different IDs
    expect(result1.id).not.toEqual(result2.id);
    expect(result1.owner_id).toEqual(testUser.id);
    expect(result2.owner_id).toEqual(testUser.id);
    expect(result1.name).toEqual('First Workspace');
    expect(result2.name).toEqual('Second Workspace');

    // Verify both exist in database
    const allWorkspaces = await db.select()
      .from(workspacesTable)
      .where(eq(workspacesTable.owner_id, testUser.id))
      .execute();

    expect(allWorkspaces).toHaveLength(2);
  });
});