'use client';

import { toast } from 'sonner';
import { useTheaterStore } from './store';
import { getTheaterBus } from './bus';

let _source: EventSource | null = null;

export function startTheaterSSE() {
  if (typeof window === 'undefined') return () => {};
  if (_source) return () => stopTheaterSSE();

  const bus = getTheaterBus();
  const source = new EventSource('/api/theater/stream');
  _source = source;

  source.addEventListener('theater.agent.state', (e) => {
    try {
      const data = JSON.parse((e as MessageEvent).data) as {
        agentId: string;
        employeeId: string;
        state: 'idle' | 'working' | 'discussing' | 'overloaded';
      };
      useTheaterStore.getState().patchEmployeeState(data.employeeId, data.state);
      bus.emit('agent:state-changed', { agentId: data.agentId, employeeId: data.employeeId, state: data.state });
    } catch {
      // ignore
    }
  });

  source.addEventListener('theater.nudge.sent', (e) => {
    try {
      const data = JSON.parse((e as MessageEvent).data) as {
        nudgeId: string;
        fromEmployeeId: string;
        toEmployeeId: string;
        message: string;
      };
      bus.emit('nudge:sent', { nudgeId: data.nudgeId, toEmployeeId: data.toEmployeeId });
    } catch {
      // ignore
    }
  });

  source.addEventListener('theater.meeting.gathering', (e) => {
    try {
      const data = JSON.parse((e as MessageEvent).data) as {
        meetingId: string;
        topic: string;
        participantIds: string[];
      };
      bus.emit('meeting:gathering', data);
    } catch {
      // ignore
    }
  });

  source.addEventListener('theater.meeting.transcript', (e) => {
    try {
      const data = JSON.parse((e as MessageEvent).data) as {
        meetingId: string;
        round: number;
        speakerEmployeeId: string;
        chunk: string;
        isFinal: boolean;
      };
      useTheaterStore.getState().appendTranscript(data);
      bus.emit('meeting:transcript', data);
    } catch {
      // ignore
    }
  });

  source.addEventListener('theater.overtime.walking', (e) => {
    try {
      const data = JSON.parse((e as MessageEvent).data) as { requestId: string; fromEmployeeId: string };
      bus.emit('overtime:walking', data);
    } catch {
      // ignore
    }
  });

  source.addEventListener('theater.overtime.decided', (e) => {
    try {
      const data = JSON.parse((e as MessageEvent).data) as { requestId: string; decision: 'approve' | 'reject' };
      bus.emit('overtime:decided', data);
    } catch {
      // ignore
    }
  });

  source.addEventListener('theater.meeting.precedent_applied', (e) => {
    try {
      const data = JSON.parse((e as MessageEvent).data) as {
        meetingId: string;
        precedentId: string;
        precedentQuestion: string;
        chosenOption: { label: string; text: string };
        decidedByName: string;
        decidedAt: string;
        distance: number;
      };
      useTheaterStore.getState().setMatchedPrecedent(data);
      // 8 秒自动清(给玩家时间看)
      setTimeout(() => {
        const current = useTheaterStore.getState().matchedPrecedent;
        if (current?.meetingId === data.meetingId) {
          useTheaterStore.getState().clearMatchedPrecedent();
        }
      }, 8000);
    } catch {
      // ignore
    }
  });

  source.addEventListener('theater.meeting.escalated', (e) => {
    try {
      const data = JSON.parse((e as MessageEvent).data) as {
        meetingId: string;
        options: import('./store').EscalationOption[];
        dissents: import('./store').Dissent[];
        summonedEmployeeId: string;
      };
      useTheaterStore.getState().setEscalation({
        options: data.options,
        dissents: data.dissents,
        summonedEmployeeId: data.summonedEmployeeId,
      });
      bus.emit('meeting:escalated', {
        meetingId: data.meetingId,
        summonedEmployeeId: data.summonedEmployeeId,
      });
    } catch {
      // ignore
    }
  });

  source.addEventListener('theater.decision.recorded', (e) => {
    try {
      const data = JSON.parse((e as MessageEvent).data) as {
        meetingId: string;
        precedentId: string;
        question: string;
        chosenOption: { label: string; text: string };
        decidedByName: string;
      };
      const store = useTheaterStore.getState();
      store.appendPrecedent({
        id: data.precedentId,
        question: data.question,
        chosenOption: data.chosenOption,
        decidedByName: data.decidedByName,
        decidedAt: new Date().toISOString(),
      });
      store.clearEscalation();
      bus.emit('decision:recorded', {
        precedentId: data.precedentId,
        meetingId: data.meetingId,
      });
    } catch {
      // ignore
    }
  });

  source.addEventListener('theater.meeting.completed', (e) => {
    try {
      const data = JSON.parse((e as MessageEvent).data) as {
        meetingId: string;
        report: import('./report-schema').ReportData;
      };
      useTheaterStore.getState().completeMeeting(data.report);
      bus.emit('meeting:completed', data);
    } catch {
      // ignore
    }
  });

  // 全局通知 — 服务端已按 toEmployeeId 过滤,收到的就是给我的
  source.addEventListener('employee.notification', (e) => {
    try {
      const data = JSON.parse((e as MessageEvent).data) as {
        toEmployeeId: string;
        message: string;
        severity: 'info' | 'warn';
      };
      const opts = { description: '点这里查看详情', duration: 5000 };
      if (data.severity === 'warn') {
        toast.warning(data.message, opts);
      } else {
        toast(data.message, opts);
      }
    } catch {
      // ignore
    }
  });

  source.onerror = () => {
    // EventSource auto-reconnects; nothing to do
  };

  return () => stopTheaterSSE();
}

export function stopTheaterSSE() {
  if (_source) {
    _source.close();
    _source = null;
  }
}
