'use client';

import { CircleAlert } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

type ActionType = 'review' | 'approval' | 'a2a-send' | 'a2a-accept' | 'escalation' | 'deadlock' | 'decomposition';

type ActionButton = {
  label: string;
  variant?: 'default' | 'destructive' | 'outline' | 'secondary' | 'ghost';
  onClick: () => void | Promise<void>;
  loading?: boolean;
};

type Props = {
  type: ActionType;
  title: string;
  description?: string;
  context?: React.ReactNode;
  aiSuggestion?: React.ReactNode;
  actions: ActionButton[];
  className?: string;
};

export function PendingActionCard({
  type: _type,
  title,
  description,
  context,
  aiSuggestion,
  actions,
  className,
}: Props) {
  return (
    <div
      className={cn(
        'relative rounded-md border border-l-4 border-l-primary bg-secondary/40 p-4 shadow-xs',
        className
      )}
    >
      <div className="flex items-start gap-3">
        <CircleAlert className="mt-0.5 size-4 shrink-0 text-primary" strokeWidth={1.75} />
        <div className="flex-1 space-y-2">
          <h3 className="text-sm font-semibold leading-tight">{title}</h3>
          {description ? <p className="text-sm text-muted-foreground">{description}</p> : null}

          {context ? (
            <div className="rounded-md bg-background p-3 text-sm">
              {context}
            </div>
          ) : null}

          {aiSuggestion ? (
            <div className="rounded-md border bg-card p-3 text-sm">
              <div className="mb-1 text-xs font-medium uppercase tracking-wide text-muted-foreground">
                AI Suggestion
              </div>
              {aiSuggestion}
            </div>
          ) : null}

          <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
            {actions.map((a, i) => (
              <Button
                key={i}
                variant={a.variant ?? (i === actions.length - 1 ? 'default' : 'outline')}
                size="sm"
                onClick={a.onClick}
                disabled={a.loading}
              >
                {a.label}
              </Button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
