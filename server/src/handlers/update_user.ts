import { db } from '../db';
import { usersTable } from '../db/schema';
import { eq } from 'drizzle-orm';
import { type UpdateUserInput, type User } from '../schema';

export const updateUser = async (input: UpdateUserInput): Promise<User> => {
  try {
    // Build the update object with only the fields that are provided
    const updateData: Partial<typeof usersTable.$inferInsert> = {};
    
    if (input.display_name !== undefined) {
      updateData.display_name = input.display_name;
    }
    
    if (input.timezone !== undefined) {
      updateData.timezone = input.timezone;
    }
    
    if (input.llm_provider !== undefined) {
      updateData.llm_provider = input.llm_provider;
    }
    
    if (input.llm_model !== undefined) {
      updateData.llm_model = input.llm_model;
    }

    // If no fields to update, just return the existing user
    if (Object.keys(updateData).length === 0) {
      const result = await db.select()
        .from(usersTable)
        .where(eq(usersTable.id, input.id))
        .execute();

      if (result.length === 0) {
        throw new Error(`User with id ${input.id} not found`);
      }

      return result[0];
    }

    // Update the user record
    const result = await db.update(usersTable)
      .set(updateData)
      .where(eq(usersTable.id, input.id))
      .returning()
      .execute();

    if (result.length === 0) {
      throw new Error(`User with id ${input.id} not found`);
    }

    return result[0];
  } catch (error) {
    console.error('User update failed:', error);
    throw error;
  }
};