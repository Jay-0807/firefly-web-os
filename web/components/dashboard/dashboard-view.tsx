'use client';

import { useEffect, useState, useCallback } from 'react';
import Link from 'next/link';
import {
  Users,
  ClipboardList,
  CircleCheck,
  AlertCircle,
  MessagesSquare,
  AlertTriangle,
  RotateCw,
  Sparkles,
  ArrowRight,
  TrendingUp,
  TrendingDown,
  Minus,
} from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useEventStream } from '@/lib/use-event-stream';
import { cn } from '@/lib/utils';
import { api } from '@/lib/api-client';
import { TaskFlowGraph, type TaskFlowRange } from './task-flow-graph';
import { Sparkline } from './sparkline';

type Metric = {
  activeAgents: number;
  tasksToday: number;
  underReview: number;
  completedTotal: number;
  a2aPendingSender: number;
  a2aPendingReceiver: number;
};

type StatsResponse = {
  current: Metric;
  previous: Metric;
  sparklines: {
    tasksToday: number[];
    completedTotal: number[];
    underReview: number[];
    activeAgents: number[];
  };
};

type LoadState = 'loading' | 'ready' | 'error';

export function DashboardView() {
  const t = useTranslations('dashboard');
  const [stats, setStats] = useState<StatsResponse | null>(null);
  const [state, setState] = useState<LoadState>('loading');
  const [taskFlowRange, setTaskFlowRange] = useState<TaskFlowRange>('7d');

  const load = useCallback(async () => {
    try {
      const data = await api.get<StatsResponse>('/api/dashboard/stats');
      setStats(data);
      setState('ready');
    } catch {
      setState('error');
    }
  }, []);

  useEffect(() => void load(), [load]);

  useEventStream(['task', 'a2a', 'review', 'agent'], () => {
    void load();
  });

  const cur = stats?.current;
  const prev = stats?.previous;
  const sparks = stats?.sparklines;

  // Zero-state detection covers the "new user sees a wall of zeros" problem.
  const isZeroActivity =
    state === 'ready' &&
    cur !== undefined &&
    cur.activeAgents === 0 &&
    cur.tasksToday === 0 &&
    cur.underReview === 0 &&
    cur.completedTotal === 0 &&
    cur.a2aPendingSender === 0 &&
    cur.a2aPendingReceiver === 0;

  const loading = state === 'loading';

  return (
    <div className="flex h-full flex-col">
      {/* Jobs §4.1 (P0): align h1 with /organization and /my-agent (text-lg). */}
      {/* Round 2 Jobs P0 #5: promote a2aNote from card-footnote to page-level subtitle. */}
      <header className="flex h-14 shrink-0 items-center justify-between border-b bg-card px-6">
        <div className="min-w-0">
          <h1 className="font-serif text-lg leading-tight tracking-tight">{t('title')}</h1>
          <p className="truncate text-[11px] italic text-muted-foreground">{t('a2aNote')}</p>
        </div>
      </header>

      <div className="flex-1 overflow-auto p-6">
        {state === 'error' ? (
          <div className="mb-6 flex items-start gap-3 rounded-lg border border-destructive/40 bg-destructive/5 p-4">
            <AlertTriangle className="mt-0.5 size-4 shrink-0 text-destructive" strokeWidth={1.75} />
            <div className="flex-1 text-sm">
              <p className="font-medium text-destructive">{t('errorTitle')}</p>
              <p className="text-xs text-muted-foreground">{t('errorBody')}</p>
            </div>
            <Button
              size="sm"
              variant="outline"
              className="h-7 gap-1 text-xs"
              onClick={() => {
                setState('loading');
                void load();
              }}
            >
              <RotateCw className="size-3" strokeWidth={1.75} /> {t('retry')}
            </Button>
          </div>
        ) : null}

        {isZeroActivity ? (
          <div className="mb-6 flex items-start gap-3 rounded-lg border border-primary/30 bg-primary/5 p-4">
            <Sparkles className="mt-0.5 size-4 shrink-0 text-primary" strokeWidth={1.75} />
            <div className="flex-1 text-sm">
              <p className="font-medium">{t('zeroStateTitle')}</p>
              <p className="text-xs text-muted-foreground">{t('zeroStateBody')}</p>
            </div>
            <Button asChild size="sm" variant="default" className="h-7 gap-1 text-xs">
              <Link href="/organization">
                {t('zeroStateCta')} <ArrowRight className="size-3" strokeWidth={1.75} />
              </Link>
            </Button>
          </div>
        ) : null}

        {/* Round 2: 5 stat cards (A2A compressed into one) + TaskFlow spanning 3 cols. */}
        <div className="grid grid-cols-1 gap-6 md:grid-cols-5">
          <StatCard
            Icon={Users}
            label={t('statActiveAgents')}
            value={cur?.activeAgents}
            prev={prev?.activeAgents}
            sparkline={sparks?.activeAgents}
            loading={loading}
            href="/organization"
            accent="var(--color-firefly-glow)"
          />
          <StatCard
            Icon={ClipboardList}
            label={t('statTasksToday')}
            value={cur?.tasksToday}
            prev={prev?.tasksToday}
            sparkline={sparks?.tasksToday}
            loading={loading}
            href="/my-agent"
          />
          <StatCard
            Icon={AlertCircle}
            label={t('statUnderReview')}
            value={cur?.underReview}
            prev={prev?.underReview}
            sparkline={sparks?.underReview}
            loading={loading}
            href="/messages"
            accent="var(--color-accent-amber)"
          />
          <StatCard
            Icon={CircleCheck}
            label={t('statCompletedTotal')}
            value={cur?.completedTotal}
            prev={prev?.completedTotal}
            sparkline={sparks?.completedTotal}
            loading={loading}
            href="/my-agent"
            accent="var(--color-accent-green)"
          />
          {/* Round 2 P1 #6: A2A panel compressed into a single stat card
              (sender + receiver shown as one composite value), freeing a col
              for TaskFlow. Click → /messages. */}
          <A2aStatCard
            sender={cur?.a2aPendingSender}
            receiver={cur?.a2aPendingReceiver}
            loading={loading}
          />

          <div className="md:col-span-5">
            <TaskFlowGraph range={taskFlowRange} onRangeChange={setTaskFlowRange} />
          </div>
        </div>
      </div>
    </div>
  );
}

type StatCardHref = '/organization' | '/my-agent' | '/messages' | '/workflows' | '/knowledge' | '/skills' | '/settings';

function StatCard({
  Icon,
  label,
  value,
  prev,
  sparkline,
  loading,
  href,
  accent,
}: {
  Icon: React.ElementType;
  label: string;
  value: number | undefined;
  prev: number | undefined;
  sparkline: number[] | undefined;
  loading: boolean;
  href?: StatCardHref;
  accent?: string;
}) {
  const body = (
    <CardContent className="relative p-5">
      <div className="flex items-center justify-between">
        <span className="text-xs uppercase tracking-wide text-muted-foreground">{label}</span>
        <Icon className="size-4 text-muted-foreground" strokeWidth={1.75} />
      </div>
      {loading ? (
        <Skeleton className="mt-2 h-9 w-20" />
      ) : (
        <div className="mt-2 flex items-end gap-2">
          <div
            className="font-serif text-4xl leading-none tracking-tight"
            style={accent ? { color: accent } : undefined}
          >
            {value ?? '—'}
          </div>
          <TrendBadge value={value} prev={prev} />
        </div>
      )}
      {!loading && sparkline && sparkline.length > 0 ? (
        <div
          className="pointer-events-none absolute bottom-3 right-3"
          style={accent ? { color: accent } : undefined}
        >
          <Sparkline data={sparkline} />
        </div>
      ) : null}
    </CardContent>
  );

  if (href) {
    return (
      <Link
        href={href}
        className="rounded-lg outline-none transition-shadow focus-visible:ring-2 focus-visible:ring-ring"
      >
        <Card className="h-full cursor-pointer transition-colors hover:border-primary/40 hover:bg-card/80">
          {body}
        </Card>
      </Link>
    );
  }
  return <Card>{body}</Card>;
}

function A2aStatCard({
  sender,
  receiver,
  loading,
}: {
  sender: number | undefined;
  receiver: number | undefined;
  loading: boolean;
}) {
  const t = useTranslations('dashboard');
  return (
    <Link
      href="/messages"
      className="rounded-lg outline-none transition-shadow focus-visible:ring-2 focus-visible:ring-ring"
    >
      <Card className="h-full cursor-pointer transition-colors hover:border-primary/40 hover:bg-card/80">
        <CardContent className="relative p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs uppercase tracking-wide text-muted-foreground">{t('a2aStatLabel')}</span>
            <MessagesSquare className="size-4 text-muted-foreground" strokeWidth={1.75} />
          </div>
          {loading ? (
            <Skeleton className="mt-2 h-9 w-24" />
          ) : (
            <>
              <div className="mt-2 flex items-baseline gap-2">
                <span className="font-serif text-4xl leading-none tracking-tight text-primary">{sender ?? 0}</span>
                <span className="text-xl text-muted-foreground">·</span>
                <span className="font-serif text-4xl leading-none tracking-tight">{receiver ?? 0}</span>
              </div>
              <div className="mt-1.5 text-[11px] text-muted-foreground">{t('a2aStatSub')}</div>
            </>
          )}
        </CardContent>
      </Card>
    </Link>
  );
}

function TrendBadge({ value, prev }: { value: number | undefined; prev: number | undefined }) {
  const t = useTranslations('dashboard');
  if (value === undefined || prev === undefined) return null;
  const delta = value - prev;
  if (delta === 0) {
    return (
      <span
        className="inline-flex items-center gap-0.5 pb-1 text-[11px] text-muted-foreground"
        aria-label={t('trendFlat')}
      >
        <Minus className="size-3" strokeWidth={1.75} />
        <span>{t('trendVsYesterday')}</span>
      </span>
    );
  }
  const isUp = delta > 0;
  // "up" is not always good (e.g. underReview rising is bad) — so we use
  // neutral theme colors instead of red/green. The arrow + absolute delta
  // tell the user direction; interpretation is theirs.
  return (
    <span
      className={cn(
        'inline-flex items-center gap-0.5 pb-1 text-[11px]',
        isUp ? 'text-[var(--color-accent-green)]' : 'text-muted-foreground'
      )}
      aria-label={isUp ? t('trendUp') : t('trendDown')}
    >
      {isUp ? (
        <TrendingUp className="size-3" strokeWidth={1.75} />
      ) : (
        <TrendingDown className="size-3" strokeWidth={1.75} />
      )}
      <span>
        {isUp ? '+' : ''}
        {delta} {t('trendVsYesterday')}
      </span>
    </span>
  );
}
