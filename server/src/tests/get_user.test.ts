import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { resetDB, createDB } from '../helpers';
import { db } from '../db';
import { usersTable } from '../db/schema';
import { getUser, getUserByEmail } from '../handlers/get_user';

describe('getUser', () => {
  beforeEach(createDB);
  afterEach(resetDB);

  it('should return user when user exists', async () => {
    // Create test user
    const testUser = await db.insert(usersTable)
      .values({
        email: 'test@example.com',
        display_name: 'Test User',
        timezone: 'America/New_York',
        llm_provider: 'openai',
        llm_model: 'gpt-4o-mini'
      })
      .returning()
      .execute();

    const userId = testUser[0].id;

    // Test getUser
    const result = await getUser(userId);

    expect(result).not.toBeNull();
    expect(result!.id).toEqual(userId);
    expect(result!.email).toEqual('test@example.com');
    expect(result!.display_name).toEqual('Test User');
    expect(result!.timezone).toEqual('America/New_York');
    expect(result!.llm_provider).toEqual('openai');
    expect(result!.llm_model).toEqual('gpt-4o-mini');
    expect(result!.created_at).toBeInstanceOf(Date);
  });

  it('should return null when user does not exist', async () => {
    const result = await getUser(99999);
    expect(result).toBeNull();
  });

  it('should handle multiple users and return correct one', async () => {
    // Create multiple test users
    const user1 = await db.insert(usersTable)
      .values({
        email: 'user1@example.com',
        display_name: 'User One',
        timezone: 'UTC',
        llm_provider: 'openai',
        llm_model: 'gpt-4o-mini'
      })
      .returning()
      .execute();

    const user2 = await db.insert(usersTable)
      .values({
        email: 'user2@example.com',
        display_name: 'User Two',
        timezone: 'Pacific/Auckland',
        llm_provider: 'anthropic',
        llm_model: 'claude-3'
      })
      .returning()
      .execute();

    // Test retrieving specific user
    const result = await getUser(user2[0].id);

    expect(result).not.toBeNull();
    expect(result!.id).toEqual(user2[0].id);
    expect(result!.email).toEqual('user2@example.com');
    expect(result!.display_name).toEqual('User Two');
    expect(result!.llm_provider).toEqual('anthropic');
  });
});

describe('getUserByEmail', () => {
  beforeEach(createDB);
  afterEach(resetDB);

  it('should return user when user exists', async () => {
    // Create test user
    const testUser = await db.insert(usersTable)
      .values({
        email: 'find@example.com',
        display_name: 'Findable User',
        timezone: 'Europe/London',
        llm_provider: 'google',
        llm_model: 'gemini-pro'
      })
      .returning()
      .execute();

    // Test getUserByEmail
    const result = await getUserByEmail('find@example.com');

    expect(result).not.toBeNull();
    expect(result!.id).toEqual(testUser[0].id);
    expect(result!.email).toEqual('find@example.com');
    expect(result!.display_name).toEqual('Findable User');
    expect(result!.timezone).toEqual('Europe/London');
    expect(result!.llm_provider).toEqual('google');
    expect(result!.llm_model).toEqual('gemini-pro');
    expect(result!.created_at).toBeInstanceOf(Date);
  });

  it('should return null when user does not exist', async () => {
    const result = await getUserByEmail('nonexistent@example.com');
    expect(result).toBeNull();
  });

  it('should be case sensitive for email lookup', async () => {
    // Create test user with lowercase email
    await db.insert(usersTable)
      .values({
        email: 'case@example.com',
        display_name: 'Case Sensitive',
        timezone: 'UTC',
        llm_provider: 'openai',
        llm_model: 'gpt-4o-mini'
      })
      .returning()
      .execute();

    // Test with exact case
    const exactResult = await getUserByEmail('case@example.com');
    expect(exactResult).not.toBeNull();
    expect(exactResult!.email).toEqual('case@example.com');

    // Test with different case - should not find user
    const upperResult = await getUserByEmail('CASE@EXAMPLE.COM');
    expect(upperResult).toBeNull();
  });

  it('should handle multiple users and return correct one by email', async () => {
    // Create multiple test users
    await db.insert(usersTable)
      .values([
        {
          email: 'alpha@example.com',
          display_name: 'Alpha User',
          timezone: 'UTC',
          llm_provider: 'openai',
          llm_model: 'gpt-4o-mini'
        },
        {
          email: 'beta@example.com',
          display_name: 'Beta User',
          timezone: 'America/Los_Angeles',
          llm_provider: 'anthropic',
          llm_model: 'claude-3'
        }
      ])
      .returning()
      .execute();

    // Test retrieving specific user by email
    const result = await getUserByEmail('beta@example.com');

    expect(result).not.toBeNull();
    expect(result!.email).toEqual('beta@example.com');
    expect(result!.display_name).toEqual('Beta User');
    expect(result!.timezone).toEqual('America/Los_Angeles');
    expect(result!.llm_provider).toEqual('anthropic');
  });

  it('should handle special characters in email', async () => {
    // Create user with special characters in email
    const testUser = await db.insert(usersTable)
      .values({
        email: 'user+test@example-domain.co.uk',
        display_name: 'Special Email User',
        timezone: 'UTC',
        llm_provider: 'openai',
        llm_model: 'gpt-4o-mini'
      })
      .returning()
      .execute();

    const result = await getUserByEmail('user+test@example-domain.co.uk');

    expect(result).not.toBeNull();
    expect(result!.id).toEqual(testUser[0].id);
    expect(result!.email).toEqual('user+test@example-domain.co.uk');
    expect(result!.display_name).toEqual('Special Email User');
  });
});