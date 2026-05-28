'use client';

import { useEffect, useRef } from 'react';

export type StreamHandler = (eventType: string, data: unknown) => void;

export function useEventStream(channels: string[], handler: StreamHandler) {
  const handlerRef = useRef(handler);
  handlerRef.current = handler;

  useEffect(() => {
    const url = `/api/events/stream${channels.length ? `?channels=${channels.join(',')}` : ''}`;
    const es = new EventSource(url, { withCredentials: true });

    const known = [
      'task.status_changed',
      'task.submitted',
      'review.ai_proposed',
      'review.human_decided',
      // P0/F2: surface Inngest onFailure signals so UI doesn't quietly
      // leave tasks stuck in `under_review`/`discussing` when LLM throttles.
      'review.failed',
      'theater.meeting.failed',
      'theater.overload.failed',
      'a2a.message.created',
      'a2a.message.approved',
      'a2a.message.received',
      'a2a.deadlock_detected',
      'hitl.pending_action',
      'agent.status_changed',
      'hello',
    ];
    known.forEach((name) => {
      es.addEventListener(name, (ev) => {
        try {
          const data = JSON.parse((ev as MessageEvent).data);
          handlerRef.current(name, data);
        } catch {
          /* ignore malformed */
        }
      });
    });

    es.onerror = () => {
      // Browser auto-reconnects; no action needed here.
    };

    return () => es.close();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [channels.join(',')]);
}
