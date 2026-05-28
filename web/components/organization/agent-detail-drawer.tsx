'use client';

import { useEffect, useState, useRef } from 'react';
import {
  Bot,
  Sparkles,
  Clock,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Shield,
  KeyRound,
  Eye,
  EyeOff,
  Copy,
  Activity,
  ListChecks,
  ShieldAlert,
  RefreshCw,
  Plus,
  Send,
  MessageSquare,
  CircleCheck,
  ScrollText,
} from 'lucide-react';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { AgentAvatar } from '@/components/shared/agent-avatar';
import { Sparkline } from '@/components/dashboard/sparkline';
import { formatRelativeTime } from '@/lib/utils';
import type { AccountSaveStatus } from '@/lib/store-org-draft';
import { api } from '@/lib/api-client';

/** Optional account info passed from /organization (OrgChart) so the drawer
 *  can render the Email + initial password section without re-deriving from
 *  the agent details endpoint. */
export type DrawerAccountInfo = {
  email: string;
  accountMode: 'create' | 'bind' | 'none';
  /** Plaintext preview/session/saved password — undefined means "no record on this device". */
  passwordPreview?: string;
  /** Server-side save status of the account row. */
  accountStatus?: AccountSaveStatus;
  /** True when the row hasn't been written to the DB yet. */
  isDraft?: boolean;
  /** True when we have a plaintext password from any source (draft / saved / session). */
  hasStoredPassword?: boolean;
  /** DB employee id (null for draft rows). Needed by the reset CTA. */
  serverEmployeeId?: string | null;
  /** Resolved by parent: POST /api/employees/:id/reset-password and write
   *  the new password back into savedPasswords. Returns the plaintext or null
   *  on failure. Caller is responsible for toasts. */
  onResetPassword?: (() => Promise<string | null>) | null;
};

type RecentTask = { id: string; title: string; status: string; createdAt: string };
type RecentActivityItem = {
  kind: 'task_created' | 'task_submitted' | 'task_completed' | 'a2a_sent' | 'a2a_received';
  ts: string;
  title: string;
  counterpart?: string;
};

type AgentDetail = {
  agent: {
    id: string;
    name: string;
    model: string;
    status: 'draft' | 'active' | 'paused' | 'archived';
    systemPrompt: string | null;
    representationBoundary: { canDo?: string[]; requiresApproval?: string[]; forbidden?: string[] } | null;
    activatedAt: string | null;
    createdAt: string;
  };
  owner: {
    id: string;
    name: string;
    email: string;
    title: string | null;
    role: string;
    avatarUrl: string | null;
  } | null;
  skills: Array<{
    id: string;
    name: string;
    description: string | null;
    version: number;
    source: 'public' | 'company' | 'personal';
    enabled: boolean;
  }>;
  stats: {
    total: number;
    inProgress: number;
    underReview: number;
    returned: number;
    completed: number;
    escalated: number;
    lastActivity: string | null;
  };
  weekly: {
    completedToday: number;
    completedThisWeek: number;
    a2aSentThisWeek: number;
    a2aReceivedThisWeek: number;
  };
  sparkline7d: number[];
  recentTasks: RecentTask[];
  recentActivity: RecentActivityItem[];
};

export function AgentDetailDrawer({
  agentId,
  open,
  onOpenChange,
  onActivate,
  accountInfo,
}: {
  agentId: string | null;
  open: boolean;
  onOpenChange: (v: boolean) => void;
  onActivate?: (agentId: string) => void;
  /** Per-node account context from /organization. Optional so other callers
   *  (e.g. dashboard hover preview) can omit the section. */
  accountInfo?: DrawerAccountInfo;
}) {
  const tCommon = useTranslations('common');
  const t = useTranslations('organization');
  const [data, setData] = useState<AgentDetail | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!open || !agentId) {
      setData(null);
      return;
    }
    setLoading(true);
    api
      .get<AgentDetail>(`/api/agents/${agentId}/details`)
      .then((d) => setData(d))
      .catch(() => {
        /* non-fatal: drawer renders empty until close */
      })
      .finally(() => setLoading(false));
  }, [agentId, open]);

  // When there's no agent yet (draft node), still render the drawer with the
  // account section; just skip the agent-loaded content blocks.
  const draftOnly = !agentId && Boolean(accountInfo);

  let body: React.ReactNode;
  if (draftOnly && accountInfo) {
    body = <DraftDrawerBody accountInfo={accountInfo} />;
  } else if (loading || !data) {
    body = (
      <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
        <Loader2 className="size-4 animate-spin" strokeWidth={1.75} />
      </div>
    );
  } else {
    body = (
      <>
            <SheetHeader>
              <div className="flex items-start gap-3">
                <AgentAvatar
                  employeeName={data.owner?.name ?? 'Unknown'}
                  employeeAvatarUrl={data.owner?.avatarUrl ?? null}
                  agentStatus={data.agent.status}
                  size="md"
                />
                <div className="min-w-0 flex-1">
                  <SheetTitle className="flex items-center gap-2 font-serif">
                    <Bot className="size-4 text-primary" strokeWidth={1.75} />
                    {data.agent.name}
                  </SheetTitle>
                  <SheetDescription>
                    {data.owner ? (
                      <>
                        {data.owner.name} · {data.owner.title ?? '—'}
                      </>
                    ) : (
                      'Unassigned'
                    )}
                  </SheetDescription>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <Badge
                  variant={
                    data.agent.status === 'active'
                      ? 'success'
                      : data.agent.status === 'draft'
                      ? 'warning'
                      : 'secondary'
                  }
                  className="capitalize"
                >
                  {tCommon(data.agent.status)}
                </Badge>
                <Badge variant="outline" className="font-mono text-xs">
                  {data.agent.model}
                </Badge>
                {data.owner ? (
                  <Badge variant="outline" className="capitalize">
                    {data.owner.role}
                  </Badge>
                ) : null}
                {/* Activate button removed — agents are active by default. */}
              </div>
            </SheetHeader>

            <div className="flex-1 overflow-y-auto">
              <ThisWeekSection
                weekly={data.weekly}
                stats={data.stats}
                sparkline7d={data.sparkline7d}
              />

              <Section title={t('drawerSkills')} icon={Sparkles} count={data.skills.length}>
                <SkillsBlock skills={data.skills} />
              </Section>

              <Section
                title={t('drawerActiveTasks')}
                icon={ListChecks}
                count={data.recentTasks.length}
              >
                {data.recentTasks.length === 0 ? (
                  <p className="text-xs text-muted-foreground">{t('drawerNoActiveTasks')}</p>
                ) : (
                  <ul className="space-y-1.5">
                    {data.recentTasks.map((task) => (
                      <li
                        key={task.id}
                        className="rounded-md border bg-background px-3 py-2 text-sm"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <span className="line-clamp-2 flex-1 font-medium leading-snug">
                            {task.title}
                          </span>
                          <TaskStatusBadge status={task.status} />
                        </div>
                        <p className="mt-1 text-[11px] text-muted-foreground">
                          {formatRelativeTime(task.createdAt)}
                        </p>
                      </li>
                    ))}
                  </ul>
                )}
              </Section>

              <Section
                title={t('drawerRecentActivity')}
                icon={Activity}
                count={data.recentActivity.length}
              >
                {data.recentActivity.length === 0 ? (
                  <p className="text-xs text-muted-foreground">{t('drawerNoRecentActivity')}</p>
                ) : (
                  <ul className="space-y-1">
                    {data.recentActivity.map((a, i) => (
                      <ActivityRow key={i} item={a} />
                    ))}
                  </ul>
                )}
              </Section>

              {accountInfo ? <AccountSection info={accountInfo} /> : null}

              <Section title={t('drawerSystemPrompt')} icon={ScrollText}>
                {data.agent.systemPrompt && data.agent.systemPrompt.trim().length > 0 ? (
                  <pre className="line-clamp-12 whitespace-pre-wrap font-mono text-[11px] leading-relaxed text-muted-foreground">
                    {data.agent.systemPrompt}
                  </pre>
                ) : (
                  <p className="text-xs text-muted-foreground">
                    {t('drawerSystemPromptEmpty')}
                  </p>
                )}
              </Section>

              <Section title={t('drawerBoundary')} icon={Shield}>
                {data.agent.representationBoundary ? (
                  <>
                    <BoundaryRow
                      label={t('boundaryCanDo')}
                      items={data.agent.representationBoundary.canDo ?? []}
                      tone="success"
                    />
                    <BoundaryRow
                      label={t('boundaryRequiresApproval')}
                      items={data.agent.representationBoundary.requiresApproval ?? []}
                      tone="warning"
                    />
                    <BoundaryRow
                      label={t('boundaryForbidden')}
                      items={data.agent.representationBoundary.forbidden ?? []}
                      tone="destructive"
                    />
                  </>
                ) : (
                  <p className="text-xs text-muted-foreground">{t('boundaryDefault')}</p>
                )}
              </Section>

              <Section title={t('drawerMetadata')} icon={CheckCircle2}>
                <div className="space-y-1 text-xs text-muted-foreground">
                  <KV k={t('metaCreated')} v={formatRelativeTime(data.agent.createdAt)} />
                  {data.agent.activatedAt ? (
                    <KV k={t('metaActivated')} v={formatRelativeTime(data.agent.activatedAt)} />
                  ) : (
                    <KV k={t('metaActivated')} v="—" />
                  )}
                  <KV k={t('metaOwnerEmail')} v={data.owner?.email ?? '—'} />
                </div>
              </Section>
            </div>
          </>
    );
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="flex w-full flex-col gap-0 p-0 sm:max-w-[480px]">{body}</SheetContent>
    </Sheet>
  );
}

function DraftDrawerBody({ accountInfo }: { accountInfo: DrawerAccountInfo }) {
  const t = useTranslations('organization');
  return (
    <>
      <SheetHeader>
        <div className="flex items-start gap-3">
          <div className="flex size-10 items-center justify-center rounded-full border bg-secondary text-muted-foreground">
            <Bot className="size-5" strokeWidth={1.75} />
          </div>
          <div className="min-w-0 flex-1">
            <SheetTitle className="flex items-center gap-2 font-serif">{accountInfo.email}</SheetTitle>
            <SheetDescription>{t('drawerDraftHint')}</SheetDescription>
          </div>
        </div>
      </SheetHeader>
      <div className="flex-1 overflow-y-auto">
        <AccountSection info={accountInfo} />
      </div>
    </>
  );
}

// ---------------------------------------------------------------------------
// 轮次 3: This-week stats grid + sparkline
// ---------------------------------------------------------------------------

function ThisWeekSection({
  weekly,
  stats,
  sparkline7d,
}: {
  weekly: AgentDetail['weekly'];
  stats: AgentDetail['stats'];
  sparkline7d: number[];
}) {
  const t = useTranslations('organization');
  const cells: Array<{ key: string; label: string; value: number; tone?: 'info' | 'warning' | 'success' }> = [
    { key: 'inProgress', label: t('drawerStatInProgress'), value: stats.inProgress, tone: 'info' },
    { key: 'underReview', label: t('drawerStatUnderReview'), value: stats.underReview, tone: 'warning' },
    { key: 'completedToday', label: t('drawerStatCompletedToday'), value: weekly.completedToday, tone: 'success' },
    { key: 'completedTotal', label: t('drawerStatCompletedTotal'), value: stats.completed },
  ];
  const a2aTotal = weekly.a2aSentThisWeek + weekly.a2aReceivedThisWeek;
  return (
    <Section title={t('drawerThisWeek')} icon={Activity}>
      <div className="grid grid-cols-4 gap-2">
        {cells.map((c) => (
          <div
            key={c.key}
            className="rounded-md border bg-background px-2 py-2 text-center"
          >
            <div
              className={`font-serif text-xl tracking-tight ${
                c.tone === 'info'
                  ? 'text-[color:var(--color-accent-blue)]'
                  : c.tone === 'warning'
                  ? 'text-[color:var(--color-accent-amber)]'
                  : c.tone === 'success'
                  ? 'text-[color:var(--color-accent-green)]'
                  : 'text-foreground'
              }`}
            >
              {c.value}
            </div>
            <div className="mt-0.5 text-[10px] leading-tight text-muted-foreground">{c.label}</div>
          </div>
        ))}
      </div>
      <div className="mt-3">
        <div className="mb-1 flex items-center justify-between text-[11px] text-muted-foreground">
          <span>{t('drawerSparklineLabel')}</span>
          <span>
            {t('drawerSparklineRange', {
              total: sparkline7d.reduce((s, v) => s + v, 0),
            })}
          </span>
        </div>
        <div className="text-[color:var(--color-accent-green)]">
          <Sparkline data={sparkline7d} width={416} height={36} className="w-full" />
        </div>
        {sparkline7d.every((v) => v === 0) ? (
          <p className="mt-1 text-[11px] text-muted-foreground">{t('drawerSparklineEmpty')}</p>
        ) : null}
      </div>
      {a2aTotal > 0 ? (
        <p className="mt-3 flex items-center gap-1.5 text-[11px] text-muted-foreground">
          <MessageSquare className="size-3" strokeWidth={1.75} />
          {t('drawerA2aSummary', {
            sent: weekly.a2aSentThisWeek,
            received: weekly.a2aReceivedThisWeek,
          })}
        </p>
      ) : null}
    </Section>
  );
}

// ---------------------------------------------------------------------------
// 轮次 3: Skills (with personal/company/public grouping)
// ---------------------------------------------------------------------------

function SkillsBlock({ skills }: { skills: AgentDetail['skills'] }) {
  const t = useTranslations('organization');
  if (skills.length === 0)
    return <p className="text-xs text-muted-foreground">{t('drawerNoSkills')}</p>;

  const grouped: Record<'personal' | 'company' | 'public', AgentDetail['skills']> = {
    personal: [],
    company: [],
    public: [],
  };
  for (const s of skills) grouped[s.source].push(s);

  return (
    <div className="space-y-2.5">
      {(['personal', 'company', 'public'] as const).map((src) => {
        const items = grouped[src];
        if (items.length === 0) return null;
        return (
          <div key={src}>
            <div className="mb-1 text-[10px] uppercase tracking-wide text-muted-foreground">
              {t(`skillSource_${src}` as 'skillSource_personal' | 'skillSource_company' | 'skillSource_public')}{' '}
              · {items.length}
            </div>
            <ul className="space-y-1">
              {items.map((s) => (
                <li
                  key={s.id}
                  className="flex items-start justify-between gap-2 rounded-md border bg-background px-3 py-1.5 text-sm"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <Sparkles className="size-3 text-primary" strokeWidth={1.75} />
                      <span className="truncate font-medium">{s.name}</span>
                      {!s.enabled ? (
                        <Badge variant="secondary" className="px-1 py-0 text-[10px]">
                          {t('skillDisabled')}
                        </Badge>
                      ) : null}
                    </div>
                    {s.description ? (
                      <p className="mt-0.5 line-clamp-1 text-xs text-muted-foreground">{s.description}</p>
                    ) : null}
                  </div>
                  <span className="shrink-0 text-[10px] text-muted-foreground">v{s.version}</span>
                </li>
              ))}
            </ul>
          </div>
        );
      })}
    </div>
  );
}

// ---------------------------------------------------------------------------
// 轮次 3: Recent activity row (mixed task / a2a)
// ---------------------------------------------------------------------------

function ActivityRow({ item }: { item: RecentActivityItem }) {
  const t = useTranslations('organization');
  const meta = (() => {
    switch (item.kind) {
      case 'task_created':
        return { icon: Plus, color: 'text-muted-foreground', label: t('activityTaskCreated') };
      case 'task_submitted':
        return {
          icon: Send,
          color: 'text-[color:var(--color-accent-blue)]',
          label: t('activityTaskSubmitted'),
        };
      case 'task_completed':
        return {
          icon: CircleCheck,
          color: 'text-[color:var(--color-accent-green)]',
          label: t('activityTaskCompleted'),
        };
      case 'a2a_sent':
        return {
          icon: Send,
          color: 'text-[color:var(--color-accent-amber)]',
          label: t('activityA2aSent'),
        };
      case 'a2a_received':
        return {
          icon: MessageSquare,
          color: 'text-[color:var(--color-accent-blue)]',
          label: t('activityA2aReceived'),
        };
    }
  })();
  const Icon = meta.icon;
  const counterpart = item.counterpart ? ` · ${item.counterpart}` : '';
  return (
    <li className="flex items-start gap-2 px-1 py-1 text-xs">
      <Icon className={`mt-0.5 size-3 shrink-0 ${meta.color}`} strokeWidth={1.75} />
      <div className="min-w-0 flex-1">
        <span className={`font-medium ${meta.color}`}>{meta.label}</span>
        <span className="text-muted-foreground">{counterpart}</span>
        <p className="line-clamp-2 text-muted-foreground">{item.title}</p>
      </div>
      <span className="shrink-0 text-[10px] text-muted-foreground">{formatRelativeTime(item.ts)}</span>
    </li>
  );
}

function TaskStatusBadge({ status }: { status: string }) {
  const tCommon = useTranslations('common');
  const variant: 'info' | 'warning' | 'success' | 'destructive' | 'secondary' =
    status === 'in_progress'
      ? 'info'
      : status === 'under_review' || status === 'awaiting_submit'
      ? 'warning'
      : status === 'completed'
      ? 'success'
      : status === 'returned' || status === 'escalated' || status === 'cancelled'
      ? 'destructive'
      : 'secondary';
  // tCommon may not have task statuses; fall back to a humanized version.
  const label = humanizeStatus(status);
  // Suppress unused warning if tCommon not used in this fallback path.
  void tCommon;
  return (
    <Badge variant={variant} className="shrink-0 px-1.5 py-0 text-[10px] capitalize">
      {label}
    </Badge>
  );
}

function humanizeStatus(s: string): string {
  return s.replace(/_/g, ' ');
}

// ---------------------------------------------------------------------------
// Account section — 轮次 3: permanent visibility + persisted password
// ---------------------------------------------------------------------------

function AccountSection({ info }: { info: DrawerAccountInfo }) {
  const t = useTranslations('organization');
  const [revealed, setRevealed] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [copied, setCopied] = useState(false);
  const revealTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Auto-mask 10 s after reveal so the password isn't left on screen.
  useEffect(() => {
    if (revealed) {
      if (revealTimer.current) clearTimeout(revealTimer.current);
      revealTimer.current = setTimeout(() => setRevealed(false), 10_000);
    }
    return () => {
      if (revealTimer.current) clearTimeout(revealTimer.current);
    };
  }, [revealed]);

  async function copyEmail() {
    await navigator.clipboard.writeText(info.email);
    toast.success(t('copied'));
  }
  async function copyPassword() {
    if (!info.passwordPreview) return;
    await navigator.clipboard.writeText(info.passwordPreview);
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
    toast.success(t('copied'));
  }
  async function handleReset() {
    if (!info.onResetPassword || resetting) return;
    setResetting(true);
    try {
      const pw = await info.onResetPassword();
      if (pw) setRevealed(true);
    } finally {
      setResetting(false);
    }
  }

  const status = info.accountStatus ?? (info.isDraft ? 'draft' : info.accountMode === 'none' ? 'no_login' : undefined);

  // 轮次 3 password visibility logic:
  // - accountMode !== 'create' → not applicable (bind / no_login). Show hint.
  // - accountMode === 'create' AND have password → show mask + eye + copy + reset
  // - accountMode === 'create' AND no password → "no record on this device" + Reset CTA
  const isCreateMode = info.accountMode === 'create';
  const hasPassword = isCreateMode && Boolean(info.passwordPreview);

  return (
    <Section title={t('accountSection')} icon={KeyRound}>
      {isCreateMode ? (
        <div className="mb-3 flex items-start gap-2 rounded-md border border-[color:var(--color-accent-amber)]/40 bg-[color:var(--color-accent-amber)]/10 px-2.5 py-2 text-[11px] text-foreground/90">
          <ShieldAlert
            className="mt-0.5 size-3.5 shrink-0 text-[color:var(--color-accent-amber)]"
            strokeWidth={1.75}
          />
          <span>{t('passwordSecurityNotice')}</span>
        </div>
      ) : null}

      <div className="space-y-3">
        <div>
          <label className="mb-1 block text-[11px] font-medium text-muted-foreground">
            {t('accountEmail')}
          </label>
          <div className="flex items-center gap-1">
            <Input value={info.email} readOnly className="h-9 font-mono text-xs" />
            <Button
              variant="ghost"
              size="icon"
              className="h-9 w-9"
              aria-label={t('copyEmail')}
              onClick={copyEmail}
            >
              <Copy className="size-3.5" strokeWidth={1.75} />
            </Button>
          </div>
        </div>

        <div>
          <label className="mb-1 block text-[11px] font-medium text-muted-foreground">
            {t('accountPassword')}
          </label>
          {hasPassword && info.passwordPreview ? (
            <>
              <div className="flex items-center gap-1">
                <Input
                  type={revealed ? 'text' : 'password'}
                  value={info.passwordPreview}
                  readOnly
                  className="h-9 font-mono text-xs"
                />
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-9 w-9"
                  aria-label={revealed ? t('hidePassword') : t('revealPassword')}
                  title={revealed ? t('hidePassword') : t('revealPassword')}
                  onClick={() => setRevealed((v) => !v)}
                >
                  {revealed ? (
                    <EyeOff className="size-3.5" strokeWidth={1.75} />
                  ) : (
                    <Eye className="size-3.5" strokeWidth={1.75} />
                  )}
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-9 w-9"
                  aria-label={t('copyPassword')}
                  title={t('copyPassword')}
                  onClick={copyPassword}
                >
                  <Copy className="size-3.5" strokeWidth={1.75} />
                </Button>
              </div>
              {revealed ? (
                <p className="mt-1 text-[11px] text-muted-foreground">
                  {t('passwordAutoMaskHint')}
                </p>
              ) : null}
              {info.onResetPassword ? (
                <Button
                  variant="ghost"
                  size="sm"
                  className="mt-1 h-7 px-1 text-[11px] text-muted-foreground hover:text-foreground"
                  disabled={resetting}
                  onClick={handleReset}
                >
                  <RefreshCw
                    className={`size-3 ${resetting ? 'animate-spin' : ''}`}
                    strokeWidth={1.75}
                  />
                  {t('passwordReset')}
                </Button>
              ) : null}
            </>
          ) : isCreateMode ? (
            // Create mode but no plaintext on this device → reset is the only path
            <div className="rounded-md border border-dashed bg-muted/40 px-3 py-2.5 text-xs">
              <p className="text-muted-foreground">{t('passwordNoRecord')}</p>
              {info.onResetPassword ? (
                <Button
                  size="sm"
                  variant="default"
                  className="mt-2 h-7 text-xs"
                  disabled={resetting}
                  onClick={handleReset}
                >
                  <RefreshCw
                    className={`size-3 ${resetting ? 'animate-spin' : ''}`}
                    strokeWidth={1.75}
                  />
                  {t('passwordReset')}
                </Button>
              ) : (
                <p className="mt-1 text-[11px] italic text-muted-foreground">
                  {t('passwordResetUnavailable')}
                </p>
              )}
            </div>
          ) : (
            <p className="text-xs text-muted-foreground">
              {info.accountMode === 'none' ? t('accountStatusNoLogin') : t('accountStatusBound')}
            </p>
          )}
          {copied ? <span className="sr-only">{t('copied')}</span> : null}
        </div>

        {status ? (
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-medium text-muted-foreground">{t('accountStatusLabel')}</span>
            <AccountStatusBadge status={status} />
          </div>
        ) : null}
      </div>
    </Section>
  );
}

function AccountStatusBadge({ status }: { status: AccountSaveStatus | 'draft' }) {
  const t = useTranslations('organization');
  if (status === 'draft')
    return (
      <Badge variant="warning" className="gap-1 text-[10px]">
        {t('accountStatusDraft')}
      </Badge>
    );
  if (status === 'created')
    return (
      <Badge variant="success" className="gap-1 text-[10px]">
        {t('accountStatusCreated')}
      </Badge>
    );
  if (status === 'bound')
    return (
      <Badge variant="info" className="gap-1 text-[10px]">
        {t('accountStatusBound')}
      </Badge>
    );
  if (status === 'no_login')
    return (
      <Badge variant="secondary" className="gap-1 text-[10px]">
        {t('accountStatusNoLogin')}
      </Badge>
    );
  return (
    <Badge variant="destructive" className="gap-1 text-[10px]">
      {t('accountStatusError')}
    </Badge>
  );
}

function Section({
  title,
  icon: Icon,
  count,
  children,
}: {
  title: string;
  icon: React.ElementType;
  count?: number;
  children: React.ReactNode;
}) {
  return (
    <div className="border-b px-6 py-4 last:border-b-0">
      <h3 className="mb-2 flex items-center gap-1.5 text-xs font-medium uppercase tracking-wide text-muted-foreground">
        <Icon className="size-3" strokeWidth={1.75} />
        {title}
        {typeof count === 'number' ? (
          <span className="text-muted-foreground/70">· {count}</span>
        ) : null}
      </h3>
      {children}
    </div>
  );
}

function BoundaryRow({
  label,
  items,
  tone,
}: {
  label: string;
  items: string[];
  tone: 'success' | 'warning' | 'destructive';
}) {
  if (items.length === 0) return null;
  return (
    <div className="mb-2">
      <div className="mb-1 text-xs font-medium">{label}</div>
      <div className="flex flex-wrap gap-1">
        {items.map((v) => (
          <Badge
            key={v}
            variant={tone === 'success' ? 'success' : tone === 'warning' ? 'warning' : 'destructive'}
            className="text-[10px]"
          >
            {v}
          </Badge>
        ))}
      </div>
    </div>
  );
}

function KV({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex items-center justify-between border-b py-1 last:border-b-0">
      <span>{k}</span>
      <span className="font-mono">{v}</span>
    </div>
  );
}

// keep AlertCircle / Clock imported for potential future use (formerly used)
void AlertCircle;
void Clock;
