import { initTRPC } from '@trpc/server';
import { createHTTPServer } from '@trpc/server/adapters/standalone';
import 'dotenv/config';
import cors from 'cors';
import superjson from 'superjson';

// Import schemas
import {
  createUserInputSchema,
  updateUserInputSchema,
  createWorkspaceInputSchema,
  updateWorkspaceInputSchema,
  createNoteInputSchema,
  updateNoteInputSchema,
  createTaskInputSchema,
  updateTaskInputSchema,
  createReminderInputSchema,
  updateReminderInputSchema,
  createAgentEventInputSchema,
  updateAgentEventInputSchema,
  getTasksInputSchema,
  getNotesInputSchema,
  getRemindersInputSchema,
  getAgentEventsInputSchema,
  transcribeInputSchema,
  finalizeMeetingInputSchema,
  createCalendarEventInputSchema,
  agentProposalInputSchema,
  confirmAgentEventInputSchema
} from './schema';

// Import handlers
import { createUser } from './handlers/create_user';
import { getUser, getUserByEmail } from './handlers/get_user';
import { updateUser } from './handlers/update_user';
import { createWorkspace } from './handlers/create_workspace';
import { getWorkspaces, getWorkspace } from './handlers/get_workspaces';
import { createNote } from './handlers/create_note';
import { getNotes, getNote } from './handlers/get_notes';
import { updateNote } from './handlers/update_note';
import { createTask } from './handlers/create_task';
import { getTasks, getTask } from './handlers/get_tasks';
import { updateTask } from './handlers/update_task';
import { createReminder } from './handlers/create_reminder';
import { getReminders, getReminder } from './handlers/get_reminders';
import { updateReminder } from './handlers/update_reminder';
import { createAgentEvent } from './handlers/create_agent_event';
import { getAgentEvents, getAgentEvent } from './handlers/get_agent_events';
import { updateAgentEvent } from './handlers/update_agent_event';
import { transcribeAudio } from './handlers/transcribe_audio';
import { finalizeMeeting } from './handlers/finalize_meeting';
import { createCalendarEvent } from './handlers/create_calendar_event';
import { proposeAgentAction } from './handlers/propose_agent_action';
import { confirmAgentAction } from './handlers/confirm_agent_action';
import { searchKnowledge } from './handlers/search_knowledge';
import { processChatCommand } from './handlers/process_chat_command';
import { z } from 'zod';

const t = initTRPC.create({
  transformer: superjson,
});

const publicProcedure = t.procedure;
const router = t.router;

const appRouter = router({
  // Health check
  healthcheck: publicProcedure.query(() => {
    return { status: 'ok', timestamp: new Date().toISOString() };
  }),

  // User management
  createUser: publicProcedure
    .input(createUserInputSchema)
    .mutation(({ input }) => createUser(input)),

  getUser: publicProcedure
    .input(z.object({ userId: z.number() }))
    .query(({ input }) => getUser(input.userId)),

  getUserByEmail: publicProcedure
    .input(z.object({ email: z.string().email() }))
    .query(({ input }) => getUserByEmail(input.email)),

  updateUser: publicProcedure
    .input(updateUserInputSchema)
    .mutation(({ input }) => updateUser(input)),

  // Workspace management
  createWorkspace: publicProcedure
    .input(createWorkspaceInputSchema)
    .mutation(({ input }) => createWorkspace(input)),

  getWorkspaces: publicProcedure
    .input(z.object({ userId: z.number() }))
    .query(({ input }) => getWorkspaces(input.userId)),

  getWorkspace: publicProcedure
    .input(z.object({ workspaceId: z.number() }))
    .query(({ input }) => getWorkspace(input.workspaceId)),

  // Note management
  createNote: publicProcedure
    .input(createNoteInputSchema)
    .mutation(({ input }) => createNote(input)),

  getNotes: publicProcedure
    .input(getNotesInputSchema)
    .query(({ input }) => getNotes(input)),

  getNote: publicProcedure
    .input(z.object({ noteId: z.number() }))
    .query(({ input }) => getNote(input.noteId)),

  updateNote: publicProcedure
    .input(updateNoteInputSchema)
    .mutation(({ input }) => updateNote(input)),

  // Task management
  createTask: publicProcedure
    .input(createTaskInputSchema)
    .mutation(({ input }) => createTask(input)),

  getTasks: publicProcedure
    .input(getTasksInputSchema)
    .query(({ input }) => getTasks(input)),

  getTask: publicProcedure
    .input(z.object({ taskId: z.number() }))
    .query(({ input }) => getTask(input.taskId)),

  updateTask: publicProcedure
    .input(updateTaskInputSchema)
    .mutation(({ input }) => updateTask(input)),

  // Reminder management
  createReminder: publicProcedure
    .input(createReminderInputSchema)
    .mutation(({ input }) => createReminder(input)),

  getReminders: publicProcedure
    .input(getRemindersInputSchema)
    .query(({ input }) => getReminders(input)),

  getReminder: publicProcedure
    .input(z.object({ reminderId: z.number() }))
    .query(({ input }) => getReminder(input.reminderId)),

  updateReminder: publicProcedure
    .input(updateReminderInputSchema)
    .mutation(({ input }) => updateReminder(input)),

  // Agent event management
  createAgentEvent: publicProcedure
    .input(createAgentEventInputSchema)
    .mutation(({ input }) => createAgentEvent(input)),

  getAgentEvents: publicProcedure
    .input(getAgentEventsInputSchema)
    .query(({ input }) => getAgentEvents(input)),

  getAgentEvent: publicProcedure
    .input(z.object({ eventId: z.number() }))
    .query(({ input }) => getAgentEvent(input.eventId)),

  updateAgentEvent: publicProcedure
    .input(updateAgentEventInputSchema)
    .mutation(({ input }) => updateAgentEvent(input)),

  // Meeting and transcription
  transcribeAudio: publicProcedure
    .input(transcribeInputSchema)
    .mutation(({ input }) => transcribeAudio(input)),

  finalizeMeeting: publicProcedure
    .input(finalizeMeetingInputSchema)
    .mutation(({ input }) => finalizeMeeting(input)),

  // Calendar integration
  createCalendarEvent: publicProcedure
    .input(createCalendarEventInputSchema)
    .mutation(({ input }) => createCalendarEvent(input)),

  // Agent actions and proposals
  proposeAgentAction: publicProcedure
    .input(agentProposalInputSchema)
    .mutation(({ input }) => proposeAgentAction(input)),

  confirmAgentAction: publicProcedure
    .input(confirmAgentEventInputSchema)
    .mutation(({ input }) => confirmAgentAction(input)),

  // Knowledge search and chat commands
  searchKnowledge: publicProcedure
    .input(z.object({
      workspace_id: z.number(),
      query: z.string(),
      include_notes: z.boolean().optional(),
      include_tasks: z.boolean().optional(),
      limit: z.number().int().positive().optional()
    }))
    .query(({ input }) => searchKnowledge(input)),

  processChatCommand: publicProcedure
    .input(z.object({
      workspace_id: z.number(),
      user_id: z.number(),
      command: z.string(),
      args: z.string(),
      context: z.any().optional()
    }))
    .mutation(({ input }) => processChatCommand(input)),
});

export type AppRouter = typeof appRouter;

async function start() {
  const port = process.env['SERVER_PORT'] || 2022;
  const server = createHTTPServer({
    middleware: (req, res, next) => {
      cors()(req, res, next);
    },
    router: appRouter,
    createContext() {
      return {};
    },
  });
  server.listen(port);
  console.log(`TRPC server listening at port: ${port}`);
  console.log('Available endpoints:');
  console.log('- User Management: createUser, getUser, getUserByEmail, updateUser');
  console.log('- Workspace Management: createWorkspace, getWorkspaces, getWorkspace');
  console.log('- Note Management: createNote, getNotes, getNote, updateNote');
  console.log('- Task Management: createTask, getTasks, getTask, updateTask');
  console.log('- Reminder Management: createReminder, getReminders, getReminder, updateReminder');
  console.log('- Agent Events: createAgentEvent, getAgentEvents, getAgentEvent, updateAgentEvent');
  console.log('- Meeting Features: transcribeAudio, finalizeMeeting');
  console.log('- Calendar Integration: createCalendarEvent');
  console.log('- Agent Actions: proposeAgentAction, confirmAgentAction');
  console.log('- Knowledge & Chat: searchKnowledge, processChatCommand');
}

start();