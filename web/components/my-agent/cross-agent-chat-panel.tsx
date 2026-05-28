'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useChat } from '@ai-sdk/react';
import { DefaultChatTransport } from 'ai';
import Link from 'next/link';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowUp,
  ChevronRight,
  Loader2,
  MessageSquare,
  ShieldAlert,
  Square,
  Users,
} from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { AgentAvatar } from '@/components/shared/agent-avatar';
import { cn } from '@/lib/utils';
import { api } from '@/lib/api-client';
import { MessageBubble } from './message-bubble';

/**
 * CrossAgentChatPanel — left-pane content for my-agent Tab 2 (ui.md §4.4 —
 * 2026-04-25 refactor).
 *
 * Replaces the previous A2AThreadPanel. Implements L2 semantic layer: the
 * caller (an employee) holds a *read-only* chat with a *different* employee's
 * agent. Two sub-views in a single component:
 *
 *   selectedReceiver === null  → directory of org employees grouped by dept
 *   selectedReceiver !== null  → 1:1 chat against /api/agents/:id/chat-readonly
 *
 * No router push — stays inline so my-agent remains the user's anchor.
 */

type OrgTreeNode = {
  id: string;
  employee: {
    id: string;
    name: string;
    title: string | null;
    avatarUrl: string | null;
  };
  agent: { id: string; name: string; status: 'draft' | 'active' | 'paused' | 'archived' } | null;
  departmentId: string | null;
};

type OrgTreeResponse = {
  view: 'department';
  departments: Array<{ id: string; name: string }>;
  nodes: OrgTreeNode[];
};

type SelectedReceiver = {
  agentId: string;
  agentName: string;
  employeeName: string;
  employeeTitle: string | null;
  employeeAvatarUrl: string | null;
};

export function CrossAgentChatPanel({
  selfAgentId,
  selfEmployeeId,
}: {
  selfAgentId: string;
  selfEmployeeId: string;
}) {
  void selfAgentId; // reserved for future "exclude my own threads" filter
  const t = useTranslations('myAgent');

  const [tree, setTree] = useState<OrgTreeResponse | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [selectedReceiver, setSelectedReceiver] = useState<SelectedReceiver | null>(null);

  const loadTree = useCallback(async () => {
    try {
      const data = await api.get<OrgTreeResponse>('/api/org/tree?view=department');
      setTree(data);
      setLoadError(null);
    } catch {
      setLoadError(t('crossLoadError'));
    }
  }, [t]);

  useEffect(() => {
    void loadTree();
  }, [loadTree]);

  if (selectedReceiver) {
    return (
      <ReadOnlyChat
        receiver={selectedReceiver}
        onBack={() => setSelectedReceiver(null)}
      />
    );
  }

  return (
    <div className="flex h-full flex-col">
      <div className="px-4 py-3">
        <p className="text-[11px] uppercase tracking-wide text-muted-foreground">
          {t('crossSubtitle')}
        </p>
      </div>

      <div className="flex-1 overflow-y-auto px-3 pb-4">
        {tree === null && !loadError ? (
          <div className="flex items-center justify-center py-12 text-xs text-muted-foreground">
            <Loader2 className="mr-2 size-3 animate-spin" strokeWidth={1.75} />
            {t('crossLoading')}
          </div>
        ) : loadError ? (
          <div className="rounded-md border border-destructive/40 bg-destructive/5 p-3 text-xs text-destructive">
            {loadError}
            <Button
              variant="outline"
              size="sm"
              className="mt-2 h-7 text-xs"
              onClick={() => void loadTree()}
            >
              {t('retry')}
            </Button>
          </div>
        ) : tree ? (
          <DirectoryView
            tree={tree}
            selfEmployeeId={selfEmployeeId}
            onPick={setSelectedReceiver}
          />
        ) : null}
      </div>
    </div>
  );
}

function DirectoryView({
  tree,
  selfEmployeeId,
  onPick,
}: {
  tree: OrgTreeResponse;
  selfEmployeeId: string;
  onPick: (r: SelectedReceiver) => void;
}) {
  const t = useTranslations('myAgent');

  // Group employees by department; exclude the caller and anyone without an
  // agent (a hire who hasn't been provisioned). Inactive agents (paused /
  // archived) stay visible but greyed out so the user knows they exist.
  const groups = useMemo(() => {
    const deptName = new Map(tree.departments.map((d) => [d.id, d.name]));
    const buckets = new Map<string, { name: string; nodes: OrgTreeNode[] }>();
    for (const n of tree.nodes) {
      if (n.employee.id === selfEmployeeId) continue;
      if (!n.agent) continue;
      const key = n.departmentId ?? '__unassigned__';
      const name = n.departmentId
        ? deptName.get(n.departmentId) ?? t('crossDeptUnassigned')
        : t('crossDeptUnassigned');
      if (!buckets.has(key)) buckets.set(key, { name, nodes: [] });
      buckets.get(key)!.nodes.push(n);
    }
    // sort: real depts alphabetical, unassigned last
    return Array.from(buckets.entries())
      .sort(([a], [b]) => {
        if (a === '__unassigned__') return 1;
        if (b === '__unassigned__') return -1;
        return buckets.get(a)!.name.localeCompare(buckets.get(b)!.name);
      })
      .map(([key, v]) => ({ key, name: v.name, nodes: v.nodes }));
  }, [tree, selfEmployeeId, t]);

  if (groups.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center gap-3 py-16 text-center">
        <div className="rounded-full border bg-background p-3">
          <Users className="size-5 text-primary" strokeWidth={1.75} />
        </div>
        <div className="px-6">
          <p className="text-sm font-medium">{t('crossListEmptyTitle')}</p>
          <p className="mt-1 text-xs text-muted-foreground">{t('crossListEmptyBody')}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {groups.map((g) => (
        <section key={g.key}>
          <h3 className="px-2 pb-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
            {g.name}
          </h3>
          <ul className="space-y-1">
            {g.nodes.map((n) => {
              const agent = n.agent!;
              const inactive = agent.status === 'paused' || agent.status === 'archived';
              return (
                <li key={n.employee.id}>
                  <button
                    type="button"
                    disabled={inactive}
                    onClick={() =>
                      onPick({
                        agentId: agent.id,
                        agentName: agent.name,
                        employeeName: n.employee.name,
                        employeeTitle: n.employee.title,
                        employeeAvatarUrl: n.employee.avatarUrl,
                      })
                    }
                    className={cn(
                      'group flex w-full items-center gap-2.5 rounded-md border bg-card p-2.5 text-left transition',
                      inactive
                        ? 'cursor-not-allowed opacity-50'
                        : 'hover:border-primary/40 hover:bg-muted/40'
                    )}
                  >
                    <AgentAvatar
                      employeeName={n.employee.name}
                      employeeAvatarUrl={n.employee.avatarUrl}
                      agentStatus={agent.status}
                      size="sm"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="truncate text-xs font-medium">{n.employee.name}</span>
                        {n.employee.title ? (
                          <span className="truncate text-[10px] text-muted-foreground">
                            · {n.employee.title}
                          </span>
                        ) : null}
                      </div>
                      <div className="mt-0.5 flex items-center gap-1.5 text-[10px] text-muted-foreground">
                        <span>{t('crossAgentLabel', { name: agent.name })}</span>
                        {inactive ? (
                          <Badge
                            variant="outline"
                            className="h-3.5 px-1 text-[9px] uppercase tracking-wide"
                          >
                            {agent.status === 'paused'
                              ? t('crossAgentInactive')
                              : t('crossAgentArchived')}
                          </Badge>
                        ) : null}
                      </div>
                    </div>
                    {!inactive ? (
                      <ChevronRight
                        className="size-3 shrink-0 text-muted-foreground/50 transition group-hover:text-primary"
                        strokeWidth={1.75}
                      />
                    ) : null}
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}

function ReadOnlyChat({
  receiver,
  onBack,
}: {
  receiver: SelectedReceiver;
  onBack: () => void;
}) {
  const t = useTranslations('myAgent');
  const [inputValue, setInputValue] = useState('');
  const inputRef = useRef<HTMLTextAreaElement>(null);

  const { messages, sendMessage, status, stop, error } = useChat({
    transport: new DefaultChatTransport({
      api: `/api/agents/${receiver.agentId}/chat-readonly`,
    }),
  });

  const isStreaming = status === 'streaming' || status === 'submitted';
  const hasError = status === 'error' || !!error;

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!inputValue.trim() || isStreaming) return;
    sendMessage({ text: inputValue });
    setInputValue('');
    if (inputRef.current) inputRef.current.style.height = 'auto';
  }

  return (
    <div className="flex h-full flex-col">
      {/* Header — back + receiver identity */}
      <div className="flex items-center gap-2 border-b bg-card px-3 py-2">
        <Button variant="ghost" size="sm" className="h-7 gap-1 text-xs" onClick={onBack}>
          <ArrowLeft className="size-3" strokeWidth={1.75} />
          {t('crossBackToList')}
        </Button>
        <div className="ml-1 flex min-w-0 items-center gap-2">
          <AgentAvatar
            employeeName={receiver.employeeName}
            employeeAvatarUrl={receiver.employeeAvatarUrl}
            agentStatus="active"
            size="sm"
          />
          <div className="min-w-0">
            <div className="truncate text-xs font-semibold">{receiver.agentName}</div>
            <div className="truncate text-[10px] text-muted-foreground">
              {receiver.employeeName}
              {receiver.employeeTitle ? ` · ${receiver.employeeTitle}` : ''}
            </div>
          </div>
        </div>
      </div>

      {/* Read-only banner — amber, with a Link to /messages for the
          A2A escape hatch (api.md §4.1b decision matrix) */}
      <div className="flex items-start gap-2 border-b bg-amber-500/10 px-3 py-2 text-xs text-amber-900 dark:text-amber-200">
        <ShieldAlert className="mt-0.5 size-3.5 shrink-0" strokeWidth={1.75} />
        <div className="flex-1">
          <span className="font-medium">{t('crossReadOnlyBannerTitle')}</span>{' '}
          <span className="text-amber-900/85 dark:text-amber-200/85">
            {t('crossReadOnlyBannerBody', { agentName: receiver.agentName })}
          </span>{' '}
          <Link
            href="/messages"
            className="font-medium underline underline-offset-2 hover:text-foreground"
          >
            {t('crossReadOnlyLink')}
          </Link>
        </div>
      </div>

      {/* Chat scroll area */}
      <div className="flex-1 overflow-y-auto p-4">
        <div className="space-y-3">
          {messages.length === 0 ? (
            <CrossEmptyState receiver={receiver} />
          ) : (
            messages.map((m) => <MessageBubble key={m.id} message={m} />)
          )}
          {isStreaming ? (
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <Loader2 className="size-3 animate-spin" strokeWidth={1.75} /> {t('thinking')}
            </div>
          ) : null}
          {hasError ? (
            <div className="flex items-start gap-2 rounded-md border border-destructive/40 bg-destructive/5 p-2.5 text-xs">
              <AlertTriangle
                className="mt-0.5 size-3.5 shrink-0 text-destructive"
                strokeWidth={1.75}
              />
              <div className="flex min-w-0 flex-1 flex-col gap-1">
                <span className="font-medium text-destructive">{t('chatErrorTitle')}</span>
                <span className="text-muted-foreground">
                  {error?.message ?? t('chatErrorBody')}
                </span>
              </div>
            </div>
          ) : null}
        </div>
      </div>

      {/* Input */}
      <form onSubmit={handleSubmit} className="border-t p-3">
        <Card className="p-2">
          <textarea
            ref={inputRef}
            value={inputValue}
            onChange={(e) => setInputValue(e.target.value)}
            placeholder={t('crossPlaceholder', { agentName: receiver.agentName })}
            className="max-h-32 min-h-9 w-full resize-none bg-transparent px-2 py-1 text-sm focus:outline-none"
            disabled={isStreaming}
            rows={1}
            onInput={(e) => {
              const el = e.currentTarget;
              el.style.height = 'auto';
              el.style.height = `${Math.min(el.scrollHeight, 128)}px`;
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                handleSubmit(e);
              }
            }}
          />
          <div className="flex items-center justify-between px-1 pt-1">
            <span className="text-[10px] text-muted-foreground">{t('hintEnterToSend')}</span>
            {isStreaming ? (
              <Button type="button" size="sm" variant="secondary" onClick={() => stop()}>
                <Square className="size-3" strokeWidth={1.75} /> {t('stop')}
              </Button>
            ) : (
              <Button type="submit" size="sm" disabled={!inputValue.trim()}>
                <ArrowUp className="size-3.5" strokeWidth={1.75} /> {t('send')}
              </Button>
            )}
          </div>
        </Card>
      </form>
    </div>
  );
}

function CrossEmptyState({ receiver }: { receiver: SelectedReceiver }) {
  const t = useTranslations('myAgent');
  return (
    <div className="flex h-full flex-col items-center justify-center gap-2 py-12 text-center text-sm text-muted-foreground">
      <div className="rounded-full border bg-background p-3">
        <MessageSquare className="size-5 text-primary" strokeWidth={1.75} />
      </div>
      <p className="font-medium text-foreground">
        {t('crossChatEmptyTitle', { agentName: receiver.agentName })}
      </p>
      <p className="max-w-xs text-xs">
        {t('crossChatEmptyBody', { employeeName: receiver.employeeName })}
      </p>
    </div>
  );
}
