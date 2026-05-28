'use client';

import { AlertCircle, CheckCircle2, Clock, Loader2 } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';

// Visual representation of the 4-state embedding pipeline (design.md §4.7.1).
// Contract (polish-plan §7):
//   pending   → queued for embedding ("Queued")
//   embedding → vectors being generated ("Indexing…")
//   ready     → vectors written, searchable ("Searchable")
//   failed    → embedding service returned error ("Failed")
//
// Each state picks its own icon + color so scanning a list of cards tells
// you at a glance what's happening. The `pending` and `embedding` states are
// the user's signal that "yes, your file is still being processed" — no more
// guessing whether a freshly-created doc is retrievable.

export type KnowledgeStatus = 'pending' | 'embedding' | 'ready' | 'failed';

const STATE = {
  pending: {
    icon: Clock,
    spin: false,
    // Muted slate — conveys "waiting" without alarm.
    className: 'border-muted-foreground/30 bg-muted/40 text-muted-foreground',
  },
  embedding: {
    icon: Loader2,
    spin: true,
    // Amber — active work.
    className: 'border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300',
  },
  ready: {
    icon: CheckCircle2,
    spin: false,
    // Green — agent can now find this.
    className: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
  },
  failed: {
    icon: AlertCircle,
    spin: false,
    // Red — needs retry.
    className: 'border-destructive/40 bg-destructive/10 text-destructive',
  },
} as const;

export function KnowledgeStatusBadge({
  status,
  className,
}: {
  status: KnowledgeStatus;
  className?: string;
}) {
  const t = useTranslations('knowledge.status');
  const cfg = STATE[status];
  const Icon = cfg.icon;
  return (
    <Badge
      variant="outline"
      className={cn('gap-1 px-1.5 py-0 text-[10px] font-medium', cfg.className, className)}
    >
      <Icon
        className={cn('size-3', cfg.spin && 'animate-spin')}
        strokeWidth={2}
      />
      {t(status)}
    </Badge>
  );
}
