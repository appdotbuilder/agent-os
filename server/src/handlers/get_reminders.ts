import { db } from '../db';
import { remindersTable, tasksTable } from '../db/schema';
import { type GetRemindersInput, type Reminder } from '../schema';
import { eq, and, lte, gte, SQL } from 'drizzle-orm';

export async function getReminders(input: GetRemindersInput): Promise<Reminder[]> {
  try {
    // Build conditions array
    const conditions: SQL<unknown>[] = [];
    
    // Filter by workspace_id through tasks table
    conditions.push(eq(tasksTable.workspace_id, input.workspace_id));

    // If upcoming_hours is specified, filter reminders within that timeframe
    if (input.upcoming_hours !== undefined) {
      const now = new Date();
      const futureTime = new Date(now.getTime() + (input.upcoming_hours * 60 * 60 * 1000));
      
      conditions.push(gte(remindersTable.remind_at, now));
      conditions.push(lte(remindersTable.remind_at, futureTime));
    }

    // Execute query with all conditions
    const results = await db.select()
      .from(remindersTable)
      .innerJoin(tasksTable, eq(remindersTable.task_id, tasksTable.id))
      .where(conditions.length === 1 ? conditions[0] : and(...conditions))
      .execute();

    // Extract reminder data from joined results
    return results.map((result: any) => {
      const reminderData = result.reminders;
      return {
        ...reminderData,
        // Ensure dates are properly converted
        remind_at: new Date(reminderData.remind_at),
        created_at: new Date(reminderData.created_at)
      };
    });
  } catch (error) {
    console.error('Get reminders failed:', error);
    throw error;
  }
}

export async function getReminder(reminderId: number): Promise<Reminder | null> {
  try {
    const results = await db.select()
      .from(remindersTable)
      .where(eq(remindersTable.id, reminderId))
      .execute();

    if (results.length === 0) {
      return null;
    }

    const reminder = results[0];
    return {
      ...reminder,
      // Ensure dates are properly converted
      remind_at: new Date(reminder.remind_at),
      created_at: new Date(reminder.created_at)
    };
  } catch (error) {
    console.error('Get reminder failed:', error);
    throw error;
  }
}