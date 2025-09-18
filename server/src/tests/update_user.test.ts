import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { resetDB, createDB } from '../helpers';
import { db } from '../db';
import { usersTable } from '../db/schema';
import { type UpdateUserInput } from '../schema';
import { updateUser } from '../handlers/update_user';
import { eq } from 'drizzle-orm';

describe('updateUser', () => {
  beforeEach(createDB);
  afterEach(resetDB);

  let testUserId: number;

  beforeEach(async () => {
    // Create a test user before each test
    const result = await db.insert(usersTable)
      .values({
        email: 'test@example.com',
        display_name: 'Original Name',
        timezone: 'UTC',
        llm_provider: 'openai',
        llm_model: 'gpt-4o-mini'
      })
      .returning()
      .execute();

    testUserId = result[0].id;
  });

  it('should update user display name', async () => {
    const input: UpdateUserInput = {
      id: testUserId,
      display_name: 'Updated Name'
    };

    const result = await updateUser(input);

    expect(result.display_name).toEqual('Updated Name');
    expect(result.email).toEqual('test@example.com');
    expect(result.timezone).toEqual('UTC');
    expect(result.llm_provider).toEqual('openai');
    expect(result.llm_model).toEqual('gpt-4o-mini');
    expect(result.id).toEqual(testUserId);
    expect(result.created_at).toBeInstanceOf(Date);
  });

  it('should update user timezone', async () => {
    const input: UpdateUserInput = {
      id: testUserId,
      timezone: 'America/New_York'
    };

    const result = await updateUser(input);

    expect(result.timezone).toEqual('America/New_York');
    expect(result.display_name).toEqual('Original Name');
    expect(result.email).toEqual('test@example.com');
    expect(result.llm_provider).toEqual('openai');
    expect(result.llm_model).toEqual('gpt-4o-mini');
  });

  it('should update user LLM provider', async () => {
    const input: UpdateUserInput = {
      id: testUserId,
      llm_provider: 'anthropic'
    };

    const result = await updateUser(input);

    expect(result.llm_provider).toEqual('anthropic');
    expect(result.display_name).toEqual('Original Name');
    expect(result.timezone).toEqual('UTC');
    expect(result.llm_model).toEqual('gpt-4o-mini');
  });

  it('should update user LLM model', async () => {
    const input: UpdateUserInput = {
      id: testUserId,
      llm_model: 'claude-3-sonnet'
    };

    const result = await updateUser(input);

    expect(result.llm_model).toEqual('claude-3-sonnet');
    expect(result.display_name).toEqual('Original Name');
    expect(result.timezone).toEqual('UTC');
    expect(result.llm_provider).toEqual('openai');
  });

  it('should update multiple fields at once', async () => {
    const input: UpdateUserInput = {
      id: testUserId,
      display_name: 'New Display Name',
      timezone: 'Europe/London',
      llm_provider: 'google',
      llm_model: 'gemini-pro'
    };

    const result = await updateUser(input);

    expect(result.display_name).toEqual('New Display Name');
    expect(result.timezone).toEqual('Europe/London');
    expect(result.llm_provider).toEqual('google');
    expect(result.llm_model).toEqual('gemini-pro');
    expect(result.email).toEqual('test@example.com');
    expect(result.id).toEqual(testUserId);
  });

  it('should save updated data to database', async () => {
    const input: UpdateUserInput = {
      id: testUserId,
      display_name: 'Database Test Name',
      timezone: 'Asia/Tokyo'
    };

    await updateUser(input);

    // Query the database directly to verify the update
    const users = await db.select()
      .from(usersTable)
      .where(eq(usersTable.id, testUserId))
      .execute();

    expect(users).toHaveLength(1);
    expect(users[0].display_name).toEqual('Database Test Name');
    expect(users[0].timezone).toEqual('Asia/Tokyo');
    expect(users[0].email).toEqual('test@example.com');
    expect(users[0].llm_provider).toEqual('openai');
    expect(users[0].llm_model).toEqual('gpt-4o-mini');
  });

  it('should handle updating only one field without affecting others', async () => {
    // First update with multiple fields
    await updateUser({
      id: testUserId,
      display_name: 'First Update',
      timezone: 'America/Los_Angeles',
      llm_provider: 'anthropic'
    });

    // Then update only one field
    const input: UpdateUserInput = {
      id: testUserId,
      llm_model: 'claude-3-opus'
    };

    const result = await updateUser(input);

    // Verify only the targeted field changed
    expect(result.llm_model).toEqual('claude-3-opus');
    expect(result.display_name).toEqual('First Update');
    expect(result.timezone).toEqual('America/Los_Angeles');
    expect(result.llm_provider).toEqual('anthropic');
  });

  it('should throw error for non-existent user', async () => {
    const input: UpdateUserInput = {
      id: 99999,
      display_name: 'Non-existent User'
    };

    await expect(updateUser(input)).rejects.toThrow(/User with id 99999 not found/);
  });

  it('should handle empty update object', async () => {
    const input: UpdateUserInput = {
      id: testUserId
    };

    const result = await updateUser(input);

    // Should return the user unchanged
    expect(result.display_name).toEqual('Original Name');
    expect(result.timezone).toEqual('UTC');
    expect(result.llm_provider).toEqual('openai');
    expect(result.llm_model).toEqual('gpt-4o-mini');
    expect(result.id).toEqual(testUserId);
  });
});