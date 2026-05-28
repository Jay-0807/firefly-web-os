import { Hourglass, CheckCircle2, CircleX, Bell } from 'lucide-react';
import { getTranslations } from 'next-intl/server';
import { formatRelativeTime, cn } from '@/lib/utils';
import { resolveLifecycleShape, type LifecycleInputs } from './lifecycle-capsule';

/**
 * ThreadStatusBar (Jobs critique P1 #4)
 *
 * Shown at the top of /messages/[threadId]. Answers "what am I doing here?"
 * in one sentence: "等 Alice 批准 · 已等 2h" / "需要你决定" / "已完成".
 *
 * Derived from the latest message in the thread.
 */

type LatestInput = LifecycleInputs & {
  createdAt: Date | string;
};

export async function ThreadStatusBar({
  latest,
  senderName,
  receiverName,
}: {
  latest: LatestInput;
  senderName: string | null;
  receiverName: string | null;
}) {
  const t = await getTranslations('messages.threadStatus');
  const shape = resolveLifecycleShape(latest);

  // Map shape.key → a fuller "current locus" sentence. Same state machine
  // as LifecycleCapsule, but the sentence is longer and includes a time.
  let tone: 'amber' | 'blue' | 'green' | 'red' | 'muted' = 'muted';
  let Icon: React.ElementType = Bell;
  let text = '';
  const rel = formatRelativeTime(latest.createdAt);

  switch (shape.key) {
    case 'needYourApproval':
      tone = 'amber';
      Icon = Hourglass;
      text = t('needYourApproval');
      break;
    case 'needSenderApproval':
      tone = 'amber';
      Icon = Hourglass;
      text = t('needSenderApproval', { name: senderName ?? '—', rel });
      break;
    case 'needYourAction':
      tone = 'blue';
      Icon = Bell;
      text = t('needYourAction');
      break;
    case 'awaitingReceiver':
      tone = 'blue';
      Icon = Hourglass;
      text = t('awaitingReceiver', { name: receiverName ?? '—', rel });
      break;
    case 'delivered':
      tone = 'green';
      Icon = CheckCircle2;
      text = t('delivered');
      break;
    case 'completed':
      tone = 'green';
      Icon = CheckCircle2;
      text = t('completed');
      break;
    case 'declined':
      tone = 'red';
      Icon = CircleX;
      text = t('declined');
      break;
    case 'cancelled':
      tone = 'muted';
      Icon = CircleX;
      text = t('cancelled');
      break;
  }

  const toneClass = {
    amber:
      'border-[color:var(--color-accent-amber)]/40 bg-[color:var(--color-accent-amber)]/10 text-[color:var(--color-accent-amber)]',
    blue: 'border-[color:var(--color-accent-blue)]/40 bg-[color:var(--color-accent-blue)]/10 text-[color:var(--color-accent-blue)]',
    green:
      'border-[color:var(--color-accent-green)]/40 bg-[color:var(--color-accent-green)]/10 text-[color:var(--color-accent-green)]',
    red: 'border-destructive/40 bg-destructive/10 text-destructive',
    muted: 'border-border bg-muted text-muted-foreground',
  }[tone];

  return (
    <div
      className={cn(
        'flex items-center gap-2 border-b px-6 py-2 text-sm',
        toneClass
      )}
    >
      <Icon className="size-4 shrink-0" strokeWidth={1.75} />
      <span className="font-medium">{text}</span>
    </div>
  );
}
