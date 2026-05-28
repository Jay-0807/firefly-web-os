'use client';

import { Check, Clock, CircleX, ArrowRightCircle, Send } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { cn } from '@/lib/utils';

/**
 * LifecycleCapsule (Jobs critique P0 #2)
 *
 * Replaces the sender/receiver double-badge Cartesian product with a single
 * lifecycle pill. One state machine, one label, one color. The viewer's
 * employeeId turns "待对方处理" into "等你处理" and "待对方批准" into "待你批准".
 *
 * State machine:
 *   sender=pending                          → 待你批准 / 待 X 批准   (warning)
 *   sender=rejected                         → 已取消                  (muted)
 *   sender=approved|auto, no receiverAction → 已送达                  (success)
 *   sender=approved|auto, receiver=pending  → 等你处理 / 待对方处理   (info)
 *   sender=approved|auto, receiver=accepted → 已完成                  (success)
 *   sender=approved|auto, receiver=rejected → 对方已拒               (destructive)
 */

export type LifecycleInputs = {
  senderApprovalStatus: string | null;
  receiverActionStatus: string | null;
  receiverActionRequired: boolean | null;
  senderEmployeeId: string | null;
  receiverEmployeeId: string | null;
  currentEmployeeId: string | null;
};

type Variant = 'warning' | 'info' | 'success' | 'destructive' | 'muted';

type Shape = { key: string; variant: Variant; icon: React.ElementType };

export function resolveLifecycleShape(input: LifecycleInputs): Shape {
  const { senderApprovalStatus, receiverActionStatus, receiverActionRequired } = input;
  const isSenderMe = input.currentEmployeeId !== null && input.senderEmployeeId === input.currentEmployeeId;
  const isReceiverMe = input.currentEmployeeId !== null && input.receiverEmployeeId === input.currentEmployeeId;

  if (senderApprovalStatus === 'pending') {
    return {
      key: isSenderMe ? 'needYourApproval' : 'needSenderApproval',
      variant: 'warning',
      icon: Clock,
    };
  }
  if (senderApprovalStatus === 'rejected') {
    return { key: 'cancelled', variant: 'muted', icon: CircleX };
  }

  // Past sender gate
  if (!receiverActionRequired) {
    return { key: 'delivered', variant: 'success', icon: Send };
  }
  if (receiverActionStatus === 'pending') {
    return {
      key: isReceiverMe ? 'needYourAction' : 'awaitingReceiver',
      variant: 'info',
      icon: ArrowRightCircle,
    };
  }
  if (receiverActionStatus === 'accepted') {
    return { key: 'completed', variant: 'success', icon: Check };
  }
  if (receiverActionStatus === 'rejected') {
    return { key: 'declined', variant: 'destructive', icon: CircleX };
  }
  // Fallback (shouldn't reach)
  return { key: 'delivered', variant: 'success', icon: Send };
}

const variantClass: Record<Variant, string> = {
  warning:
    'border-[color:var(--color-accent-amber)]/40 bg-[color:var(--color-accent-amber)]/10 text-[color:var(--color-accent-amber)]',
  info: 'border-[color:var(--color-accent-blue)]/40 bg-[color:var(--color-accent-blue)]/10 text-[color:var(--color-accent-blue)]',
  success:
    'border-[color:var(--color-accent-green)]/40 bg-[color:var(--color-accent-green)]/10 text-[color:var(--color-accent-green)]',
  destructive: 'border-destructive/40 bg-destructive/10 text-destructive',
  muted: 'border-border bg-muted text-muted-foreground',
};

export function LifecycleCapsule({
  input,
  counterpartName,
  className,
}: {
  input: LifecycleInputs;
  /** Display name of the other party (used when the shape is "等 X 批准" / "待对方处理"). */
  counterpartName?: string | null;
  className?: string;
}) {
  const t = useTranslations('messages.lifecycle');
  const shape = resolveLifecycleShape(input);
  const Icon = shape.icon;

  // Message keys that take a {name} var fall back gracefully if counterpartName is missing.
  const label = (() => {
    if (shape.key === 'needSenderApproval' || shape.key === 'awaitingReceiver') {
      return t(shape.key, { name: counterpartName ?? '—' });
    }
    return t(shape.key);
  })();

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium leading-none',
        variantClass[shape.variant],
        className
      )}
    >
      <Icon className="size-3" strokeWidth={2} />
      {label}
    </span>
  );
}
