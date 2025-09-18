import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { resetDB, createDB } from '../helpers';
import { db } from '../db';
import { usersTable, workspacesTable } from '../db/schema';
import { type TranscribeInput } from '../schema';
import { transcribeAudio } from '../handlers/transcribe_audio';

// Test data
const testUser = {
  email: 'test@example.com',
  display_name: 'Test User',
  timezone: 'UTC',
  llm_provider: 'openai' as const,
  llm_model: 'gpt-4o-mini'
};

const testWorkspace = {
  name: 'Test Workspace',
  settings: { theme: 'dark' }
};

// Sample base64 encoded audio data (simulated)
const shortAudioData = 'UklGRnoGAABXQVZFZm10IBAAAAABAAEA'; // Short audio
const mediumAudioData = 'UklGRnoGAABXQVZFZm10IBAAAAABAAEARKwAAIhYAQACABAAZGF0YQoGAACBhYqFbF1fdJivrJBhNjVgodDbq2EcBj+a2/LDciUFLIHO8tiJNwgZaLvt559NEAxQp+PwtmMcBjiR1/LMeSwFJHfH8N2QQAoUXrTp66hVFApGn+DyvmHlEpnW8suLMxHNhZKJdVxbf7Mrc4v2sJVhNjNjpdfqpWMZCj+U2/DP'; // Medium audio
const longAudioData = 'UklGRnoGAABXQVZFZm10IBAAAAABAAEARKwAAIhYAQACABAAZGF0YQoGAACBhYqFbF1fdJivrJBhNjVgodDbq2EcBj+a2/LDciUFLIHO8tiJNwgZaLvt559NEAxQp+PwtmMcBjiR1/LMeSwFJHfH8N2QQAoUXrTp66hVFApGn+DyvmHlEpnW8suLMxHNhZKJdVxbf7Mrc4v2sJVhNjNjpdfqpWMZCj+U2/DPdVMXK3nJ/N6FSA4NYazk7qhWGAlJouD5umZYDTyO1+vGfzQELYLR+N6JOgcVabLu85VHEA1OpN/vvGEUHTKN3PjAZTAAM4nj5KhIDj2U2+yzVktNpKfPt5QWDUSJ6OOfVwsXXrvo6rlgKx11Q4vo4aJqGgdAhHUuBjiY0+vCcyYLK3vK4NBnYCUFLH/m4KeVHQU/i8vq1mYnCz6O1O29YBwGOI3Y58VPDR+Y2/rEciQGLoPO8t2LOwgXabXu9J9QEwxOpOTwt2McBzqS2fPVfy8FM4Pk7qhqHw4'; // Large audio
const invalidBase64 = 'invalid-base64-data!@#$%^&*()';

describe('transcribeAudio', () => {
  let workspaceId: number;

  beforeEach(async () => {
    await createDB();
    
    // Create test user
    const user = await db.insert(usersTable)
      .values(testUser)
      .returning()
      .execute();

    // Create test workspace
    const workspace = await db.insert(workspacesTable)
      .values({
        ...testWorkspace,
        owner_id: user[0].id
      })
      .returning()
      .execute();

    workspaceId = workspace[0].id;
  });

  afterEach(resetDB);

  it('should transcribe short audio data', async () => {
    const input: TranscribeInput = {
      audio_data: shortAudioData,
      workspace_id: workspaceId
    };

    const result = await transcribeAudio(input);

    expect(result.transcript).toBeDefined();
    expect(typeof result.transcript).toBe('string');
    expect(result.transcript.length).toBeGreaterThan(0);
    expect(result.is_final).toBe(false); // Short audio should not be final
    expect(result.transcript).toContain('Hello');
  });

  it('should transcribe medium audio data', async () => {
    const input: TranscribeInput = {
      audio_data: mediumAudioData,
      workspace_id: workspaceId
    };

    const result = await transcribeAudio(input);

    expect(result.transcript).toBeDefined();
    expect(typeof result.transcript).toBe('string');
    expect(result.transcript.length).toBeGreaterThan(0);
    expect(result.is_final).toBe(false); // Medium audio should not be final
    expect(result.transcript).toContain('audio transcription');
  });

  it('should transcribe long audio data as final', async () => {
    const input: TranscribeInput = {
      audio_data: longAudioData,
      workspace_id: workspaceId
    };

    const result = await transcribeAudio(input);

    expect(result.transcript).toBeDefined();
    expect(typeof result.transcript).toBe('string');
    expect(result.transcript.length).toBeGreaterThan(0);
    expect(result.is_final).toBe(true); // Long audio should be final
    expect(result.transcript).toContain('implementation');
  });

  it('should validate workspace exists', async () => {
    const input: TranscribeInput = {
      audio_data: shortAudioData,
      workspace_id: 99999 // Non-existent workspace
    };

    await expect(transcribeAudio(input)).rejects.toThrow(/workspace.*not found/i);
  });

  it('should validate audio data is provided', async () => {
    const input: TranscribeInput = {
      audio_data: '',
      workspace_id: workspaceId
    };

    await expect(transcribeAudio(input)).rejects.toThrow(/invalid audio data.*non-empty string/i);
  });

  it('should validate base64 format', async () => {
    const input: TranscribeInput = {
      audio_data: invalidBase64,
      workspace_id: workspaceId
    };

    await expect(transcribeAudio(input)).rejects.toThrow(/invalid audio data.*valid base64/i);
  });

  it('should handle different audio sizes appropriately', async () => {
    // Test very short audio
    const veryShortInput: TranscribeInput = {
      audio_data: 'QWxwaGE=', // Very short base64
      workspace_id: workspaceId
    };

    const shortResult = await transcribeAudio(veryShortInput);
    expect(shortResult.is_final).toBe(false);
    expect(shortResult.transcript).toContain('can you hear');

    // Test very long audio (should be final)
    const veryLongAudio = longAudioData + longAudioData + longAudioData; // Extend the data
    const longInput: TranscribeInput = {
      audio_data: veryLongAudio,
      workspace_id: workspaceId
    };

    const longResult = await transcribeAudio(longInput);
    expect(longResult.is_final).toBe(true);
    expect(longResult.transcript).toContain('next steps');
  });

  it('should return different transcripts for different audio sizes', async () => {
    const inputs = [
      { audio_data: shortAudioData, workspace_id: workspaceId },
      { audio_data: mediumAudioData, workspace_id: workspaceId },
      { audio_data: longAudioData, workspace_id: workspaceId }
    ];

    const results = await Promise.all(inputs.map(input => transcribeAudio(input)));

    // Each result should have different transcript lengths
    expect(results[0].transcript.length).toBeLessThan(results[1].transcript.length);
    expect(results[1].transcript.length).toBeLessThan(results[2].transcript.length);

    // Only the longest should be final
    expect(results[0].is_final).toBe(false);
    expect(results[1].is_final).toBe(false);
    expect(results[2].is_final).toBe(true);
  });

  it('should process valid base64 audio data without error', async () => {
    const validBase64Audio = 'SGVsbG8gV29ybGQh'; // "Hello World!" in base64
    const input: TranscribeInput = {
      audio_data: validBase64Audio,
      workspace_id: workspaceId
    };

    const result = await transcribeAudio(input);

    expect(result).toBeDefined();
    expect(typeof result.transcript).toBe('string');
    expect(typeof result.is_final).toBe('boolean');
    expect(result.transcript.length).toBeGreaterThan(0);
  });
});