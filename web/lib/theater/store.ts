import { create } from 'zustand';
import type { AgentState } from './bus';
import type { ReportData } from './report-schema';

export type EmployeeSlim = {
  id: string;
  name: string;
  title: string;
  departmentId: string | null;
  agentId: string;
  agentDisplayName: string;
  characterSpriteId: string;
  state: AgentState;
  currentTaskCount: number;
};

export type DepartmentSlim = {
  id: string;
  slug: string;
  nameZh: string;
  roomSpriteId: string;
  memberEmployeeIds: string[];
};

export type TaskSlim = {
  id: string;
  title: string;
  status: 'pending' | 'in_progress' | 'completed';
  assignedToEmployeeId: string;
  progress?: number;
  deadline?: string;
  createdAt: string;
};

export type ConversationSlim = {
  id: string;
  kind: 'dialogue' | 'meeting';
  partnerEmployeeId?: string;
  topic?: string;
  messageCount: number;
  lastActiveAt: string;
};

export type NudgeEvent = {
  id: string;
  fromEmployeeId: string;
  toEmployeeId: string;
  text: string;
  ts: string;
};

export type ViewerInfo = {
  employeeId: string;
  employeeName: string;
  title: string;
  avatarFileId: string | null;
  isCEO: boolean;
};

export type CurrentMeeting = {
  meetingId: string;
  topic: string;
  participantIds: string[];
  status: 'gathering' | 'discussing' | 'reporting' | 'completed';
  transcript: Array<{ round: number; speakerEmployeeId: string; chunk: string; isFinal: boolean }>;
  reportArtifactId: string | null;
  report: ReportData | null; // iter v4.10:结构化报告对象,completed 时由 SSE 填充
} | null;

type TheaterState = {
  /* — bootstrap — */
  viewer: ViewerInfo | null;
  employees: Record<string, EmployeeSlim>;
  departments: Record<string, DepartmentSlim>;
  tasks: Record<string, TaskSlim>;
  conversations: ConversationSlim[];

  /* — runtime — */
  highlightedEmployeeId: string | null;
  currentMeeting: CurrentMeeting;
  dialogueOpen: boolean;
  dialoguePartnerId: string | null;
  whipMode: boolean;
  cursorOnEmployee: string | null;
  nudgeHistory: NudgeEvent[];

  /* — async lifecycle — */
  bootstrapped: boolean;
  bootstrapError: string | null;

  /* — actions — */
  setBootstrap: (payload: {
    viewer: ViewerInfo;
    employees: EmployeeSlim[];
    departments: DepartmentSlim[];
    tasks: TaskSlim[];
    conversations: ConversationSlim[];
  }) => void;
  setBootstrapError: (msg: string) => void;

  patchEmployeeState: (employeeId: string, state: AgentState) => void;
  patchTaskStatus: (taskId: string, status: TaskSlim['status']) => void;

  highlightEmployee: (employeeId: string | null) => void;

  startMeeting: (m: NonNullable<CurrentMeeting>) => void;
  appendTranscript: (chunk: { round: number; speakerEmployeeId: string; chunk: string; isFinal: boolean }) => void;
  completeMeeting: (report: ReportData) => void;
  clearMeeting: () => void;

  openDialogue: (partnerEmployeeId: string) => void;
  closeDialogue: () => void;

  setCursorOnEmployee: (employeeId: string | null) => void;

  pushNudge: (n: NudgeEvent) => void;
};

export const useTheaterStore = create<TheaterState>((set) => ({
  viewer: null,
  employees: {},
  departments: {},
  tasks: {},
  conversations: [],

  highlightedEmployeeId: null,
  currentMeeting: null,
  dialogueOpen: false,
  dialoguePartnerId: null,
  whipMode: false,
  cursorOnEmployee: null,
  nudgeHistory: [],

  bootstrapped: false,
  bootstrapError: null,

  setBootstrap: (payload) =>
    set({
      viewer: payload.viewer,
      employees: Object.fromEntries(payload.employees.map((e) => [e.id, e])),
      departments: Object.fromEntries(payload.departments.map((d) => [d.id, d])),
      tasks: Object.fromEntries(payload.tasks.map((t) => [t.id, t])),
      conversations: payload.conversations,
      whipMode: payload.viewer.isCEO,
      bootstrapped: true,
      bootstrapError: null,
    }),

  setBootstrapError: (msg) => set({ bootstrapError: msg }),

  patchEmployeeState: (employeeId, state) =>
    set((s) => ({
      employees: s.employees[employeeId]
        ? { ...s.employees, [employeeId]: { ...s.employees[employeeId], state } }
        : s.employees,
    })),

  patchTaskStatus: (taskId, status) =>
    set((s) => ({
      tasks: s.tasks[taskId] ? { ...s.tasks, [taskId]: { ...s.tasks[taskId], status } } : s.tasks,
    })),

  highlightEmployee: (employeeId) => set({ highlightedEmployeeId: employeeId }),

  startMeeting: (m) => set({ currentMeeting: m }),

  appendTranscript: (chunk) =>
    set((s) => ({
      currentMeeting: s.currentMeeting
        ? { ...s.currentMeeting, transcript: [...s.currentMeeting.transcript, chunk] }
        : null,
    })),

  completeMeeting: (report) =>
    set((s) => ({
      currentMeeting: s.currentMeeting
        ? { ...s.currentMeeting, status: 'completed', report }
        : null,
    })),

  clearMeeting: () => set({ currentMeeting: null }),

  openDialogue: (partnerEmployeeId) => set({ dialogueOpen: true, dialoguePartnerId: partnerEmployeeId }),
  closeDialogue: () => set({ dialogueOpen: false, dialoguePartnerId: null }),

  setCursorOnEmployee: (employeeId) => set({ cursorOnEmployee: employeeId }),

  pushNudge: (n) => set((s) => ({ nudgeHistory: [...s.nudgeHistory, n].slice(-50) })),
}));
