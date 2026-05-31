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

export type TranscriptChunk = {
  meetingId: string;
  round: number;
  speakerEmployeeId: string;
  chunk: string;
  isFinal: boolean;
};

export type EscalationOption = {
  label: 'A' | 'B' | 'C';
  text: string;
  risk: string;
  recommended: boolean;
};

export type Dissent = {
  byEmployeeId: string;
  reason: string;
};

export type EscalationData = {
  options: EscalationOption[];
  dissents: Dissent[];
  summonedEmployeeId: string;
};

export type PrecedentSlim = {
  id: string;
  question: string;
  chosenOption: { label: string; text: string };
  decidedByName: string;
  decidedAt: string;
};

export type CurrentMeeting = {
  meetingId: string;
  topic: string;
  participantIds: string[];
  status:
    | 'gathering'
    | 'discussing'
    | 'reporting'
    | 'completed'
    | 'escalated_pending'
    | 'escalated_resolved'
    | 'escalated_dismissed';
  transcript: TranscriptChunk[];
  reportArtifactId: string | null;
  report: ReportData | null;
  escalation: EscalationData | null; // M1 v4.11:升级时填充,拍板后清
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

  /* — M1 v4.11 决策记忆 — */
  precedents: PrecedentSlim[];

  /* — M2 v4.11 流程在长出来 — */
  matchedPrecedent: {
    meetingId: string;
    precedentId: string;
    precedentQuestion: string;
    chosenOption: { label: string; text: string };
    decidedByName: string;
    decidedAt: string;
    distance: number;
  } | null;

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
  appendTranscript: (chunk: TranscriptChunk) => void;
  completeMeeting: (report: ReportData) => void;
  clearMeeting: () => void;
  setEscalation: (e: EscalationData) => void;
  clearEscalation: () => void;
  setPrecedents: (ps: PrecedentSlim[]) => void;
  appendPrecedent: (p: PrecedentSlim) => void;
  removePrecedent: (id: string) => void;
  setMatchedPrecedent: (m: TheaterState['matchedPrecedent']) => void;
  clearMatchedPrecedent: () => void;
  selectedPrecedentId: string | null;
  setSelectedPrecedentId: (id: string | null) => void;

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

  precedents: [],
  matchedPrecedent: null,
  selectedPrecedentId: null,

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
    set((s) => {
      // 校验:transcript 必须属于当前会议(防止串场议题 SSE 污染)
      if (!s.currentMeeting || s.currentMeeting.meetingId !== chunk.meetingId) {
        return s;
      }
      return {
        currentMeeting: { ...s.currentMeeting, transcript: [...s.currentMeeting.transcript, chunk] },
      };
    }),

  completeMeeting: (report) =>
    set((s) => ({
      currentMeeting: s.currentMeeting
        ? { ...s.currentMeeting, status: 'completed', report }
        : null,
    })),

  clearMeeting: () => set({ currentMeeting: null }),

  setEscalation: (e) =>
    set((s) =>
      s.currentMeeting
        ? { currentMeeting: { ...s.currentMeeting, status: 'escalated_pending', escalation: e } }
        : { currentMeeting: null },
    ),

  clearEscalation: () =>
    set((s) =>
      s.currentMeeting
        ? { currentMeeting: { ...s.currentMeeting, escalation: null } }
        : { currentMeeting: null },
    ),

  setPrecedents: (ps) => set({ precedents: ps }),
  appendPrecedent: (p) =>
    set((s) =>
      // 按 id 去重:本地拍板后立即 append + SSE 也可能 append 同一条,防重复
      s.precedents.some((x) => x.id === p.id)
        ? s
        : { precedents: [p, ...s.precedents].slice(0, 20) },
    ),

  removePrecedent: (id) =>
    set((s) => ({ precedents: s.precedents.filter((p) => p.id !== id) })),

  setMatchedPrecedent: (m) => set({ matchedPrecedent: m }),
  clearMatchedPrecedent: () => set({ matchedPrecedent: null }),

  setSelectedPrecedentId: (id) => set({ selectedPrecedentId: id }),

  openDialogue: (partnerEmployeeId) => set({ dialogueOpen: true, dialoguePartnerId: partnerEmployeeId }),
  closeDialogue: () => set({ dialogueOpen: false, dialoguePartnerId: null }),

  setCursorOnEmployee: (employeeId) => set({ cursorOnEmployee: employeeId }),

  pushNudge: (n) => set((s) => ({ nudgeHistory: [...s.nudgeHistory, n].slice(-50) })),
}));
