'use client';

import { useEffect, useState, useCallback, useRef } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  Inbox,
  Send,
  Target,
  ThumbsDown,
  ThumbsUp,
} from 'lucide-react';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { useEventStream } from '@/lib/use-event-stream';
import { formatRelativeTime } from '@/lib/utils';
import { PendingActionCard } from '@/components/shared/pending-action-card';
import { HandoffSuggestionDialog } from '@/components/tasks/handoff-suggestion-dialog';
import { api } from '@/lib/api-client';
import { humanizeError } from '@/lib/errors';

type Task = {
  id: string;
  title: string;
  status: string;
  // P0/F2: reviewStatus surfaces AI-review-pipeline failures so we don't
  // leave the user staring at a stuck `under_review` task with no signal.
  reviewStatus?: string | null;
  createdAt: string;
};

type A2AMessage = {
  id: string;
  type: string;
  summary: string | null;
  senderEmployeeId: string | null;
  receiverEmployeeId: string | null;
  senderApprovalStatus: string | null;
  receiverActionStatus: string | null;
  createdAt: string;
};

type Inbox = {
  pendingSenderApproval: A2AMessage[];
  pendingReceiverAction: A2AMessage[];
  recent: A2AMessage[];
};

type OnFocusTask = (task: { id: string; title: string }) => void;

export function WorkbenchRightRail({
  employeeId,
  onFocusTask,
}: {
  employeeId: string;
  onFocusTask?: OnFocusTask;
}) {
  const t = useTranslations('myAgent');
  const tCommon = useTranslations('common');
  const tErr = useTranslations('errors');
  void employeeId; // kept for future per-employee filters
  const [tasks, setTasks] = useState<Task[]>([]);
  const [inbox, setInbox] = useState<Inbox>({ pendingSenderApproval: [], pendingReceiverAction: [], recent: [] });
  // Step D batch-2 U2: track load errors so users see "list failed to load /
  // retry" instead of an empty list silently masquerading as "you have no
  // tasks". Inbox failure is especially dangerous — losing visibility on
  // pending HITL approvals can stall a whole workflow.
  const [tasksError, setTasksError] = useState<string | null>(null);
  const [inboxError, setInboxError] = useState<string | null>(null);
  // Jobs critique P1 #9 — single-open task-expand state (id or null)
  const [expandedTaskId, setExpandedTaskId] = useState<string | null>(null);
  // W7a (HITL handoff) — when reviewer clicks Approve, we hold the taskId here
  // and let HandoffSuggestionDialog drive the actual /review POST. The dialog
  // either calls onDispatched (after a successful POST /handoff) or
  // onSkipped (no SOP downstream / user chose skip), at which point we run
  // the legacy approve. onCancel leaves the task in under_review.
  const [pendingApproveTaskId, setPendingApproveTaskId] = useState<string | null>(null);
  // Step D batch-2 U3: replace window.prompt for reject reason — native
  // prompt() is unstyled, has no validation, dies on Esc, and is screen-
  // reader-hostile. The dialog gives us required-field UX, character cap,
  // and a busy spinner while the POST is in flight.
  const [rejectingTaskId, setRejectingTaskId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [rejectSubmitting, setRejectSubmitting] = useState(false);

  const loadTasks = useCallback(async () => {
    try {
      const data = await api.get<Task[]>('/api/tasks?scope=me');
      setTasks(data);
      setTasksError(null);
    } catch (e) {
      setTasksError(tErr(humanizeError(e)));
    }
  }, [tErr]);

  const loadInbox = useCallback(async () => {
    try {
      const data = await api.get<Inbox>('/api/a2a/inbox');
      setInbox(data);
      setInboxError(null);
    } catch (e) {
      const msg = tErr(humanizeError(e));
      setInboxError(msg);
      // HITL approvals shouldn't be silently invisible — surface the failure
      // even if the user isn't currently looking at the right-rail.
      toast.warning(t('rightRailInboxLoadFailed'), { description: msg });
    }
  }, [tErr, t]);

  useEffect(() => {
    void loadTasks();
    void loadInbox();
  }, [loadTasks, loadInbox]);

  useEventStream(['task', 'a2a', 'review'], (evt) => {
    if (evt.startsWith('task.')) void loadTasks();
    if (evt.startsWith('a2a.')) void loadInbox();
    // P0/F2: review.failed (Inngest task-review onFailure) needs to surface
    // the new `review_failed` badge without waiting for the next poll.
    if (evt.startsWith('review.')) void loadTasks();
  });

  const byStatus = (s: string) => tasks.filter((t) => t.status === s);
  const inProgress = [...byStatus('in_progress'), ...byStatus('awaiting_submit'), ...byStatus('pending')];
  const underReview = byStatus('under_review');
  const returned = byStatus('returned');
  const completed = byStatus('completed').slice(0, 3);

  async function approveMessage(id: string) {
    try {
      await api.post(`/api/a2a/messages/${id}/approve`);
    } catch (e) {
      toast.error(t('a2aApproveSend'), { description: tErr(humanizeError(e)) });
    }
    void loadInbox();
  }
  async function rejectMessage(id: string) {
    try {
      await api.post(`/api/a2a/messages/${id}/reject`);
    } catch (e) {
      toast.error(tCommon('reject'), { description: tErr(humanizeError(e)) });
    }
    void loadInbox();
  }
  async function acceptMessage(id: string) {
    try {
      await api.post(`/api/a2a/messages/${id}/accept`, { decision: 'accept' });
    } catch (e) {
      toast.error(tCommon('accept'), { description: tErr(humanizeError(e)) });
    }
    void loadInbox();
  }
  async function rejectReceiverMessage(id: string) {
    try {
      await api.post(`/api/a2a/messages/${id}/accept`, { decision: 'reject', note: 'Not relevant right now' });
    } catch (e) {
      toast.error(tCommon('decline'), { description: tErr(humanizeError(e)) });
    }
    void loadInbox();
  }

  // HITL task actions — closes Demo Story 2+3 (global review finding).
  // `submitTask` is the owner's "submit for review" click; `reviewTask` is the
  // reviewer's approve/reject. The server role-gates review (`manager+`), so a
  // non-manager clicking Approve just gets a toast-surfaced 403.
  const actingRef = useRef<Set<string>>(new Set());
  async function submitTask(id: string) {
    if (actingRef.current.has(id)) return;
    actingRef.current.add(id);
    try {
      await api.post(`/api/tasks/${id}/submit`);
      toast.success(t('taskSubmitted'));
      void loadTasks();
    } catch (e) {
      toast.error(t('taskSubmitFailed'), { description: tErr(humanizeError(e)) });
    } finally {
      actingRef.current.delete(id);
    }
  }
  // The bare approve POST — used after the HandoffSuggestionDialog resolves
  // (either onDispatched or onSkipped). Extracted so the dialog can drive it.
  const runApprove = useCallback(
    async (id: string) => {
      if (actingRef.current.has(id)) return;
      actingRef.current.add(id);
      try {
        await api.post(`/api/tasks/${id}/review`, { decision: 'approve' });
        toast.success(t('taskApproved'));
        void loadTasks();
      } catch (e) {
        toast.error(t('taskReviewFailed'), { description: tErr(humanizeError(e)) });
      } finally {
        actingRef.current.delete(id);
      }
    },
    [loadTasks, t, tErr]
  );

  async function reviewTask(id: string, decision: 'approve' | 'reject') {
    if (actingRef.current.has(id)) return;
    if (decision === 'approve') {
      // Open the handoff dialog. It will fetch the suggestion and either:
      //   (a) auto-skip (no SOP downstream) → onSkipped → runApprove
      //   (b) user picks "Skip handoff & complete" → onSkipped → runApprove
      //   (c) user picks "Send handoff & complete" → POST /handoff → onDispatched → runApprove
      //   (d) user cancels (Esc/X) → onCancel → leave task in under_review
      setPendingApproveTaskId(id);
      return;
    }
    // Step D batch-2 U3: open the styled reject dialog instead of
    // window.prompt — actual POST happens in submitReject().
    setRejectReason('');
    setRejectingTaskId(id);
  }

  async function submitReject() {
    const id = rejectingTaskId;
    const note = rejectReason.trim();
    if (!id || !note || rejectSubmitting) return;
    setRejectSubmitting(true);
    actingRef.current.add(id);
    try {
      await api.post(`/api/tasks/${id}/review`, { decision: 'reject', note });
      toast.success(t('taskRejected'));
      setRejectingTaskId(null);
      setRejectReason('');
      void loadTasks();
    } catch (e) {
      toast.error(t('taskReviewFailed'), { description: tErr(humanizeError(e)) });
    } finally {
      actingRef.current.delete(id);
      setRejectSubmitting(false);
    }
  }

  return (
    <div className="flex h-full flex-col">
      <div className="p-4">
        <h2 className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{t('rightRailToday')}</h2>
        <div className="mt-2 grid grid-cols-2 gap-2">
          <Stat label={t('rightRailInProgress')} value={inProgress.length} tone="info" />
          <Stat
            label={t('rightRailAwaiting')}
            value={inbox.pendingSenderApproval.length + inbox.pendingReceiverAction.length + returned.length}
            tone="warning"
          />
        </div>
      </div>
      <Separator />

      <div className="flex-1 overflow-y-auto">
        {/* Step D batch-2 U2: surface load errors instead of pretending the
            list is empty. Inbox failure is especially load-bearing — pending
            HITL approvals must not be silently invisible. */}
        {(tasksError || inboxError) && (
          <div className="space-y-2 p-4">
            {tasksError && (
              <div className="flex items-start justify-between gap-2 rounded-md border border-destructive/40 bg-destructive/5 p-3 text-xs text-destructive">
                <div className="flex items-start gap-1.5">
                  <AlertCircle className="mt-0.5 size-3 shrink-0" strokeWidth={1.75} />
                  <span>{t('rightRailTasksLoadFailed')}：{tasksError}</span>
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  className="h-6 px-2 text-xs"
                  onClick={() => void loadTasks()}
                >
                  {t('rightRailRetry')}
                </Button>
              </div>
            )}
            {inboxError && (
              <div className="flex items-start justify-between gap-2 rounded-md border border-destructive/40 bg-destructive/5 p-3 text-xs text-destructive">
                <div className="flex items-start gap-1.5">
                  <AlertCircle className="mt-0.5 size-3 shrink-0" strokeWidth={1.75} />
                  <span>{t('rightRailInboxLoadFailed')}：{inboxError}</span>
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  className="h-6 px-2 text-xs"
                  onClick={() => void loadInbox()}
                >
                  {t('rightRailRetry')}
                </Button>
              </div>
            )}
          </div>
        )}

        {/* Pending HITL */}
        {(inbox.pendingSenderApproval.length > 0 || inbox.pendingReceiverAction.length > 0) && (
          <div className="space-y-2 p-4">
            <h3 className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wide text-muted-foreground">
              <AlertCircle className="size-3" strokeWidth={1.75} /> {t('rightRailPending')}
            </h3>
            {inbox.pendingSenderApproval.map((m) => (
              <PendingActionCard
                key={m.id}
                type="a2a-send"
                title={t('a2aApproveOutgoing', { type: m.type.toUpperCase() })}
                description={m.summary ?? undefined}
                actions={[
                  { label: tCommon('reject'), variant: 'outline', onClick: () => rejectMessage(m.id) },
                  { label: t('a2aApproveSend'), onClick: () => approveMessage(m.id) },
                ]}
              />
            ))}
            {inbox.pendingReceiverAction.map((m) => (
              <PendingActionCard
                key={m.id}
                type="a2a-accept"
                title={t('a2aIncoming', { type: m.type.toUpperCase() })}
                description={m.summary ?? undefined}
                actions={[
                  { label: tCommon('decline'), variant: 'outline', onClick: () => rejectReceiverMessage(m.id) },
                  { label: tCommon('accept'), onClick: () => acceptMessage(m.id) },
                ]}
              />
            ))}
          </div>
        )}

        {/* Tasks */}
        <div className="space-y-3 p-4">
          <TaskGroup
            title={t('rightRailInProgressGroup')}
            icon={Clock}
            tasks={inProgress}
            empty={t('rightRailNoActive')}
            expandedTaskId={expandedTaskId}
            setExpandedTaskId={setExpandedTaskId}
            onFocusTask={onFocusTask}
            onSubmitTask={submitTask}
          />
          {underReview.length > 0 ? (
            <TaskGroup
              title={t('rightRailUnderReview')}
              icon={AlertCircle}
              tasks={underReview}
              empty={tCommon('none')}
              expandedTaskId={expandedTaskId}
              setExpandedTaskId={setExpandedTaskId}
              onFocusTask={onFocusTask}
              onReviewTask={reviewTask}
            />
          ) : null}
          {returned.length > 0 ? (
            <TaskGroup
              title={t('rightRailReturned')}
              icon={AlertCircle}
              tasks={returned}
              empty={tCommon('none')}
              expandedTaskId={expandedTaskId}
              setExpandedTaskId={setExpandedTaskId}
              onFocusTask={onFocusTask}
              onSubmitTask={submitTask}
            />
          ) : null}
          <TaskGroup
            title={t('rightRailRecentlyDone')}
            icon={CheckCircle2}
            tasks={completed}
            empty={t('rightRailNoCompleted')}
            expandedTaskId={expandedTaskId}
            setExpandedTaskId={setExpandedTaskId}
            onFocusTask={onFocusTask}
          />
        </div>
      </div>

      <HandoffSuggestionDialog
        taskId={pendingApproveTaskId}
        open={pendingApproveTaskId !== null}
        onOpenChange={(next) => {
          if (!next) setPendingApproveTaskId(null);
        }}
        onDispatched={() => {
          if (pendingApproveTaskId) void runApprove(pendingApproveTaskId);
          setPendingApproveTaskId(null);
        }}
        onSkipped={() => {
          if (pendingApproveTaskId) void runApprove(pendingApproveTaskId);
          setPendingApproveTaskId(null);
        }}
        onCancel={() => {
          // Reviewer dismissed without approving — leave task in under_review.
          setPendingApproveTaskId(null);
        }}
      />

      {/* Step D batch-2 U3: styled reject reason dialog (replaces window.prompt) */}
      <Dialog
        open={rejectingTaskId !== null}
        onOpenChange={(next) => {
          if (!next && !rejectSubmitting) {
            setRejectingTaskId(null);
            setRejectReason('');
          }
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{t('rejectDialogTitle')}</DialogTitle>
            <DialogDescription>{t('rejectDialogDescription')}</DialogDescription>
          </DialogHeader>
          <div className="space-y-1.5">
            <textarea
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              rows={4}
              placeholder={t('rejectDialogPlaceholder')}
              className="w-full resize-none rounded-md border bg-background p-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
              maxLength={200}
              autoFocus
            />
            <div className="flex justify-end text-xs text-muted-foreground">
              {rejectReason.length}/200
            </div>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => {
                setRejectingTaskId(null);
                setRejectReason('');
              }}
              disabled={rejectSubmitting}
            >
              {tCommon('cancel')}
            </Button>
            <Button
              onClick={() => void submitReject()}
              disabled={!rejectReason.trim() || rejectSubmitting}
            >
              {rejectSubmitting ? t('rejectDialogSubmitting') : tCommon('reject')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function Stat({ label, value, tone }: { label: string; value: number; tone: 'info' | 'warning' }) {
  return (
    <Card className="p-3">
      <div className="text-xl font-semibold leading-tight tracking-tight">{value}</div>
      <div className={tone === 'warning' && value > 0 ? 'text-xs text-primary' : 'text-xs text-muted-foreground'}>
        {label}
      </div>
    </Card>
  );
}

function TaskGroup({
  title,
  icon: Icon,
  tasks,
  empty,
  expandedTaskId,
  setExpandedTaskId,
  onFocusTask,
  onSubmitTask,
  onReviewTask,
}: {
  title: string;
  icon: React.ElementType;
  tasks: Task[];
  empty: string;
  expandedTaskId: string | null;
  setExpandedTaskId: (id: string | null) => void;
  onFocusTask?: OnFocusTask;
  onSubmitTask?: (id: string) => void;
  onReviewTask?: (id: string, decision: 'approve' | 'reject') => void;
}) {
  const t = useTranslations('myAgent');
  const tCommon = useTranslations('common');
  return (
    <div>
      <h3 className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wide text-muted-foreground">
        <Icon className="size-3" strokeWidth={1.75} /> {title}
      </h3>
      <ul className="mt-2 space-y-1">
        {tasks.length === 0 ? (
          <li className="text-xs text-muted-foreground">{empty}</li>
        ) : (
          tasks.map((task) => {
            const isOpen = expandedTaskId === task.id;
            // P0/F2: when Inngest task-review exhausts retries it sets
            // reviewStatus='review_failed'. Render a destructive badge and a
            // hint subtitle so reviewers know AI review didn't run and they
            // need to take over manually.
            const isReviewFailed = task.reviewStatus === 'review_failed';
            return (
              <li key={task.id} className="rounded-md border bg-card">
                <button
                  type="button"
                  onClick={() => setExpandedTaskId(isOpen ? null : task.id)}
                  className="flex w-full items-start gap-2 px-2.5 py-1.5 text-left text-xs hover:bg-muted/40"
                  aria-expanded={isOpen}
                >
                  {isOpen ? (
                    <ChevronDown
                      className="mt-0.5 size-3 shrink-0 text-muted-foreground"
                      strokeWidth={1.75}
                    />
                  ) : (
                    <ChevronRight
                      className="mt-0.5 size-3 shrink-0 text-muted-foreground"
                      strokeWidth={1.75}
                    />
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-medium">{task.title}</div>
                    <div className="text-muted-foreground">
                      {isReviewFailed ? (
                        <Badge variant="destructive" className="mr-1 text-[10px] capitalize">
                          {task.status.replace('_', ' ')}
                        </Badge>
                      ) : (
                        <Badge variant="outline" className="mr-1 text-[10px] capitalize">
                          {task.status.replace('_', ' ')}
                        </Badge>
                      )}
                      {formatRelativeTime(task.createdAt)}
                    </div>
                    {isReviewFailed ? (
                      <div className="mt-0.5 text-[10px] text-destructive">
                        {tCommon('taskReviewFailedHint')}
                      </div>
                    ) : null}
                  </div>
                </button>
                {isOpen ? (
                  <div className="border-t px-3 py-2">
                    <div className="mb-1.5 flex items-center gap-1.5 text-[10px] uppercase tracking-wide text-muted-foreground">
                      <Inbox className="size-3" strokeWidth={1.75} />
                      {t('taskDetails')}
                    </div>
                    <div className="text-[11px] text-muted-foreground">
                      {t('taskCreatedAt', { when: formatRelativeTime(task.createdAt) })}
                    </div>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {onFocusTask ? (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onFocusTask({ id: task.id, title: task.title });
                          }}
                          className="inline-flex items-center gap-1 rounded border border-primary/30 bg-primary/5 px-2 py-0.5 text-[11px] text-primary hover:bg-primary/10"
                        >
                          <Target className="size-3" strokeWidth={1.75} /> {t('focusInChat')}
                        </button>
                      ) : null}
                      {onSubmitTask ? (
                        <Button
                          size="sm"
                          variant="default"
                          className="h-7 gap-1 px-2 text-[11px]"
                          onClick={(e) => {
                            e.stopPropagation();
                            onSubmitTask(task.id);
                          }}
                        >
                          <Send className="size-3" strokeWidth={1.75} /> {t('taskSubmit')}
                        </Button>
                      ) : null}
                      {onReviewTask ? (
                        <>
                          <Button
                            size="sm"
                            variant="default"
                            className="h-7 gap-1 px-2 text-[11px]"
                            onClick={(e) => {
                              e.stopPropagation();
                              onReviewTask(task.id, 'approve');
                            }}
                          >
                            <ThumbsUp className="size-3" strokeWidth={1.75} /> {t('taskApprove')}
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-7 gap-1 px-2 text-[11px]"
                            onClick={(e) => {
                              e.stopPropagation();
                              onReviewTask(task.id, 'reject');
                            }}
                          >
                            <ThumbsDown className="size-3" strokeWidth={1.75} /> {t('taskReject')}
                          </Button>
                        </>
                      ) : null}
                    </div>
                  </div>
                ) : null}
              </li>
            );
          })
        )}
      </ul>
    </div>
  );
}
