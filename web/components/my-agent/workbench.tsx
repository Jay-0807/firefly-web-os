'use client';

import { useState, useRef, useCallback, useLayoutEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useChat } from '@ai-sdk/react';
import { DefaultChatTransport } from 'ai';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Bookmark,
  BookmarkCheck,
  Bot,
  Loader2,
  Play,
  RotateCw,
  Square,
} from 'lucide-react';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';
import { cn } from '@/lib/utils';
import { AgentAvatar } from '@/components/shared/agent-avatar';
import { api } from '@/lib/api-client';
import { humanizeError } from '@/lib/errors';
import { WorkbenchRightRail } from './right-rail';
import { WorkbenchArtifacts, hasLatestArtifact } from './artifacts';
import { MessageBubble } from './message-bubble';
import { CrossAgentChatPanel } from './cross-agent-chat-panel';

type AgentSummary = {
  id: string;
  name: string;
  model: string;
  status: 'draft' | 'active' | 'paused' | 'archived';
};

type OwnerSummary = {
  id: string;
  name: string;
  title: string;
};

const PAGE_SIZE = 50;
const NEAR_BOTTOM_PX = 80;

export function MyAgentWorkbench({ agent, owner }: { agent: AgentSummary; owner: OwnerSummary }) {
  const t = useTranslations('myAgent');
  const tCommon = useTranslations('common');
  const tErr = useTranslations('errors');
  const router = useRouter();
  const [inputValue, setInputValue] = useState('');
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [userScrolledUp, setUserScrolledUp] = useState(false);
  const [activating, setActivating] = useState(false);
  // ui.md §4.4 — left-pane tab. 'self' = useChat with own agent (default),
  // 'cross' = read-only chat with another employee's agent (L2 layer).
  // Inline view, no router push.
  const [view, setView] = useState<'self' | 'cross'>('self');
  const scrollRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  const { messages, sendMessage, status, stop, regenerate, error } = useChat({
    transport: new DefaultChatTransport({ api: `/api/agents/${agent.id}/chat` }),
  });

  const isStreaming = status === 'streaming' || status === 'submitted';
  const hasError = status === 'error' || !!error;
  // 'draft' is no longer treated as inactive — new agents are 'active' by
  // default after org save. Only admin-set paused / archived blocks chat.
  const inactive = agent.status === 'paused' || agent.status === 'archived';
  const showArtifacts = hasLatestArtifact(messages);

  // Jobs critique P1 #5 — when a chat has hundreds of messages we only
  // render the most recent `visibleCount`. "Load earlier" raises the cap.
  const totalMessages = messages.length;
  const visibleMessages =
    totalMessages > visibleCount ? messages.slice(-visibleCount) : messages;
  const hiddenCount = totalMessages - visibleMessages.length;

  // Jobs critique P1 #7 — track whether the user has scrolled away from
  // the bottom. Auto-scroll pauses whenever they have; a "New messages"
  // pill lets them jump back down.
  const handleScroll = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    setUserScrolledUp(distanceFromBottom > NEAR_BOTTOM_PX);
  }, []);

  // Follow content growth (new messages + streaming parts). `useLayoutEffect`
  // fires before paint so `scrollTo` runs against the final layout.
  useLayoutEffect(() => {
    const el = scrollRef.current;
    const content = contentRef.current;
    if (!el || !content) return;
    const scroll = () => {
      if (userScrolledUp) return;
      el.scrollTo({
        top: el.scrollHeight,
        behavior: isStreaming ? 'auto' : 'smooth',
      });
    };
    scroll();
    const ro = new ResizeObserver(scroll);
    ro.observe(content);
    return () => ro.disconnect();
  }, [isStreaming, userScrolledUp]);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!inputValue.trim() || isStreaming || inactive) return;
    sendMessage({ text: inputValue });
    setInputValue('');
    if (inputRef.current) inputRef.current.style.height = 'auto';
  }

  async function handleActivate() {
    if (activating) return;
    setActivating(true);
    try {
      await api.post(`/api/agents/${agent.id}/activate`);
      // Step D batch-2 U6: refresh server components instead of full reload
      // — preserves chat input draft, scroll position, and the cross-agent
      // tab's open conversation.
      router.refresh();
    } catch (e) {
      toast.error(t('activateFailed'), { description: tErr(humanizeError(e)) });
    } finally {
      setActivating(false);
    }
  }

  // Jobs critique P1 #9 — RightRail task click focuses a task in this chat:
  // prefill the textarea with a scoped prompt so the user can send it in one
  // keystroke. This is the "workbench-internal focus" from the brief.
  const handleFocusTask = useCallback(
    (task: { title: string }) => {
      setInputValue(t('focusTaskPrompt', { title: task.title }));
      inputRef.current?.focus();
      // grow textarea to fit the prefilled text
      if (inputRef.current) {
        inputRef.current.style.height = 'auto';
        inputRef.current.style.height = `${Math.min(inputRef.current.scrollHeight, 192)}px`;
      }
    },
    [t]
  );

  function scrollToBottom() {
    const el = scrollRef.current;
    if (!el) return;
    setUserScrolledUp(false);
    el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
  }

  return (
    <div className="flex h-full flex-col">
      {/* Agent status bar — serif h1 aligns with /organization per Jobs §4.1 */}
      <div className="flex h-14 items-center justify-between border-b bg-card px-5">
        <div className="flex items-center gap-3">
          <AgentAvatar employeeName={owner.name} agentStatus={agent.status} size="sm" />
          <div className="min-w-0">
            <h1 className="font-serif text-lg leading-tight tracking-tight">{agent.name}</h1>
            <p className="text-[11px] text-muted-foreground">
              {t('representsEmployee', { name: owner.name, title: owner.title })}
            </p>
          </div>
          <Badge variant={agent.status === 'active' ? 'success' : 'warning'} className="ml-2 capitalize">
            {tCommon(agent.status as 'active' | 'draft' | 'paused' | 'archived')}
          </Badge>
        </div>
      </div>

      <div className="flex min-h-0 flex-1">
        {/* Left: conversation */}
        <section
          className={cn(
            'flex shrink-0 flex-col border-r bg-card/40',
            showArtifacts ? 'w-[420px]' : 'flex-1'
          )}
        >
          {/* Tab bar — segmented bookmark switch (ui.md §4.4.1) */}
          <div className="flex shrink-0 border-b bg-card">
            <TabBtn
              active={view === 'self'}
              onClick={() => setView('self')}
              icon={view === 'self' ? <BookmarkCheck className="size-3.5" strokeWidth={1.75} /> : <Bookmark className="size-3.5" strokeWidth={1.75} />}
              label={t('tabSelfChat')}
            />
            <TabBtn
              active={view === 'cross'}
              onClick={() => setView('cross')}
              icon={view === 'cross' ? <BookmarkCheck className="size-3.5" strokeWidth={1.75} /> : <Bookmark className="size-3.5" strokeWidth={1.75} />}
              label={t('tabOtherAgents')}
            />
          </div>

          {view === 'cross' ? (
            <CrossAgentChatPanel selfAgentId={agent.id} selfEmployeeId={owner.id} />
          ) : (
            <SelfChatPane
              scrollRef={scrollRef}
              handleScroll={handleScroll}
              contentRef={contentRef}
              hiddenCount={hiddenCount}
              setVisibleCount={setVisibleCount}
              messages={messages}
              visibleMessages={visibleMessages}
              owner={owner}
              isStreaming={isStreaming}
              hasError={hasError}
              error={error}
              regenerate={regenerate}
              userScrolledUp={userScrolledUp}
              scrollToBottom={scrollToBottom}
              inactive={inactive}
              agentStatus={agent.status}
              activating={activating}
              handleActivate={handleActivate}
              handleSubmit={handleSubmit}
              inputRef={inputRef}
              inputValue={inputValue}
              setInputValue={setInputValue}
              agentName={agent.name}
              agentModel={agent.model}
              stop={stop}
              t={t}
              tCommon={tCommon}
            />
          )}
        </section>

        {/* Middle: artifacts — only mounts when there's real assistant output */}
        {showArtifacts ? (
          <section className="min-w-0 flex-1">
            <WorkbenchArtifacts messages={messages} />
          </section>
        ) : null}

        {/* Right: personal stats + inbox + tasks */}
        <aside className="w-[320px] shrink-0 border-l bg-card/40">
          <WorkbenchRightRail employeeId={owner.id} onFocusTask={handleFocusTask} />
        </aside>
      </div>
    </div>
  );
}

function TabBtn({
  active,
  onClick,
  icon,
  label,
}: {
  active: boolean;
  onClick: () => void;
  icon: React.ReactNode;
  label: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'flex h-9 flex-1 items-center justify-center gap-1.5 text-xs font-medium transition',
        active
          ? 'border-b-2 border-primary text-foreground'
          : 'border-b-2 border-transparent text-muted-foreground hover:text-foreground'
      )}
    >
      {icon}
      {label}
    </button>
  );
}

// SelfChatPane — extracted from the previous in-section JSX so that the tab
// switch logic stays clean. Behavior is identical to the pre-tab workbench.
type SelfChatPaneProps = {
  scrollRef: React.RefObject<HTMLDivElement | null>;
  handleScroll: () => void;
  contentRef: React.RefObject<HTMLDivElement | null>;
  hiddenCount: number;
  setVisibleCount: React.Dispatch<React.SetStateAction<number>>;
  messages: ReturnType<typeof useChat>['messages'];
  visibleMessages: ReturnType<typeof useChat>['messages'];
  owner: OwnerSummary;
  isStreaming: boolean;
  hasError: boolean;
  error: ReturnType<typeof useChat>['error'];
  regenerate: ReturnType<typeof useChat>['regenerate'];
  userScrolledUp: boolean;
  scrollToBottom: () => void;
  inactive: boolean;
  agentStatus: AgentSummary['status'];
  activating: boolean;
  handleActivate: () => Promise<void>;
  handleSubmit: (e: React.FormEvent) => void;
  inputRef: React.RefObject<HTMLTextAreaElement | null>;
  inputValue: string;
  setInputValue: React.Dispatch<React.SetStateAction<string>>;
  agentName: string;
  agentModel: string;
  stop: ReturnType<typeof useChat>['stop'];
  t: ReturnType<typeof useTranslations>;
  tCommon: ReturnType<typeof useTranslations>;
};

function SelfChatPane(props: SelfChatPaneProps) {
  const {
    scrollRef,
    handleScroll,
    contentRef,
    hiddenCount,
    setVisibleCount,
    messages,
    visibleMessages,
    owner,
    isStreaming,
    hasError,
    error,
    regenerate,
    userScrolledUp,
    scrollToBottom,
    inactive,
    agentStatus,
    activating,
    handleActivate,
    handleSubmit,
    inputRef,
    inputValue,
    setInputValue,
    agentName,
    agentModel,
    stop,
    t,
    tCommon,
  } = props;
  void tCommon; // reserved for future shared strings
  // Step D batch-2 U7: pane-local errors namespace for humanizeError keys.
  const tErr = useTranslations('errors');
  return (
    <>
      <div
        ref={scrollRef}
        onScroll={handleScroll}
        className="relative flex-1 overflow-y-auto p-5"
      >
        <div ref={contentRef} className="space-y-4">
          {hiddenCount > 0 ? (
            <div className="flex justify-center">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setVisibleCount((n) => n + PAGE_SIZE)}
              >
                {t('loadEarlier', { count: hiddenCount })}
              </Button>
            </div>
          ) : null}

          {messages.length === 0 ? (
            <EmptyState owner={owner} />
          ) : (
            visibleMessages.map((m) => <MessageBubble key={m.id} message={m} />)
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
                  {/* Step D batch-2 U7: never show the AI SDK raw message —
                      it leaks "Anthropic" / status codes. humanizeError
                      classifies into i18n keys; aiBusy gets a retry-friendly
                      copy, everything else falls back to chatErrorBody. */}
                  {error
                    ? (() => {
                        const key = humanizeError(error);
                        return key === 'aiBusy' || key === 'aiUnavailable'
                          ? tErr(key)
                          : t('chatErrorBody');
                      })()
                    : t('chatErrorBody')}
                </span>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => regenerate()}
                className="h-7 gap-1 text-xs"
              >
                <RotateCw className="size-3" strokeWidth={1.75} /> {t('retry')}
              </Button>
            </div>
          ) : null}
        </div>

        {userScrolledUp ? (
          <button
            type="button"
            onClick={scrollToBottom}
            className="sticky bottom-3 float-right mt-2 flex items-center gap-1 rounded-full border bg-background px-2.5 py-1 text-[11px] text-muted-foreground shadow-sm hover:text-foreground"
          >
            <ArrowDown className="size-3" strokeWidth={1.75} /> {t('newMessages')}
          </button>
        ) : null}
      </div>

      <Separator />

      {inactive ? (
        <div className="flex items-start gap-2 border-t bg-amber-500/10 px-3 py-2 text-xs text-amber-900 dark:text-amber-200">
          <AlertTriangle className="mt-0.5 size-3.5 shrink-0" strokeWidth={1.75} />
          <div className="flex-1">
            <div className="font-medium">{t(`inactiveTitle_${agentStatus}`)}</div>
            <div className="text-amber-900/80 dark:text-amber-200/80">
              {t(`inactiveBody_${agentStatus}`)}
            </div>
          </div>
          {agentStatus === 'paused' ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleActivate}
              disabled={activating}
              className="h-7 gap-1 text-xs"
            >
              {activating ? (
                <Loader2 className="size-3 animate-spin" strokeWidth={1.75} />
              ) : (
                <Play className="size-3" strokeWidth={1.75} />
              )}
              {t('resumeAgent')}
            </Button>
          ) : null}
        </div>
      ) : null}

      <form onSubmit={handleSubmit} className="p-3">
        <Card className="p-2">
          <textarea
            ref={inputRef}
            value={inputValue}
            onChange={(e) => setInputValue(e.target.value)}
            placeholder={inactive ? t('agentInactive') : t('messagePlaceholder', { agentName })}
            className="max-h-48 min-h-10 w-full resize-none bg-transparent px-2 py-1 text-sm focus:outline-none"
            disabled={inactive || isStreaming}
            rows={1}
            onInput={(e) => {
              const el = e.currentTarget;
              el.style.height = 'auto';
              el.style.height = `${Math.min(el.scrollHeight, 192)}px`;
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                handleSubmit(e);
              }
            }}
          />
          <div className="flex items-center justify-between px-1 pt-1">
            <div className="flex items-center gap-1 text-xs text-muted-foreground">
              <span className="font-mono">{agentModel}</span>
              <span className="px-1 text-muted-foreground/60">·</span>
              <span className="text-[11px]">{t('hintEnterToSend')}</span>
            </div>
            {isStreaming ? (
              <Button type="button" size="sm" variant="secondary" onClick={() => stop()}>
                <Square className="size-3" strokeWidth={1.75} /> {t('stop')}
              </Button>
            ) : (
              <Button type="submit" size="sm" disabled={!inputValue.trim() || inactive}>
                <ArrowUp className="size-3.5" strokeWidth={1.75} /> {t('send')}
              </Button>
            )}
          </div>
        </Card>
      </form>
    </>
  );
}

function EmptyState({ owner }: { owner: OwnerSummary }) {
  const t = useTranslations('myAgent');
  return (
    <div className="flex h-full flex-col items-center justify-center gap-3 py-16 text-center text-sm text-muted-foreground">
      <div className="rounded-full border bg-background p-3">
        <Bot className="size-5 text-primary" strokeWidth={1.75} />
      </div>
      <div>
        <p className="font-medium text-foreground">{t('emptyTitle', { firstName: owner.name.split(' ')[0] })}</p>
        <p className="max-w-xs text-xs">{t('emptyBody')}</p>
      </div>
    </div>
  );
}

