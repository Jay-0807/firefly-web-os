'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  MessagesSquare,
  Filter,
  AlertTriangle,
  RotateCw,
  Check,
  X,
  Inbox,
  Hourglass,
  Bell,
  ChevronDown,
} from 'lucide-react';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
} from '@/components/ui/dropdown-menu';
import { useEventStream } from '@/lib/use-event-stream';
import { cn, formatRelativeTime } from '@/lib/utils';
import { LifecycleCapsule } from '@/components/messages/lifecycle-capsule';
import { api } from '@/lib/api-client';

type A2AType = 'inform' | 'sync' | 'request' | 'commit' | 'handoff' | 'escalate' | 'block';

type A2AMessage = {
  id: string;
  type: A2AType;
  summary: string | null;
  senderEmployeeId: string | null;
  receiverEmployeeId: string | null;
  senderApprovalStatus: string | null;
  receiverActionStatus: string | null;
  receiverActionRequired: boolean | null;
  conversationThreadId: string;
  createdAt: string;
};

type InboxPayload = {
  viewerEmployeeId: string;
  pendingSenderApproval: A2AMessage[];
  pendingReceiverAction: A2AMessage[];
  recent: A2AMessage[];
};

const ALL_TYPES: A2AType[] = [
  'inform',
  'sync',
  'request',
  'commit',
  'handoff',
  'escalate',
  'block',
];

type Bucket = 'approval' | 'action' | 'notifications';
type LoadState = 'loading' | 'ready' | 'error';
const PAGE_SIZE = 50;
const LAST_SEEN_KEY = 'messages:lastSeenAt';

export default function MessagesPage() {
  const t = useTranslations('messages');
  const [inbox, setInbox] = useState<InboxPayload>({
    viewerEmployeeId: '',
    pendingSenderApproval: [],
    pendingReceiverAction: [],
    recent: [],
  });
  const [bucket, setBucket] = useState<Bucket | null>(null);
  const [typeFilter, setTypeFilter] = useState<Set<A2AType>>(new Set());
  const [search, setSearch] = useState('');
  const [state, setState] = useState<LoadState>('loading');
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [bulkBusy, setBulkBusy] = useState(false);
  const [flashingIds, setFlashingIds] = useState<Set<string>>(new Set());

  // lastSeenAt: committed only on page-leave so that messages marked "new" on
  // this visit stay marked until the user leaves.
  const lastSeenAtRef = useRef<string>(
    typeof window !== 'undefined' ? localStorage.getItem(LAST_SEEN_KEY) ?? '' : ''
  );

  // Track previously known message ids to detect brand-new ones from SSE so we
  // can flash them. Updated on every load.
  const knownIdsRef = useRef<Set<string>>(new Set());

  const load = useCallback(async () => {
    try {
      const body = await api.get<InboxPayload>('/api/a2a/inbox');
      setInbox(body);

      // Detect new message ids for SSE flash (skip first load)
      if (knownIdsRef.current.size > 0) {
        const nowIds = new Set(body.recent.map((m) => m.id));
        const fresh = [...nowIds].filter((id) => !knownIdsRef.current.has(id));
        if (fresh.length > 0) {
          setFlashingIds(new Set(fresh));
          setTimeout(() => setFlashingIds(new Set()), 2000);
        }
      }
      knownIdsRef.current = new Set(body.recent.map((m) => m.id));
      setState('ready');
    } catch {
      setState('error');
    }
  }, []);

  useEffect(() => void load(), [load]);
  // Step D batch-2 P9: throttle SSE-triggered reloads. During a meeting peak
  // we used to see 5+ a2a events per second → 5+ full /api/a2a/inbox fetches
  // (each pulls 100 messages and re-runs the client-side group/filter chain).
  // Leading-edge throttle: fire immediately, then ignore further events for
  // 1500ms. Cheap, no debounce wait — the user still sees the first event.
  // R4 follow-up: if the throttled fetch fails, reset the timestamp so the
  // next event can retry immediately instead of being silenced for 1500ms.
  const lastLoadAtRef = useRef(0);
  useEventStream(['a2a'], () => {
    const now = Date.now();
    if (now - lastLoadAtRef.current < 1500) return;
    lastLoadAtRef.current = now;
    void load().catch(() => {
      // Reload failed — let the next event try again right away.
      lastLoadAtRef.current = 0;
    });
  });

  // Default bucket: first non-empty in priority order
  useEffect(() => {
    if (state !== 'ready' || bucket !== null) return;
    if (inbox.pendingSenderApproval.length > 0) setBucket('approval');
    else if (inbox.pendingReceiverAction.length > 0) setBucket('action');
    else setBucket('notifications');
  }, [state, bucket, inbox]);

  // Commit lastSeenAt on page leave so "new" badges stay visible this visit.
  useEffect(() => {
    const commit = () => {
      try {
        localStorage.setItem(LAST_SEEN_KEY, new Date().toISOString());
      } catch {}
    };
    const onVis = () => {
      if (document.visibilityState === 'hidden') commit();
    };
    window.addEventListener('beforeunload', commit);
    document.addEventListener('visibilitychange', onVis);
    return () => {
      window.removeEventListener('beforeunload', commit);
      document.removeEventListener('visibilitychange', onVis);
      commit();
    };
  }, []);

  const counts = useMemo(
    () => ({
      approval: inbox.pendingSenderApproval.length,
      action: inbox.pendingReceiverAction.length,
      notifications: Math.max(
        0,
        inbox.recent.length - inbox.pendingSenderApproval.length - inbox.pendingReceiverAction.length
      ),
    }),
    [inbox]
  );

  // Source messages per bucket
  const bucketMessages = useMemo<A2AMessage[]>(() => {
    if (bucket === 'approval') return inbox.pendingSenderApproval;
    if (bucket === 'action') return inbox.pendingReceiverAction;
    // notifications = recent minus the two pending sets
    const pendingIds = new Set<string>([
      ...inbox.pendingSenderApproval.map((m) => m.id),
      ...inbox.pendingReceiverAction.map((m) => m.id),
    ]);
    return inbox.recent.filter((m) => !pendingIds.has(m.id));
  }, [bucket, inbox]);

  const threads = useMemo(() => {
    const byThread = new Map<string, A2AMessage[]>();
    for (const m of bucketMessages) {
      if (typeFilter.size > 0 && !typeFilter.has(m.type)) continue;
      if (search && !(m.summary ?? '').toLowerCase().includes(search.toLowerCase())) continue;
      if (!byThread.has(m.conversationThreadId)) byThread.set(m.conversationThreadId, []);
      byThread.get(m.conversationThreadId)!.push(m);
    }
    return Array.from(byThread.entries())
      .map(([threadId, msgs]) => {
        const sorted = [...msgs].sort(
          (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
        );
        return { threadId, latest: sorted[0], count: sorted.length };
      })
      .sort((a, b) => new Date(b.latest.createdAt).getTime() - new Date(a.latest.createdAt).getTime());
  }, [bucketMessages, typeFilter, search]);

  const visibleThreads = threads.slice(0, visibleCount);
  const hasMore = threads.length > visibleCount;

  const isUnread = (m: A2AMessage) =>
    lastSeenAtRef.current === '' ||
    new Date(m.createdAt).getTime() > new Date(lastSeenAtRef.current).getTime();

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const clearSelection = () => setSelectedIds(new Set());

  async function bulkAct(kind: 'approve' | 'reject') {
    if (selectedIds.size === 0 || bulkBusy) return;
    setBulkBusy(true);
    const ids = [...selectedIds];
    const results = await Promise.allSettled(
      ids.map((id) => api.post(`/api/a2a/messages/${id}/${kind}`)),
    );
    const ok = results.filter((r) => r.status === 'fulfilled').length;
    const fail = results.length - ok;
    const successKey = kind === 'approve' ? 'bulkApproveSuccess' : 'bulkRejectSuccess';
    const partialKey = kind === 'approve' ? 'bulkApprovePartial' : 'bulkRejectPartial';
    toast[fail > 0 ? 'error' : 'success'](
      fail > 0
        ? t(partialKey, { ok, fail })
        : t(successKey, { ok, total: results.length })
    );
    clearSelection();
    setBulkBusy(false);
    void load();
  }

  return (
    <div className="flex h-full flex-col">
      <header className="flex h-14 shrink-0 items-center justify-between border-b bg-card px-6">
        <div className="min-w-0">
          <h1 className="font-serif text-lg leading-tight tracking-tight">{t('title')}</h1>
          <p className="truncate text-[11px] text-muted-foreground">{t('subtitle')}</p>
        </div>
      </header>

      {/* 3-bucket switcher */}
      <div className="grid grid-cols-1 gap-3 border-b bg-card/40 p-4 md:grid-cols-3">
        <BucketCard
          active={bucket === 'approval'}
          onClick={() => {
            setBucket('approval');
            clearSelection();
            setVisibleCount(PAGE_SIZE);
          }}
          tone="warning"
          Icon={Hourglass}
          title={t('bucketNeedsApproval')}
          desc={t('bucketNeedsApprovalDesc')}
          count={counts.approval}
        />
        <BucketCard
          active={bucket === 'action'}
          onClick={() => {
            setBucket('action');
            clearSelection();
            setVisibleCount(PAGE_SIZE);
          }}
          tone="info"
          Icon={Bell}
          title={t('bucketNeedsAction')}
          desc={t('bucketNeedsActionDesc')}
          count={counts.action}
        />
        <BucketCard
          active={bucket === 'notifications'}
          onClick={() => {
            setBucket('notifications');
            clearSelection();
            setVisibleCount(PAGE_SIZE);
          }}
          tone="muted"
          Icon={Inbox}
          title={t('bucketNotifications')}
          desc={t('bucketNotificationsDesc')}
          count={counts.notifications}
        />
      </div>

      {/* Secondary filter bar */}
      <div className="flex items-center gap-2 border-b bg-card/60 px-4 py-2">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="outline" size="sm" className="h-7 gap-1.5 text-xs">
              <Filter className="size-3.5" strokeWidth={1.75} />
              {typeFilter.size === 0
                ? t('typeFilterAll')
                : t('typeFilterSelected', { count: typeFilter.size })}
              <ChevronDown className="size-3 opacity-70" strokeWidth={1.75} />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="w-48">
            <DropdownMenuLabel className="text-[11px] uppercase tracking-wide">
              {t('typeFilter')}
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            {ALL_TYPES.map((type) => {
              const checked = typeFilter.has(type);
              return (
                <DropdownMenuItem
                  key={type}
                  onSelect={(e) => {
                    e.preventDefault();
                    setTypeFilter((prev) => {
                      const next = new Set(prev);
                      if (next.has(type)) next.delete(type);
                      else next.add(type);
                      return next;
                    });
                  }}
                  className="flex items-center gap-2 text-xs capitalize"
                >
                  <span
                    className={cn(
                      'flex size-3.5 items-center justify-center rounded-sm border',
                      checked ? 'border-primary bg-primary text-primary-foreground' : 'border-border'
                    )}
                  >
                    {checked ? <Check className="size-2.5" strokeWidth={3} /> : null}
                  </span>
                  {type}
                </DropdownMenuItem>
              );
            })}
            {typeFilter.size > 0 ? (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  onSelect={(e) => {
                    e.preventDefault();
                    setTypeFilter(new Set());
                  }}
                  className="text-xs text-muted-foreground"
                >
                  {t('bulkClear')}
                </DropdownMenuItem>
              </>
            ) : null}
          </DropdownMenuContent>
        </DropdownMenu>
        <Input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={t('searchPlaceholder')}
          className="ml-auto h-7 w-72 text-sm"
        />
      </div>

      <div className="flex-1 overflow-auto p-6 pb-24">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <MessagesSquare className="size-4 text-primary" strokeWidth={1.75} />
              {bucket === 'approval'
                ? t('bucketNeedsApproval')
                : bucket === 'action'
                ? t('bucketNeedsAction')
                : t('bucketNotifications')}
            </CardTitle>
          </CardHeader>
          <CardContent>
            {state === 'loading' ? (
              <div className="space-y-2">
                {[0, 1, 2, 3].map((i) => (
                  <Skeleton key={i} className="h-14 w-full" />
                ))}
              </div>
            ) : state === 'error' ? (
              <div className="flex items-start gap-3 rounded-md border border-destructive/40 bg-destructive/5 p-3">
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
            ) : threads.length === 0 ? (
              <div className="flex flex-col items-center justify-center gap-2 py-10 text-center text-sm text-muted-foreground">
                <MessagesSquare className="size-6 text-muted-foreground" strokeWidth={1.5} />
                <p className="font-medium text-foreground">{t('emptyTitle')}</p>
                <p className="max-w-md text-xs">{t('emptyBody')}</p>
              </div>
            ) : (
              <ul className="space-y-2">
                {visibleThreads.map((thread) => {
                  const unread = isUnread(thread.latest);
                  const flash = flashingIds.has(thread.latest.id);
                  const canBulk = bucket === 'approval';
                  const selected = selectedIds.has(thread.latest.id);
                  return (
                    <li
                      key={thread.threadId}
                      className={cn(
                        'relative rounded-md border bg-background transition-colors',
                        unread && 'border-l-2 border-l-primary',
                        flash && 'animate-message-flash'
                      )}
                    >
                      <div className="flex items-start gap-2 px-3 py-2">
                        {canBulk ? (
                          <label className="mt-0.5 flex cursor-pointer items-center">
                            <input
                              type="checkbox"
                              checked={selected}
                              onChange={() => toggleSelect(thread.latest.id)}
                              className="size-3.5 cursor-pointer accent-primary"
                              aria-label="select"
                            />
                          </label>
                        ) : null}
                        <Link
                          href={{ pathname: `/messages/${thread.threadId}` }}
                          className="flex flex-1 items-start justify-between gap-3 hover:bg-secondary/40 -mx-1 px-1 rounded"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2">
                              {unread ? (
                                <span
                                  className="inline-block size-1.5 rounded-full bg-primary"
                                  aria-label={t('unreadDot')}
                                />
                              ) : null}
                              <Badge variant="outline" className="uppercase text-[10px]">
                                {thread.latest.type}
                              </Badge>
                              <span className="text-xs text-muted-foreground">
                                {formatRelativeTime(thread.latest.createdAt)}
                              </span>
                              <Badge variant="secondary" className="text-xs">
                                {t('messageCount', { count: thread.count })}
                              </Badge>
                            </div>
                            <div
                              className={cn(
                                'mt-1 truncate text-sm',
                                unread ? 'font-medium text-foreground' : 'text-foreground/85'
                              )}
                            >
                              {thread.latest.summary ?? '—'}
                            </div>
                          </div>
                          <div className="flex flex-col items-end gap-1 text-xs">
                            <LifecycleCapsule
                              input={{
                                senderApprovalStatus: thread.latest.senderApprovalStatus,
                                receiverActionStatus: thread.latest.receiverActionStatus,
                                receiverActionRequired: thread.latest.receiverActionRequired,
                                senderEmployeeId: thread.latest.senderEmployeeId,
                                receiverEmployeeId: thread.latest.receiverEmployeeId,
                                currentEmployeeId: inbox.viewerEmployeeId,
                              }}
                            />
                          </div>
                        </Link>
                      </div>
                    </li>
                  );
                })}
                {hasMore ? (
                  <li className="pt-2">
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-8 w-full text-xs text-muted-foreground"
                      onClick={() => setVisibleCount((n) => n + PAGE_SIZE)}
                    >
                      {t('loadEarlier', { count: threads.length - visibleCount })}
                    </Button>
                  </li>
                ) : null}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Bulk action bar */}
      {selectedIds.size > 0 ? (
        <div className="fixed inset-x-0 bottom-4 z-20 mx-auto flex max-w-2xl items-center gap-2 rounded-lg border bg-card px-4 py-2 shadow-lg">
          <span className="text-xs font-medium">
            {t('bulkApprove', { count: selectedIds.size }).split('(')[0].trim()}
          </span>
          <div className="ml-auto flex items-center gap-2">
            <Button
              variant="ghost"
              size="sm"
              className="h-7 gap-1 text-xs"
              onClick={clearSelection}
              disabled={bulkBusy}
            >
              <X className="size-3" strokeWidth={1.75} /> {t('bulkClear')}
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="h-7 gap-1 text-xs"
              onClick={() => bulkAct('reject')}
              disabled={bulkBusy}
            >
              {t('bulkReject', { count: selectedIds.size })}
            </Button>
            <Button
              variant="default"
              size="sm"
              className="h-7 gap-1 text-xs"
              onClick={() => bulkAct('approve')}
              disabled={bulkBusy}
            >
              <Check className="size-3" strokeWidth={2} />
              {t('bulkApprove', { count: selectedIds.size })}
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function BucketCard({
  active,
  onClick,
  tone,
  Icon,
  title,
  desc,
  count,
}: {
  active: boolean;
  onClick: () => void;
  tone: 'warning' | 'info' | 'muted';
  Icon: React.ElementType;
  title: string;
  desc: string;
  count: number;
}) {
  const accent = {
    warning: 'border-l-[color:var(--color-accent-amber)]',
    info: 'border-l-[color:var(--color-accent-blue)]',
    muted: 'border-l-muted-foreground/40',
  }[tone];
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'group flex items-start gap-3 rounded-md border border-l-4 bg-card p-3 text-left transition-all hover:border-primary/40 hover:shadow-sm',
        accent,
        active && 'ring-1 ring-primary/60 border-primary/40 shadow-sm bg-secondary/20'
      )}
    >
      <Icon
        className={cn(
          'mt-0.5 size-4 shrink-0',
          tone === 'warning' && 'text-[color:var(--color-accent-amber)]',
          tone === 'info' && 'text-[color:var(--color-accent-blue)]',
          tone === 'muted' && 'text-muted-foreground'
        )}
        strokeWidth={1.75}
      />
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <h3 className="text-sm font-semibold">{title}</h3>
          <span
            className={cn(
              'ml-auto rounded-full px-2 py-0.5 text-[11px] font-medium tabular-nums',
              count > 0 && tone === 'warning' && 'bg-[color:var(--color-accent-amber)]/15 text-[color:var(--color-accent-amber)]',
              count > 0 && tone === 'info' && 'bg-[color:var(--color-accent-blue)]/15 text-[color:var(--color-accent-blue)]',
              (count === 0 || tone === 'muted') && 'bg-muted text-muted-foreground'
            )}
          >
            {count}
          </span>
        </div>
        <p className="mt-0.5 text-[11px] text-muted-foreground">{desc}</p>
      </div>
    </button>
  );
}
