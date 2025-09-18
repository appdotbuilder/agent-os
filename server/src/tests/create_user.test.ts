import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { resetDB, createDB } from '../helpers';
import { db } from '../db';
import { usersTable } from '../db/schema';
import { type CreateUserInput } from '../schema';
import { createUser } from '../handlers/create_user';
import { eq } from 'drizzle-orm';

// Test input with all required fields
const testInput: CreateUserInput = {
  email: 'test@example.com',
  display_name: 'Test User',
  timezone: 'America/New_York',
  llm_provider: 'openai',
  llm_model: 'gpt-4'
};

describe('createUser', () => {
  beforeEach(createDB);
  afterEach(resetDB);

  it('should create a user with all provided fields', async () => {
    const result = await createUser(testInput);

    // Validate all returned fields
    expect(result.email).toEqual('test@example.com');
    expect(result.display_name).toEqual('Test User');
    expect(result.timezone).toEqual('America/New_York');
    expect(result.llm_provider).toEqual('openai');
    expect(result.llm_model).toEqual('gpt-4');
    expect(result.id).toBeDefined();
    expect(result.id).toBeGreaterThan(0);
    expect(result.created_at).toBeInstanceOf(Date);
  });

  it('should save user to database', async () => {
    const result = await createUser(testInput);

    // Query database to verify user was saved
    const users = await db.select()
      .from(usersTable)
      .where(eq(usersTable.id, result.id))
      .execute();

    expect(users).toHaveLength(1);
    expect(users[0].email).toEqual('test@example.com');
    expect(users[0].display_name).toEqual('Test User');
    expect(users[0].timezone).toEqual('America/New_York');
    expect(users[0].llm_provider).toEqual('openai');
    expect(users[0].llm_model).toEqual('gpt-4');
    expect(users[0].created_at).toBeInstanceOf(Date);
  });

  it('should create user with different LLM providers', async () => {
    const anthropicInput: CreateUserInput = {
      email: 'anthropic@example.com',
      display_name: 'Anthropic User',
      timezone: 'UTC',
      llm_provider: 'anthropic',
      llm_model: 'claude-3-sonnet'
    };

    const result = await createUser(anthropicInput);

    expect(result.llm_provider).toEqual('anthropic');
    expect(result.llm_model).toEqual('claude-3-sonnet');
    
    // Verify in database
    const users = await db.select()
      .from(usersTable)
      .where(eq(usersTable.email, 'anthropic@example.com'))
      .execute();

    expect(users[0].llm_provider).toEqual('anthropic');
    expect(users[0].llm_model).toEqual('claude-3-sonnet');
  });

  it('should create user with Google provider', async () => {
    const googleInput: CreateUserInput = {
      email: 'google@example.com',
      display_name: 'Google User',
      timezone: 'Europe/London',
      llm_provider: 'google',
      llm_model: 'gemini-pro'
    };

    const result = await createUser(googleInput);

    expect(result.llm_provider).toEqual('google');
    expect(result.llm_model).toEqual('gemini-pro');
    expect(result.timezone).toEqual('Europe/London');
  });

  it('should enforce email uniqueness', async () => {
    // Create first user
    await createUser(testInput);

    // Attempt to create second user with same email
    const duplicateInput: CreateUserInput = {
      email: 'test@example.com', // Same email
      display_name: 'Another User',
      timezone: 'UTC',
      llm_provider: 'anthropic',
      llm_model: 'claude-3-haiku'
    };

    // Should throw due to unique constraint
    expect(createUser(duplicateInput)).rejects.toThrow();
  });

  it('should create multiple users with different emails', async () => {
    const user1Input: CreateUserInput = {
      email: 'user1@example.com',
      display_name: 'User One',
      timezone: 'America/Los_Angeles',
      llm_provider: 'openai',
      llm_model: 'gpt-3.5-turbo'
    };

    const user2Input: CreateUserInput = {
      email: 'user2@example.com',
      display_name: 'User Two',
      timezone: 'Asia/Tokyo',
      llm_provider: 'anthropic',
      llm_model: 'claude-3-opus'
    };

    const user1 = await createUser(user1Input);
    const user2 = await createUser(user2Input);

    expect(user1.id).not.toEqual(user2.id);
    expect(user1.email).toEqual('user1@example.com');
    expect(user2.email).toEqual('user2@example.com');

    // Verify both exist in database
    const users = await db.select()
      .from(usersTable)
      .execute();

    expect(users).toHaveLength(2);
  });

  it('should handle various timezone formats', async () => {
    const timezoneInput: CreateUserInput = {
      email: 'tz@example.com',
      display_name: 'Timezone User',
      timezone: 'Australia/Sydney',
      llm_provider: 'google',
      llm_model: 'gemini-1.5-pro'
    };

    const result = await createUser(timezoneInput);

    expect(result.timezone).toEqual('Australia/Sydney');

    // Verify in database
    const users = await db.select()
      .from(usersTable)
      .where(eq(usersTable.id, result.id))
      .execute();

    expect(users[0].timezone).toEqual('Australia/Sydney');
  });
});