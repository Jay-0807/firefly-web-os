import { notFound } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft, MessagesSquare, Clock } from 'lucide-react';
import { asc, and, eq, inArray } from 'drizzle-orm';
import { getTranslations } from 'next-intl/server';
import { requireSession } from '@/lib/session';
import { db } from '@/lib/db/client';
import { a2aMessages, employees, agents } from '@/lib/db/schema';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { AgentAvatar } from '@/components/shared/agent-avatar';
import { LifecycleCapsule } from '@/components/messages/lifecycle-capsule';
import { ThreadStatusBar } from '@/components/messages/thread-status-bar';
import { formatRelativeTime } from '@/lib/utils';

export default async function ThreadPage({ params }: { params: Promise<{ threadId: string }> }) {
  const session = await requireSession();
  const { threadId } = await params;
  const t = await getTranslations('messages');

  const messages = await db
    .select()
    .from(a2aMessages)
    .where(and(eq(a2aMessages.orgId, session.orgId), eq(a2aMessages.conversationThreadId, threadId)))
    .orderBy(asc(a2aMessages.createdAt));
  if (messages.length === 0) notFound();

  const isPrivileged = ['owner', 'admin', 'auditor'].includes(session.role);
  const participantIds = new Set<string>();
  for (const m of messages) {
    if (m.senderEmployeeId) participantIds.add(m.senderEmployeeId);
    if (m.receiverEmployeeId) participantIds.add(m.receiverEmployeeId);
  }
  if (!isPrivileged && !participantIds.has(session.employeeId)) {
    notFound();
  }

  const employeeIds = Array.from(participantIds);
  const agentIds = Array.from(
    new Set(messages.flatMap((m) => [m.senderAgentId, m.receiverAgentId]).filter((x): x is string => !!x))
  );

  const [emps, ags] = await Promise.all([
    employeeIds.length
      ? db.select().from(employees).where(inArray(employees.id, employeeIds))
      : Promise.resolve([]),
    agentIds.length ? db.select().from(agents).where(inArray(agents.id, agentIds)) : Promise.resolve([]),
  ]);
  const empById = new Map(emps.map((e) => [e.id, e]));
  const agentById = new Map(ags.map((a) => [a.id, a]));

  const latest = messages[messages.length - 1];
  const latestSender = latest.senderEmployeeId ? empById.get(latest.senderEmployeeId) : null;
  const latestReceiver = latest.receiverEmployeeId ? empById.get(latest.receiverEmployeeId) : null;

  return (
    <div className="flex h-full flex-col">
      <header className="flex h-14 shrink-0 items-center gap-3 border-b bg-card px-6">
        <Button variant="ghost" size="icon" asChild>
          <Link href="/messages">
            <ArrowLeft className="size-4" strokeWidth={1.75} />
          </Link>
        </Button>
        <div className="min-w-0 flex-1">
          <h1 className="flex items-center gap-2 font-serif text-lg leading-tight tracking-tight">
            <MessagesSquare className="size-4 text-primary" strokeWidth={1.75} />
            {t('threadBack')}
          </h1>
          <p className="truncate font-mono text-xs text-muted-foreground">{threadId}</p>
        </div>
        <Badge variant="secondary">{t('messageCount', { count: messages.length })}</Badge>
      </header>

      {/* Jobs critique P1 #4 — "现在卡在谁那里"锚点 */}
      <ThreadStatusBar
        latest={{
          senderApprovalStatus: latest.senderApprovalStatus,
          receiverActionStatus: latest.receiverActionStatus,
          receiverActionRequired: latest.receiverActionRequired,
          senderEmployeeId: latest.senderEmployeeId,
          receiverEmployeeId: latest.receiverEmployeeId,
          currentEmployeeId: session.employeeId,
          createdAt: latest.createdAt,
        }}
        senderName={latestSender?.name ?? null}
        receiverName={latestReceiver?.name ?? null}
      />

      <div className="flex-1 overflow-auto p-6">
        <ul className="mx-auto max-w-3xl space-y-3">
          {messages.map((m) => {
            const sender = m.senderEmployeeId ? empById.get(m.senderEmployeeId) : null;
            const receiver = m.receiverEmployeeId ? empById.get(m.receiverEmployeeId) : null;
            const senderAgent = m.senderAgentId ? agentById.get(m.senderAgentId) : null;
            const receiverAgent = m.receiverAgentId ? agentById.get(m.receiverAgentId) : null;
            return (
              <li key={m.id}>
                <Card>
                  <CardContent className="p-4">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Badge variant="outline" className="uppercase">{m.type}</Badge>
                        <span className="text-xs text-muted-foreground inline-flex items-center gap-1">
                          <Clock className="size-3" strokeWidth={1.75} />
                          {formatRelativeTime(m.createdAt)}
                        </span>
                      </div>
                      <LifecycleCapsule
                        input={{
                          senderApprovalStatus: m.senderApprovalStatus,
                          receiverActionStatus: m.receiverActionStatus,
                          receiverActionRequired: m.receiverActionRequired,
                          senderEmployeeId: m.senderEmployeeId,
                          receiverEmployeeId: m.receiverEmployeeId,
                          currentEmployeeId: session.employeeId,
                        }}
                        counterpartName={
                          m.senderApprovalStatus === 'pending'
                            ? sender?.name ?? null
                            : receiver?.name ?? null
                        }
                      />
                    </div>

                    <div className="mt-3 grid grid-cols-2 gap-3 text-sm">
                      <Party
                        label={t('from')}
                        employeeName={sender?.name ?? t('from')}
                        employeeTitle={sender?.title ?? null}
                        employeeAvatarUrl={sender?.avatarUrl ?? null}
                        agentName={senderAgent?.name ?? null}
                        viaLabel={senderAgent ? t('via', { agentName: senderAgent.name }) : null}
                      />
                      <Party
                        label={t('to')}
                        employeeName={receiver?.name ?? t('to')}
                        employeeTitle={receiver?.title ?? null}
                        employeeAvatarUrl={receiver?.avatarUrl ?? null}
                        agentName={receiverAgent?.name ?? null}
                        viaLabel={receiverAgent ? t('via', { agentName: receiverAgent.name }) : null}
                      />
                    </div>

                    {m.authorityScope && Array.isArray(m.authorityScope) && m.authorityScope.length > 0 ? (
                      <div className="mt-3 flex flex-wrap gap-1 text-xs">
                        <span className="text-muted-foreground">{t('scope')}</span>
                        {m.authorityScope.map((s) => (
                          <Badge key={s} variant="outline" className="text-[10px]">
                            {s}
                          </Badge>
                        ))}
                      </div>
                    ) : null}

                    {m.summary ? (
                      <p className="mt-3 font-medium">{m.summary}</p>
                    ) : null}
                    {m.body ? (
                      <pre className="mt-2 whitespace-pre-wrap rounded-md border bg-background p-3 font-mono text-xs text-muted-foreground">
                        {m.body}
                      </pre>
                    ) : null}
                  </CardContent>
                </Card>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}

function Party({
  label,
  employeeName,
  employeeTitle,
  employeeAvatarUrl,
  agentName,
  viaLabel,
}: {
  label: string;
  employeeName: string;
  employeeTitle: string | null;
  employeeAvatarUrl: string | null;
  agentName: string | null;
  viaLabel: string | null;
}) {
  void agentName;
  return (
    <div className="rounded-md border bg-background p-3">
      <div className="mb-1 text-xs uppercase tracking-wide text-muted-foreground">{label}</div>
      <div className="flex items-center gap-2">
        <AgentAvatar employeeName={employeeName} employeeAvatarUrl={employeeAvatarUrl} size="sm" />
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-medium">{employeeName}</div>
          <div className="truncate text-xs text-muted-foreground">{employeeTitle ?? '—'}</div>
        </div>
      </div>
      {viaLabel ? <div className="mt-1 text-xs text-muted-foreground">{viaLabel}</div> : null}
    </div>
  );
}
