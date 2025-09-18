import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { resetDB, createDB } from '../helpers';
import { type CreateCalendarEventInput } from '../schema';
import { createCalendarEvent } from '../handlers/create_calendar_event';

// Test input data
const tomorrow = new Date();
tomorrow.setDate(tomorrow.getDate() + 1);
tomorrow.setHours(10, 0, 0, 0);

const dayAfterTomorrow = new Date(tomorrow);
dayAfterTomorrow.setHours(11, 0, 0, 0);

const testInput: CreateCalendarEventInput = {
  workspace_id: 1,
  title: 'Test Meeting',
  description: 'A test meeting for calendar integration',
  start_time: tomorrow,
  end_time: dayAfterTomorrow,
  attendees: ['john@example.com', 'jane@example.com']
};

describe('createCalendarEvent', () => {
  beforeEach(createDB);
  afterEach(resetDB);

  it('should create a calendar event successfully', async () => {
    const result = await createCalendarEvent(testInput);

    // Verify return structure
    expect(result.event_id).toBeDefined();
    expect(typeof result.event_id).toBe('string');
    expect(result.event_id).toMatch(/^cal_event_/);
    
    expect(result.calendar_link).toBeDefined();
    expect(typeof result.calendar_link).toBe('string');
    expect(result.calendar_link).toMatch(/^https:\/\/calendar\.google\.com\/calendar/);
  });

  it('should generate unique event IDs', async () => {
    const result1 = await createCalendarEvent(testInput);
    const result2 = await createCalendarEvent(testInput);

    expect(result1.event_id).not.toEqual(result2.event_id);
  });

  it('should include event details in calendar link', async () => {
    const result = await createCalendarEvent(testInput);

    const url = new URL(result.calendar_link);
    const params = new URLSearchParams(url.search);
    
    expect(params.get('text')).toEqual('Test Meeting');
    expect(params.get('details')).toEqual('A test meeting for calendar integration');
    expect(params.get('add')).toEqual('john@example.com,jane@example.com');
    expect(params.get('dates')).toBeDefined();
  });

  it('should handle events without description', async () => {
    const inputWithoutDescription: CreateCalendarEventInput = {
      workspace_id: 1,
      title: 'Simple Meeting',
      description: null,
      start_time: tomorrow,
      end_time: dayAfterTomorrow
    };

    const result = await createCalendarEvent(inputWithoutDescription);

    expect(result.event_id).toBeDefined();
    expect(result.calendar_link).toContain('Simple+Meeting');
  });

  it('should handle events without attendees', async () => {
    const inputWithoutAttendees: CreateCalendarEventInput = {
      workspace_id: 1,
      title: 'Solo Meeting',
      description: 'Meeting with myself',
      start_time: tomorrow,
      end_time: dayAfterTomorrow
    };

    const result = await createCalendarEvent(inputWithoutAttendees);

    expect(result.event_id).toBeDefined();
    expect(result.calendar_link).toBeDefined();
    
    const url = new URL(result.calendar_link);
    const params = new URLSearchParams(url.search);
    expect(params.get('add')).toEqual('');
  });

  it('should format dates correctly in calendar link', async () => {
    // Use future date to avoid past event validation
    const futureStart = new Date();
    futureStart.setFullYear(futureStart.getFullYear() + 1);
    futureStart.setMonth(11, 25); // December 25th next year
    futureStart.setHours(14, 30, 0, 0);
    
    const futureEnd = new Date(futureStart);
    futureEnd.setHours(15, 30, 0, 0);
    
    const input: CreateCalendarEventInput = {
      workspace_id: 1,
      title: 'Christmas Meeting',
      description: null,
      start_time: futureStart,
      end_time: futureEnd
    };

    const result = await createCalendarEvent(input);
    
    const url = new URL(result.calendar_link);
    const params = new URLSearchParams(url.search);
    const dates = params.get('dates');
    
    // Verify date format structure (YYYYMMDDTHHMMSSZ/YYYYMMDDTHHMMSSZ)
    expect(dates).toMatch(/^\d{8}T\d{6}Z\/\d{8}T\d{6}Z$/);
    expect(dates).toContain('T143000Z');
    expect(dates).toContain('T153000Z');
  });

  it('should reject empty title', async () => {
    const inputWithEmptyTitle: CreateCalendarEventInput = {
      ...testInput,
      title: ''
    };

    await expect(createCalendarEvent(inputWithEmptyTitle)).rejects.toThrow(/title is required/i);
  });

  it('should reject whitespace-only title', async () => {
    const inputWithWhitespaceTitle: CreateCalendarEventInput = {
      ...testInput,
      title: '   '
    };

    await expect(createCalendarEvent(inputWithWhitespaceTitle)).rejects.toThrow(/title is required/i);
  });

  it('should reject events with start time after end time', async () => {
    const invalidInput: CreateCalendarEventInput = {
      ...testInput,
      start_time: dayAfterTomorrow,
      end_time: tomorrow
    };

    await expect(createCalendarEvent(invalidInput)).rejects.toThrow(/start time must be before end time/i);
  });

  it('should reject events with same start and end time', async () => {
    const sameTimeInput: CreateCalendarEventInput = {
      ...testInput,
      start_time: tomorrow,
      end_time: tomorrow
    };

    await expect(createCalendarEvent(sameTimeInput)).rejects.toThrow(/start time must be before end time/i);
  });

  it('should reject events in the past', async () => {
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    
    const pastInput: CreateCalendarEventInput = {
      ...testInput,
      start_time: yesterday,
      end_time: tomorrow
    };

    await expect(createCalendarEvent(pastInput)).rejects.toThrow(/cannot create calendar events in the past/i);
  });

  it('should reject invalid email addresses in attendees', async () => {
    const invalidEmailInput: CreateCalendarEventInput = {
      ...testInput,
      attendees: ['valid@example.com', 'invalid-email', 'another@valid.com']
    };

    await expect(createCalendarEvent(invalidEmailInput)).rejects.toThrow(/invalid email addresses.*invalid-email/i);
  });

  it('should reject multiple invalid email addresses', async () => {
    const multipleInvalidEmailInput: CreateCalendarEventInput = {
      ...testInput,
      attendees: ['invalid1', 'valid@example.com', 'invalid2']
    };

    await expect(createCalendarEvent(multipleInvalidEmailInput)).rejects.toThrow(/invalid email addresses.*invalid1.*invalid2/i);
  });

  it('should accept valid email formats', async () => {
    const validEmailInput: CreateCalendarEventInput = {
      ...testInput,
      attendees: [
        'simple@example.com',
        'with.dot@example.com',
        'with+plus@example.co.uk',
        'with-dash@sub.domain.com'
      ]
    };

    const result = await createCalendarEvent(validEmailInput);
    expect(result.event_id).toBeDefined();
  });

  it('should handle empty attendees array', async () => {
    const emptyAttendeesInput: CreateCalendarEventInput = {
      ...testInput,
      attendees: []
    };

    const result = await createCalendarEvent(emptyAttendeesInput);
    expect(result.event_id).toBeDefined();
  });

  it('should handle long event descriptions', async () => {
    const longDescription = 'A'.repeat(1000);
    const longDescInput: CreateCalendarEventInput = {
      ...testInput,
      description: longDescription
    };

    const result = await createCalendarEvent(longDescInput);
    expect(result.event_id).toBeDefined();
    expect(result.calendar_link).toContain(encodeURIComponent(longDescription));
  });

  it('should handle special characters in title and description', async () => {
    const specialCharsInput: CreateCalendarEventInput = {
      ...testInput,
      title: 'Meeting & Discussion @ 10:30 (Room #5)',
      description: 'Discuss Q&A, R&D, and other topics with 100% focus!'
    };

    const result = await createCalendarEvent(specialCharsInput);
    expect(result.event_id).toBeDefined();
    
    const url = new URL(result.calendar_link);
    const params = new URLSearchParams(url.search);
    expect(params.get('text')).toEqual('Meeting & Discussion @ 10:30 (Room #5)');
  });
});