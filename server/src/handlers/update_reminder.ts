import { db } from '../db';
import { remindersTable } from '../db/schema';
import { type UpdateReminderInput, type Reminder } from '../schema';
import { eq } from 'drizzle-orm';

export async function updateReminder(input: UpdateReminderInput): Promise<Reminder> {
  try {
    // Build update object with only provided fields
    const updateData: any = {};
    
    if (input.remind_at !== undefined) {
      updateData.remind_at = input.remind_at;
    }
    
    if (input.method !== undefined) {
      updateData.method = input.method;
    }
    
    if (input.status !== undefined) {
      updateData.status = input.status;
    }

    // Update the reminder record
    const result = await db.update(remindersTable)
      .set(updateData)
      .where(eq(remindersTable.id, input.id))
      .returning()
      .execute();

    if (result.length === 0) {
      throw new Error(`Reminder with id ${input.id} not found`);
    }

    return result[0];
  } catch (error) {
    console.error('Reminder update failed:', error);
    throw error;
  }
}