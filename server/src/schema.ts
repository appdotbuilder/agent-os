import { z } from 'zod';

// Enums
export const noteSourceEnum = z.enum(['manual', 'meeting', 'import']);
export const taskStatusEnum = z.enum(['todo', 'doing', 'done']);
export const taskPriorityEnum = z.enum(['low', 'med', 'high']);
export const reminderMethodEnum = z.enum(['app_push', 'email', 'calendar']);
export const reminderStatusEnum = z.enum(['scheduled', 'sent', 'cancelled']);
export const agentEventStatusEnum = z.enum(['draft', 'awaiting_confirmation', 'executed', 'error']);
export const userRoleEnum = z.enum(['owner', 'member']);
export const llmProviderEnum = z.enum(['openai', 'anthropic', 'google']);

// User schemas
export const userSchema = z.object({
  id: z.number(),
  email: z.string(),
  display_name: z.string(),
  timezone: z.string(),
  llm_provider: llmProviderEnum,
  llm_model: z.string(),
  created_at: z.coerce.date()
});

export type User = z.infer<typeof userSchema>;

export const createUserInputSchema = z.object({
  email: z.string().email(),
  display_name: z.string(),
  timezone: z.string(),
  llm_provider: llmProviderEnum,
  llm_model: z.string()
});

export type CreateUserInput = z.infer<typeof createUserInputSchema>;

export const updateUserInputSchema = z.object({
  id: z.number(),
  display_name: z.string().optional(),
  timezone: z.string().optional(),
  llm_provider: llmProviderEnum.optional(),
  llm_model: z.string().optional()
});

export type UpdateUserInput = z.infer<typeof updateUserInputSchema>;

// Workspace schemas
export const workspaceSchema = z.object({
  id: z.number(),
  owner_id: z.number(),
  name: z.string(),
  settings: z.record(z.any()), // JSON object
  created_at: z.coerce.date()
});

export type Workspace = z.infer<typeof workspaceSchema>;

export const createWorkspaceInputSchema = z.object({
  owner_id: z.number(),
  name: z.string(),
  settings: z.record(z.any()).optional()
});

export type CreateWorkspaceInput = z.infer<typeof createWorkspaceInputSchema>;

export const updateWorkspaceInputSchema = z.object({
  id: z.number(),
  name: z.string().optional(),
  settings: z.record(z.any()).optional()
});

export type UpdateWorkspaceInput = z.infer<typeof updateWorkspaceInputSchema>;

// Note schemas
export const noteSchema = z.object({
  id: z.number(),
  workspace_id: z.number(),
  title: z.string(),
  source: noteSourceEnum,
  content_md: z.string().nullable(),
  transcript_text: z.string().nullable(),
  summary_text: z.string().nullable(),
  entities: z.record(z.any()).nullable(), // JSON object
  created_by: z.number(),
  created_at: z.coerce.date(),
  updated_at: z.coerce.date()
});

export type Note = z.infer<typeof noteSchema>;

export const createNoteInputSchema = z.object({
  workspace_id: z.number(),
  title: z.string(),
  source: noteSourceEnum,
  content_md: z.string().nullable(),
  transcript_text: z.string().nullable(),
  summary_text: z.string().nullable(),
  entities: z.record(z.any()).nullable(),
  created_by: z.number()
});

export type CreateNoteInput = z.infer<typeof createNoteInputSchema>;

export const updateNoteInputSchema = z.object({
  id: z.number(),
  title: z.string().optional(),
  content_md: z.string().nullable().optional(),
  transcript_text: z.string().nullable().optional(),
  summary_text: z.string().nullable().optional(),
  entities: z.record(z.any()).nullable().optional()
});

export type UpdateNoteInput = z.infer<typeof updateNoteInputSchema>;

// Task schemas
export const taskSchema = z.object({
  id: z.number(),
  workspace_id: z.number(),
  title: z.string(),
  description: z.string().nullable(),
  status: taskStatusEnum,
  priority: taskPriorityEnum,
  due_at: z.coerce.date().nullable(),
  assignee_id: z.number().nullable(),
  linked_note_id: z.number().nullable(),
  created_at: z.coerce.date(),
  updated_at: z.coerce.date()
});

export type Task = z.infer<typeof taskSchema>;

export const createTaskInputSchema = z.object({
  workspace_id: z.number(),
  title: z.string(),
  description: z.string().nullable(),
  status: taskStatusEnum.default('todo'),
  priority: taskPriorityEnum.default('med'),
  due_at: z.coerce.date().nullable(),
  assignee_id: z.number().nullable(),
  linked_note_id: z.number().nullable()
});

export type CreateTaskInput = z.infer<typeof createTaskInputSchema>;

export const updateTaskInputSchema = z.object({
  id: z.number(),
  title: z.string().optional(),
  description: z.string().nullable().optional(),
  status: taskStatusEnum.optional(),
  priority: taskPriorityEnum.optional(),
  due_at: z.coerce.date().nullable().optional(),
  assignee_id: z.number().nullable().optional(),
  linked_note_id: z.number().nullable().optional()
});

export type UpdateTaskInput = z.infer<typeof updateTaskInputSchema>;

// Reminder schemas
export const reminderSchema = z.object({
  id: z.number(),
  task_id: z.number(),
  remind_at: z.coerce.date(),
  method: reminderMethodEnum,
  status: reminderStatusEnum,
  created_at: z.coerce.date()
});

export type Reminder = z.infer<typeof reminderSchema>;

export const createReminderInputSchema = z.object({
  task_id: z.number(),
  remind_at: z.coerce.date(),
  method: reminderMethodEnum,
  status: reminderStatusEnum.default('scheduled')
});

export type CreateReminderInput = z.infer<typeof createReminderInputSchema>;

export const updateReminderInputSchema = z.object({
  id: z.number(),
  remind_at: z.coerce.date().optional(),
  method: reminderMethodEnum.optional(),
  status: reminderStatusEnum.optional()
});

export type UpdateReminderInput = z.infer<typeof updateReminderInputSchema>;

// Agent Event schemas
export const agentEventSchema = z.object({
  id: z.number(),
  workspace_id: z.number(),
  agent: z.string(),
  action: z.string(),
  input: z.record(z.any()), // JSON object
  output: z.record(z.any()).nullable(), // JSON object
  status: agentEventStatusEnum,
  created_at: z.coerce.date()
});

export type AgentEvent = z.infer<typeof agentEventSchema>;

export const createAgentEventInputSchema = z.object({
  workspace_id: z.number(),
  agent: z.string(),
  action: z.string(),
  input: z.record(z.any()),
  output: z.record(z.any()).nullable(),
  status: agentEventStatusEnum.default('draft')
});

export type CreateAgentEventInput = z.infer<typeof createAgentEventInputSchema>;

export const updateAgentEventInputSchema = z.object({
  id: z.number(),
  output: z.record(z.any()).nullable().optional(),
  status: agentEventStatusEnum.optional()
});

export type UpdateAgentEventInput = z.infer<typeof updateAgentEventInputSchema>;

// Meeting schemas for API endpoints
export const transcribeInputSchema = z.object({
  audio_data: z.string(), // Base64 encoded audio
  workspace_id: z.number()
});

export type TranscribeInput = z.infer<typeof transcribeInputSchema>;

export const transcribeOutputSchema = z.object({
  transcript: z.string(),
  is_final: z.boolean()
});

export type TranscribeOutput = z.infer<typeof transcribeOutputSchema>;

export const finalizeMeetingInputSchema = z.object({
  workspace_id: z.number(),
  transcript: z.string(),
  title: z.string(),
  created_by: z.number()
});

export type FinalizeMeetingInput = z.infer<typeof finalizeMeetingInputSchema>;

export const finalizeMeetingOutputSchema = z.object({
  note_id: z.number(),
  summary: z.string(),
  entities: z.record(z.any()),
  suggested_tasks: z.array(z.object({
    title: z.string(),
    priority: taskPriorityEnum,
    due_at: z.coerce.date().nullable()
  }))
});

export type FinalizeMeetingOutput = z.infer<typeof finalizeMeetingOutputSchema>;

// Calendar schemas
export const createCalendarEventInputSchema = z.object({
  workspace_id: z.number(),
  title: z.string(),
  description: z.string().nullable(),
  start_time: z.coerce.date(),
  end_time: z.coerce.date(),
  attendees: z.array(z.string()).optional()
});

export type CreateCalendarEventInput = z.infer<typeof createCalendarEventInputSchema>;

export const calendarEventOutputSchema = z.object({
  event_id: z.string(),
  calendar_link: z.string()
});

export type CalendarEventOutput = z.infer<typeof calendarEventOutputSchema>;

// Agent proposal schemas
export const agentProposalInputSchema = z.object({
  workspace_id: z.number(),
  agent: z.string(),
  action: z.string(),
  input: z.record(z.any()),
  rationale: z.string()
});

export type AgentProposalInput = z.infer<typeof agentProposalInputSchema>;

export const agentProposalOutputSchema = z.object({
  event_id: z.number(),
  rationale: z.string(),
  preview: z.record(z.any())
});

export type AgentProposalOutput = z.infer<typeof agentProposalOutputSchema>;

export const confirmAgentEventInputSchema = z.object({
  event_id: z.number(),
  approved: z.boolean()
});

export type ConfirmAgentEventInput = z.infer<typeof confirmAgentEventInputSchema>;

// Query schemas
export const getTasksInputSchema = z.object({
  workspace_id: z.number(),
  status: taskStatusEnum.optional(),
  priority: taskPriorityEnum.optional(),
  assignee_id: z.number().optional(),
  limit: z.number().int().positive().optional(),
  offset: z.number().int().nonnegative().optional()
});

export type GetTasksInput = z.infer<typeof getTasksInputSchema>;

export const getNotesInputSchema = z.object({
  workspace_id: z.number(),
  source: noteSourceEnum.optional(),
  limit: z.number().int().positive().optional(),
  offset: z.number().int().nonnegative().optional()
});

export type GetNotesInput = z.infer<typeof getNotesInputSchema>;

export const getRemindersInputSchema = z.object({
  workspace_id: z.number(),
  upcoming_hours: z.number().int().positive().optional()
});

export type GetRemindersInput = z.infer<typeof getRemindersInputSchema>;

export const getAgentEventsInputSchema = z.object({
  workspace_id: z.number(),
  status: agentEventStatusEnum.optional(),
  limit: z.number().int().positive().optional(),
  offset: z.number().int().nonnegative().optional()
});

export type GetAgentEventsInput = z.infer<typeof getAgentEventsInputSchema>;