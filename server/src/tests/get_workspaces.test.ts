import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { resetDB, createDB } from '../helpers';
import { db } from '../db';
import { usersTable, workspacesTable } from '../db/schema';
import { getWorkspaces, getWorkspace } from '../handlers/get_workspaces';

describe('get_workspaces', () => {
  beforeEach(createDB);
  afterEach(resetDB);

  describe('getWorkspaces', () => {
    it('should return empty array when user has no workspaces', async () => {
      // Create a user first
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

      const userId = userResult[0].id;
      const workspaces = await getWorkspaces(userId);

      expect(workspaces).toEqual([]);
    });

    it('should return user\'s workspaces when they exist', async () => {
      // Create a user first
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

      const userId = userResult[0].id;

      // Create workspaces for the user
      await db.insert(workspacesTable)
        .values([
          {
            owner_id: userId,
            name: 'Workspace 1',
            settings: { theme: 'dark' }
          },
          {
            owner_id: userId,
            name: 'Workspace 2',
            settings: { theme: 'light' }
          }
        ])
        .execute();

      const workspaces = await getWorkspaces(userId);

      expect(workspaces).toHaveLength(2);
      expect(workspaces[0].name).toEqual('Workspace 1');
      expect(workspaces[0].owner_id).toEqual(userId);
      expect(workspaces[0].settings).toEqual({ theme: 'dark' });
      expect(workspaces[0].id).toBeDefined();
      expect(workspaces[0].created_at).toBeInstanceOf(Date);
      
      expect(workspaces[1].name).toEqual('Workspace 2');
      expect(workspaces[1].owner_id).toEqual(userId);
      expect(workspaces[1].settings).toEqual({ theme: 'light' });
    });

    it('should only return workspaces owned by the specific user', async () => {
      // Create two users
      const user1Result = await db.insert(usersTable)
        .values({
          email: 'user1@example.com',
          display_name: 'User 1',
          timezone: 'UTC',
          llm_provider: 'openai',
          llm_model: 'gpt-4o-mini'
        })
        .returning()
        .execute();

      const user2Result = await db.insert(usersTable)
        .values({
          email: 'user2@example.com',
          display_name: 'User 2',
          timezone: 'UTC',
          llm_provider: 'anthropic',
          llm_model: 'claude-3-sonnet'
        })
        .returning()
        .execute();

      const user1Id = user1Result[0].id;
      const user2Id = user2Result[0].id;

      // Create workspaces for both users
      await db.insert(workspacesTable)
        .values([
          {
            owner_id: user1Id,
            name: 'User 1 Workspace',
            settings: {}
          },
          {
            owner_id: user2Id,
            name: 'User 2 Workspace',
            settings: {}
          }
        ])
        .execute();

      // Get workspaces for user 1
      const user1Workspaces = await getWorkspaces(user1Id);
      expect(user1Workspaces).toHaveLength(1);
      expect(user1Workspaces[0].name).toEqual('User 1 Workspace');
      expect(user1Workspaces[0].owner_id).toEqual(user1Id);

      // Get workspaces for user 2
      const user2Workspaces = await getWorkspaces(user2Id);
      expect(user2Workspaces).toHaveLength(1);
      expect(user2Workspaces[0].name).toEqual('User 2 Workspace');
      expect(user2Workspaces[0].owner_id).toEqual(user2Id);
    });

    it('should return workspaces ordered by creation', async () => {
      // Create a user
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

      const userId = userResult[0].id;

      // Create workspaces with slight delay to ensure different timestamps
      const workspace1Result = await db.insert(workspacesTable)
        .values({
          owner_id: userId,
          name: 'First Workspace',
          settings: {}
        })
        .returning()
        .execute();

      // Small delay to ensure different timestamps
      await new Promise(resolve => setTimeout(resolve, 10));

      const workspace2Result = await db.insert(workspacesTable)
        .values({
          owner_id: userId,
          name: 'Second Workspace',
          settings: {}
        })
        .returning()
        .execute();

      const workspaces = await getWorkspaces(userId);

      expect(workspaces).toHaveLength(2);
      // Verify they are returned in database insertion order
      expect(workspaces[0].id).toEqual(workspace1Result[0].id);
      expect(workspaces[1].id).toEqual(workspace2Result[0].id);
      expect(workspaces[0].created_at <= workspaces[1].created_at).toBe(true);
    });
  });

  describe('getWorkspace', () => {
    it('should return null when workspace does not exist', async () => {
      const workspace = await getWorkspace(999);
      expect(workspace).toBeNull();
    });

    it('should return workspace when it exists', async () => {
      // Create a user first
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

      const userId = userResult[0].id;

      // Create a workspace
      const workspaceResult = await db.insert(workspacesTable)
        .values({
          owner_id: userId,
          name: 'Test Workspace',
          settings: { theme: 'dark', notifications: true }
        })
        .returning()
        .execute();

      const workspaceId = workspaceResult[0].id;
      const workspace = await getWorkspace(workspaceId);

      expect(workspace).not.toBeNull();
      expect(workspace!.id).toEqual(workspaceId);
      expect(workspace!.name).toEqual('Test Workspace');
      expect(workspace!.owner_id).toEqual(userId);
      expect(workspace!.settings).toEqual({ theme: 'dark', notifications: true });
      expect(workspace!.created_at).toBeInstanceOf(Date);
    });

    it('should return correct workspace when multiple exist', async () => {
      // Create a user first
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

      const userId = userResult[0].id;

      // Create multiple workspaces
      const workspacesResult = await db.insert(workspacesTable)
        .values([
          {
            owner_id: userId,
            name: 'Workspace A',
            settings: { type: 'A' }
          },
          {
            owner_id: userId,
            name: 'Workspace B',
            settings: { type: 'B' }
          },
          {
            owner_id: userId,
            name: 'Workspace C',
            settings: { type: 'C' }
          }
        ])
        .returning()
        .execute();

      // Get the middle workspace
      const targetWorkspaceId = workspacesResult[1].id;
      const workspace = await getWorkspace(targetWorkspaceId);

      expect(workspace).not.toBeNull();
      expect(workspace!.id).toEqual(targetWorkspaceId);
      expect(workspace!.name).toEqual('Workspace B');
      expect(workspace!.settings).toEqual({ type: 'B' });
    });

    it('should handle workspaces with different settings structures', async () => {
      // Create a user first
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

      const userId = userResult[0].id;

      // Create workspace with complex settings
      const complexSettings = {
        ui: {
          theme: 'dark',
          sidebar: { collapsed: false, width: 300 }
        },
        integrations: {
          slack: { enabled: true, webhook: 'https://hooks.slack.com/test' },
          calendar: { enabled: false }
        },
        preferences: {
          notifications: ['email', 'push'],
          timezone: 'America/New_York'
        }
      };

      const workspaceResult = await db.insert(workspacesTable)
        .values({
          owner_id: userId,
          name: 'Complex Workspace',
          settings: complexSettings
        })
        .returning()
        .execute();

      const workspace = await getWorkspace(workspaceResult[0].id);

      expect(workspace).not.toBeNull();
      expect(workspace!.name).toEqual('Complex Workspace');
      expect(workspace!.settings).toEqual(complexSettings);
    });
  });
});