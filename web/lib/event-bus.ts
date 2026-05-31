import 'server-only';
import type { ReportData } from '@/lib/theater/report-schema';

/**
 * In-memory event bus for SSE fanout.
 *
 * MVP-simple pub/sub — suitable for single-instance deployment. For multi-region
 * deployment (V0.2+), swap the implementation with Supabase Realtime Broadcast
 * or Redis pub/sub. The public API in this file is designed to stay the same.
 */

export type AppEvent =
  | { type: 'task.status_changed'; orgId: string; data: { taskId: string; oldStatus: string; newStatus: string; actorId: string } }
  | { type: 'task.submitted'; orgId: string; data: { taskId: string; employeeId: string } }
  | { type: 'review.ai_proposed'; orgId: string; data: { taskId: string; proposal: 'pass' | 'fail'; reason: string } }
  | { type: 'review.human_decided'; orgId: string; data: { taskId: string; decision: 'approve' | 'reject'; reviewerId: string } }
  | { type: 'review.failed'; orgId: string; data: { taskId: string; error: string } }
  | { type: 'a2a.message.created'; orgId: string; data: { messageId: string; threadId: string; senderEmployeeId: string; receiverEmployeeId: string; summary: string; type: string } }
  | { type: 'a2a.message.approved'; orgId: string; data: { messageId: string } }
  | { type: 'a2a.message.received'; orgId: string; data: { messageId: string; receiverEmployeeId: string } }
  | { type: 'a2a.deadlock_detected'; orgId: string; data: { threadId: string; participantEmployeeIds: string[]; rounds: number } }
  | { type: 'hitl.pending_action'; orgId: string; data: { actionId: string; actionType: string; employeeId: string; context: string } }
  | { type: 'agent.status_changed'; orgId: string; data: { agentId: string; status: string } }
  | { type: 'theater.agent.state'; orgId: string; data: { agentId: string; employeeId: string; state: 'idle' | 'working' | 'discussing' | 'overloaded' } }
  | { type: 'theater.nudge.sent'; orgId: string; data: { nudgeId: string; fromEmployeeId: string; toEmployeeId: string; message: string } }
  | { type: 'theater.meeting.gathering'; orgId: string; data: { meetingId: string; topic: string; participantIds: string[] } }
  | { type: 'theater.meeting.transcript'; orgId: string; data: { meetingId: string; round: number; speakerEmployeeId: string; chunk: string; isFinal: boolean } }
  | { type: 'theater.meeting.completed'; orgId: string; data: { meetingId: string; report: ReportData } }
  | { type: 'theater.meeting.failed'; orgId: string; data: { meetingId: string; error: string } }
  | {
      type: 'theater.meeting.escalated';
      orgId: string;
      data: {
        meetingId: string;
        options: Array<{ label: 'A' | 'B' | 'C'; text: string; risk: string; recommended: boolean }>;
        dissents: Array<{ byEmployeeId: string; reason: string }>;
        summonedEmployeeId: string;
      };
    }
  | {
      type: 'theater.decision.recorded';
      orgId: string;
      data: {
        meetingId: string;
        precedentId: string;
        question: string;
        chosenOption: { label: string; text: string };
        decidedByName: string;
      };
    }
  | {
      type: 'theater.meeting.precedent_applied';
      orgId: string;
      data: {
        meetingId: string;
        precedentId: string;
        precedentQuestion: string;
        chosenOption: { label: string; text: string };
        decidedByName: string;
        decidedAt: string;
        distance: number;
      };
    }
  | { type: 'theater.overload.failed'; orgId: string; data: { error: string } }
  | { type: 'theater.overtime.walking'; orgId: string; data: { requestId: string; fromEmployeeId: string } }
  | { type: 'theater.overtime.decided'; orgId: string; data: { requestId: string; decision: 'approve' | 'reject' } }
  | { type: 'employee.notification'; orgId: string; data: { toEmployeeId: string; message: string; severity: 'info' | 'warn' } };

type Subscriber = (event: AppEvent) => void;

const subscribers = new Map<string, Set<Subscriber>>();

function keyFor(orgId: string, channels: string[]): string {
  return `${orgId}::${channels.sort().join(',')}`;
}

export function subscribe(orgId: string, channels: string[], fn: Subscriber): () => void {
  const k = keyFor(orgId, channels);
  if (!subscribers.has(k)) subscribers.set(k, new Set());
  subscribers.get(k)!.add(fn);
  return () => {
    subscribers.get(k)?.delete(fn);
    if (subscribers.get(k)?.size === 0) subscribers.delete(k);
  };
}

export function publish(event: AppEvent) {
  const eventTopDomain = event.type.split('.')[0];
  for (const [k, set] of subscribers) {
    const [orgId, channelStr] = k.split('::');
    if (orgId !== event.orgId) continue;
    const channels = channelStr.split(',').filter(Boolean);
    if (channels.length === 0 || channels.includes(eventTopDomain)) {
      for (const fn of set) fn(event);
    }
  }
}
