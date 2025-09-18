import { type CreateCalendarEventInput, type CalendarEventOutput } from '../schema';

export const createCalendarEvent = async (input: CreateCalendarEventInput): Promise<CalendarEventOutput> => {
  try {
    // Validate input data
    if (!input.title || input.title.trim().length === 0) {
      throw new Error('Event title is required');
    }

    if (input.start_time >= input.end_time) {
      throw new Error('Event start time must be before end time');
    }

    // Check if event is in the past
    const now = new Date();
    if (input.start_time < now) {
      throw new Error('Cannot create calendar events in the past');
    }

    // Validate attendees format if provided
    if (input.attendees && input.attendees.length > 0) {
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      const invalidEmails = input.attendees.filter(email => !emailRegex.test(email));
      if (invalidEmails.length > 0) {
        throw new Error(`Invalid email addresses: ${invalidEmails.join(', ')}`);
      }
    }

    // Generate unique event ID (simulating Google Calendar API response)
    const eventId = `cal_event_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    
    // Format the calendar link (Google Calendar format)
    const startTimeFormatted = input.start_time.toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';
    const endTimeFormatted = input.end_time.toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';
    
    const calendarParams = new URLSearchParams({
      action: 'TEMPLATE',
      text: input.title,
      dates: `${startTimeFormatted}/${endTimeFormatted}`,
      details: input.description || '',
      add: input.attendees ? input.attendees.join(',') : ''
    });

    const calendarLink = `https://calendar.google.com/calendar/render?${calendarParams.toString()}`;

    // Simulate API call delay
    await new Promise(resolve => setTimeout(resolve, 100));

    // Log calendar event creation for audit purposes
    console.log(`Calendar event created: ${eventId} for workspace ${input.workspace_id}`);

    return {
      event_id: eventId,
      calendar_link: calendarLink
    };
  } catch (error) {
    console.error('Calendar event creation failed:', error);
    throw error;
  }
};