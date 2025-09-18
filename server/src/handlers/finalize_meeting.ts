import { db } from '../db';
import { notesTable } from '../db/schema';
import { type FinalizeMeetingInput, type FinalizeMeetingOutput } from '../schema';

export async function finalizeMeeting(input: FinalizeMeetingInput): Promise<FinalizeMeetingOutput> {
  try {
    // Process the transcript to extract entities and generate summary
    const entities = extractEntities(input.transcript);
    const summary = generateSummary(input.transcript);
    const suggestedTasks = suggestTasks(input.transcript);

    // Create the meeting note
    const result = await db.insert(notesTable)
      .values({
        workspace_id: input.workspace_id,
        title: input.title,
        source: 'meeting',
        transcript_text: input.transcript,
        summary_text: summary,
        entities: entities,
        created_by: input.created_by
      })
      .returning()
      .execute();

    const note = result[0];

    return {
      note_id: note.id,
      summary: summary,
      entities: entities,
      suggested_tasks: suggestedTasks
    };
  } catch (error) {
    console.error('Meeting finalization failed:', error);
    throw error;
  }
}

// Helper function to extract entities from transcript
function extractEntities(transcript: string): Record<string, any> {
  const entities: Record<string, any> = {
    decisions: [],
    risks: [],
    people: [],
    dates: []
  };

  // Extract people mentioned (simple pattern matching)
  const peopleMatches = transcript.match(/\b[A-Z][a-z]+\s+[A-Z][a-z]+\b/g) || [];
  entities['people'] = [...new Set(peopleMatches)].slice(0, 10); // Limit to 10 unique names

  // Extract dates (simple pattern matching for common formats)
  const dateMatches = transcript.match(/\b(?:January|February|March|April|May|June|July|August|September|October|November|December)\s+\d{1,2},?\s+\d{4}\b/gi) || [];
  entities['dates'] = [...new Set(dateMatches)];

  // Extract decisions (sentences containing decision keywords)
  const decisionKeywords = ['decided', 'agree', 'approved', 'concluded', 'resolved'];
  const sentences = transcript.split(/[.!?]+/).filter(s => s.trim().length > 0);
  entities['decisions'] = sentences
    .filter(sentence => decisionKeywords.some(keyword => sentence.toLowerCase().includes(keyword)))
    .map(sentence => sentence.trim())
    .slice(0, 5); // Limit to 5 decisions

  // Extract risks (sentences containing risk keywords)
  const riskKeywords = ['risk', 'concern', 'issue', 'problem', 'challenge'];
  entities['risks'] = sentences
    .filter(sentence => riskKeywords.some(keyword => sentence.toLowerCase().includes(keyword)))
    .map(sentence => sentence.trim())
    .slice(0, 5); // Limit to 5 risks

  return entities;
}

// Helper function to generate summary from transcript
function generateSummary(transcript: string): string {
  const sentences = transcript.split(/[.!?]+/).filter(s => s.trim().length > 0);
  
  // For a simple implementation, take the first few sentences and key sentences
  const keyWords = ['important', 'decision', 'action', 'next', 'follow', 'deadline', 'priority'];
  const keySentences = sentences.filter(sentence => 
    keyWords.some(keyword => sentence.toLowerCase().includes(keyword))
  );
  
  const summaryParts = [
    ...sentences.slice(0, 2), // First 2 sentences
    ...keySentences.slice(0, 3) // Up to 3 key sentences
  ];
  
  let summary = summaryParts.join('. ').trim();
  if (!summary.endsWith('.')) {
    summary += '.';
  }
  
  return summary || 'Meeting discussion covered various topics and action items.';
}

// Helper function to suggest tasks from transcript
function suggestTasks(transcript: string): Array<{ title: string; priority: 'low' | 'med' | 'high'; due_at: Date | null }> {
  const tasks: Array<{ title: string; priority: 'low' | 'med' | 'high'; due_at: Date | null }> = [];
  
  // Look for action items and todo keywords
  const actionKeywords = ['todo', 'action', 'follow up', 'complete', 'finish', 'deliver', 'prepare', 'review'];
  const sentences = transcript.split(/[.!?]+/).filter(s => s.trim().length > 0);
  
  const actionSentences = sentences.filter(sentence => 
    actionKeywords.some(keyword => sentence.toLowerCase().includes(keyword))
  );
  
  actionSentences.slice(0, 5).forEach(sentence => {
    const trimmed = sentence.trim();
    const priority = determinePriority(trimmed);
    const dueDate = extractDueDate(trimmed);
    
    tasks.push({
      title: trimmed.length > 100 ? trimmed.substring(0, 97) + '...' : trimmed,
      priority: priority,
      due_at: dueDate
    });
  });
  
  return tasks;
}

// Helper function to determine task priority from text
function determinePriority(text: string): 'low' | 'med' | 'high' {
  const highPriorityKeywords = ['urgent', 'asap', 'immediately', 'critical', 'important'];
  const lowPriorityKeywords = ['later', 'eventually', 'when possible', 'nice to have'];
  
  const lowerText = text.toLowerCase();
  
  if (highPriorityKeywords.some(keyword => lowerText.includes(keyword))) {
    return 'high';
  }
  
  if (lowPriorityKeywords.some(keyword => lowerText.includes(keyword))) {
    return 'low';
  }
  
  return 'med';
}

// Helper function to extract due dates from text
function extractDueDate(text: string): Date | null {
  const today = new Date();
  const lowerText = text.toLowerCase();
  
  // Simple date extraction patterns
  if (lowerText.includes('today')) {
    return new Date(today);
  }
  
  if (lowerText.includes('tomorrow')) {
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);
    return tomorrow;
  }
  
  if (lowerText.includes('next week')) {
    const nextWeek = new Date(today);
    nextWeek.setDate(nextWeek.getDate() + 7);
    return nextWeek;
  }
  
  if (lowerText.includes('end of week')) {
    const endOfWeek = new Date(today);
    const daysUntilFriday = 5 - today.getDay(); // 5 = Friday
    endOfWeek.setDate(today.getDate() + (daysUntilFriday > 0 ? daysUntilFriday : 0));
    return endOfWeek;
  }
  
  return null;
}