'use client';

import { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, GitBranch } from 'lucide-react';
import { useTranslations } from 'next-intl';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { useEventStream } from '@/lib/use-event-stream';
import { api } from '@/lib/api-client';

type Deadlock = {
  id: string;
  conversationThreadId: string;
  topic: string | null;
  roundsCount: number;
  participantEmployeeIds: string[];
  resolvedAt: string | null;
  createdAt: string;
  latestMessage: {
    id: string;
    summary: string | null;
    body: string | null;
    type: string;
  } | null;
};

export function DeadlockWatcher() {
  const t = useTranslations('deadlock');
  const [open, setOpen] = useState(false);
  const [current, setCurrent] = useState<Deadlock | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const loadOpenDeadlocks = useCallback(async () => {
    try {
      const list = await api.get<Deadlock[]>('/api/a2a/deadlocks');
      if (list.length > 0 && !open) {
        setCurrent(list[0]);
        setOpen(true);
      }
    } catch {
      /* ignore network blips */
    }
  }, [open]);

  useEffect(() => {
    void loadOpenDeadlocks();
  }, [loadOpenDeadlocks]);

  useEventStream(['a2a'], (evt) => {
    if (evt === 'a2a.deadlock_detected') void loadOpenDeadlocks();
  });

  async function resolve(action: 'accept_last' | 'drop' | 'escalate') {
    if (!current) return;
    setSubmitting(true);
    try {
      await api.post(`/api/a2a/deadlocks/${current.id}/resolve`, { action });
      setOpen(false);
      setCurrent(null);
      // Surface any remaining deadlocks
      void loadOpenDeadlocks();
    } catch {
      /* silent: surfaced by next poll if the deadlock persists */
    } finally {
      setSubmitting(false);
    }
  }

  if (!current) return null;

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent>
        <DialogHeader>
          <div className="mb-1 inline-flex items-center gap-2 text-primary">
            <AlertTriangle className="size-4" strokeWidth={1.75} />
            <span className="text-xs font-medium uppercase tracking-wide">{t('eyebrow')}</span>
          </div>
          <DialogTitle>{t('title')}</DialogTitle>
          <DialogDescription>{t('description', { rounds: current.roundsCount })}</DialogDescription>
        </DialogHeader>

        <div className="space-y-3 text-sm">
          <div className="rounded-md border bg-background p-3">
            <div className="mb-1 flex items-center gap-2 text-xs text-muted-foreground">
              <GitBranch className="size-3.5" strokeWidth={1.75} />
              {t('topic')}
            </div>
            <div className="font-medium">{current.topic ?? t('noTopic')}</div>
          </div>

          {current.latestMessage ? (
            <div className="rounded-md border bg-background p-3">
              <div className="mb-1 flex items-center gap-2 text-xs text-muted-foreground">
                {t('latestProposal')}
                <Badge variant="outline" className="uppercase">
                  {current.latestMessage.type}
                </Badge>
              </div>
              <div className="whitespace-pre-wrap">{current.latestMessage.summary}</div>
              {current.latestMessage.body ? (
                <div className="mt-1 text-xs text-muted-foreground whitespace-pre-wrap">
                  {current.latestMessage.body}
                </div>
              ) : null}
            </div>
          ) : null}
        </div>

        <DialogFooter className="pt-2">
          <Button variant="outline" onClick={() => resolve('drop')} disabled={submitting}>
            {t('dropThread')}
          </Button>
          <Button variant="secondary" onClick={() => resolve('escalate')} disabled={submitting}>
            {t('escalate')}
          </Button>
          <Button onClick={() => resolve('accept_last')} disabled={submitting}>
            {t('acceptLatest')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
