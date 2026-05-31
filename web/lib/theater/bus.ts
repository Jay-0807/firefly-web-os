import { EventEmitter } from 'events';
import type { ReportData } from './report-schema';

export type TheaterEventMap = {
  'agent:state-changed': { agentId: string; employeeId: string; state: AgentState };
  'meeting:gathering': { meetingId: string; participantIds: string[]; topic: string };
  'meeting:transcript': { meetingId: string; round: number; speakerEmployeeId: string; chunk: string; isFinal: boolean };
  'meeting:completed': { meetingId: string; report: ReportData };
  'nudge:request': { targetEmployeeId: string };
  'nudge:sent': { nudgeId: string; toEmployeeId: string };
  'overtime:walking': { requestId: string; fromEmployeeId: string };
  'overtime:decided': { requestId: string; decision: 'approve' | 'reject' };
  'task:state-changed': { taskId: string; status: 'pending' | 'in_progress' | 'completed'; assignedToEmployeeId: string };
  'dialogue:open': { partnerEmployeeId: string };
  'dialogue:close': void;
  'whip:click': { targetEmployeeId: string };
  'meeting:approach-room': void;
  'meeting:leave-room': void;
  'character:highlight': { employeeId: string };
  // M1 v4.11 决策记忆
  'meeting:escalated': { meetingId: string; summonedEmployeeId: string };
  'decision:recorded': { precedentId: string; meetingId: string };
};

export type AgentState = 'idle' | 'working' | 'discussing' | 'overloaded';

class TheaterBus {
  private emitter = new EventEmitter();

  constructor() {
    this.emitter.setMaxListeners(50);
  }

  emit<K extends keyof TheaterEventMap>(event: K, payload: TheaterEventMap[K]) {
    this.emitter.emit(event, payload);
  }

  on<K extends keyof TheaterEventMap>(event: K, handler: (payload: TheaterEventMap[K]) => void): () => void {
    this.emitter.on(event, handler as (...args: unknown[]) => void);
    return () => this.off(event, handler);
  }

  off<K extends keyof TheaterEventMap>(event: K, handler: (payload: TheaterEventMap[K]) => void) {
    this.emitter.off(event, handler as (...args: unknown[]) => void);
  }

  removeAllListeners() {
    this.emitter.removeAllListeners();
  }
}

let _bus: TheaterBus | null = null;

export function getTheaterBus(): TheaterBus {
  if (typeof window === 'undefined') {
    return new TheaterBus();
  }
  if (!_bus) {
    _bus = new TheaterBus();
    (window as unknown as { __theaterBus?: TheaterBus }).__theaterBus = _bus;
  }
  return _bus;
}
