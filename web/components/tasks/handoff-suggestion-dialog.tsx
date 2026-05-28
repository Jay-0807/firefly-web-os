'use client';

/**
 * HandoffSuggestionDialog (W7a, MVP — see ui.md §12.4 + ideation §6).
 *
 * Mounted by callers that need to "approve a task with a SOP downstream
 * acknowledgement". The contract:
 *   - mount-time fetches /api/tasks/:id/handoff-suggestion
 *   - if the suggestion is null (no SOP, no downstream, etc.) we skip the
 *     dialog visually and call onSkipped() — the caller proceeds straight
 *     to POST /review approve, preserving legacy behaviour
 *   - if there are downstream nodes, the reviewer picks which agents take
 *     over (default: all checked) and clicks "Send handoff & complete"
 *     (POST /handoff → onDispatched) or "Skip handoff & complete" (onSkipped)
 *   - any cancel path (Esc / X) calls onCancel — the upstream task stays
 *     in under_review
 */

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Loader2, ArrowRight, AlertTriangle } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { api } from '@/lib/api-client';
import { humanizeError } from '@/lib/errors';

type AssignedAgent = {
  agentId: string;
  agentName: string;
  ownerEmployeeId: string;
  ownerName: string;
  ownerEmail: string;
};

type DownstreamNode = {
  nodeId: string;
  label: string;
  type: 'serial' | 'parallel' | 'race' | 'review_gate' | 'approval_gate';
  assignedAgents: AssignedAgent[];
};

type Suggestion = {
  upstream: { taskId: string; title: string; output: unknown };
  downstreamNodes: DownstreamNode[];
};

type Props = {
  taskId: string | null; // null → dialog stays closed
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onDispatched: () => void;
  onSkipped: () => void;
  onCancel: () => void;
};

function summarizeOutput(output: unknown): string {
  if (output == null) return '';
  if (typeof output === 'string') return output;
  try {
    return JSON.stringify(output);
  } catch {
    return String(output);
  }
}

export function HandoffSuggestionDialog({
  taskId,
  open,
  onOpenChange,
  onDispatched,
  onSkipped,
  onCancel,
}: Props) {
  const t = useTranslations('handoff');
  const tErr = useTranslations('errors');
  const [loading, setLoading] = useState(false);
  const [suggestion, setSuggestion] = useState<Suggestion | null>(null);
  // selected[nodeId] = Set<employeeId>. Default = all employees of the node.
  const [selected, setSelected] = useState<Record<string, Set<string>>>({});
  const [note, setNote] = useState('');
  const [sending, setSending] = useState(false);

  // Fetch suggestion whenever a new taskId opens. Reset state on close so a
  // future open doesn't show stale data.
  useEffect(() => {
    if (!open || !taskId) return;
    let cancelled = false;
    setLoading(true);
    setSuggestion(null);
    setNote('');
    setSelected({});

    (async () => {
      try {
        const data = await api.get<{ suggestion: Suggestion | null }>(
          `/api/tasks/${taskId}/handoff-suggestion`,
        );
        if (cancelled) return;
        const next: Suggestion | null = data?.suggestion ?? null;
        if (!next) {
          // No SOP / no downstream → dialog skips itself, caller approves.
          onSkipped();
          return;
        }
        setSuggestion(next);
        // Default: every agent of every node selected (lightest-friction
        // expression of "yes, hand it off to all of them").
        const initial: Record<string, Set<string>> = {};
        for (const node of next.downstreamNodes) {
          initial[node.nodeId] = new Set(node.assignedAgents.map((a) => a.ownerEmployeeId));
        }
        setSelected(initial);
      } catch {
        if (cancelled) return;
        // Fall back to the legacy "just complete" behaviour rather than
        // blocking the reviewer because the suggestion endpoint hiccupped.
        toast.error(t('suggestionFailed'));
        onSkipped();
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [open, taskId, onSkipped, t]);

  const totalSelected = useMemo(() => {
    return Object.values(selected).reduce((sum, set) => sum + set.size, 0);
  }, [selected]);

  const toggleAgent = useCallback((nodeId: string, employeeId: string) => {
    setSelected((prev) => {
      const next = { ...prev };
      const set = new Set(next[nodeId] ?? []);
      if (set.has(employeeId)) set.delete(employeeId);
      else set.add(employeeId);
      next[nodeId] = set;
      return next;
    });
  }, []);

  const handleSend = useCallback(async () => {
    if (!taskId || !suggestion) return;
    if (totalSelected === 0) {
      toast.error(t('noTargetsSelected'));
      return;
    }
    const targets: Array<{ employeeId: string; sopNodeId: string }> = [];
    for (const node of suggestion.downstreamNodes) {
      const set = selected[node.nodeId];
      if (!set) continue;
      for (const employeeId of set) {
        targets.push({ employeeId, sopNodeId: node.nodeId });
      }
    }
    setSending(true);
    try {
      // Note: this endpoint returns top-level `meta.partialFailure` alongside
      // `data` — apiFetch drops `meta`, so we keep raw fetch here. The same
      // ApiClientError style is reconstructed manually so callers downstream
      // never see raw `body.error.message` strings; humanizeError handles it.
      const res = await fetch(`/api/tasks/${taskId}/handoff`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ targets, note: note.trim() || undefined }),
      });
      const body = (await res.json().catch(() => null)) as
        | { data?: { dispatched: number; skipped_duplicate: number }; error?: { message?: string }; meta?: { partialFailure?: boolean } }
        | null;
      if (!res.ok || !body?.data) {
        throw new Error(`HTTP ${res.status}`);
      }
      const { dispatched, skipped_duplicate } = body.data;
      if (body.meta?.partialFailure) {
        toast.warning(t('partialFailure', { dispatched, skipped: skipped_duplicate }));
      } else if (skipped_duplicate > 0) {
        toast.success(t('dispatchSuccessWithSkips', { dispatched, skipped: skipped_duplicate }));
      } else {
        toast.success(t('dispatchSuccess', { dispatched }));
      }
      onDispatched();
    } catch (err) {
      toast.error(t('dispatchFailed'), { description: tErr(humanizeError(err)) });
    } finally {
      setSending(false);
    }
  }, [taskId, suggestion, selected, note, totalSelected, t, tErr, onDispatched]);

  // Handle Radix "open=false" change: distinguish user-cancel (Esc/X click)
  // from caller-driven close. We forward to onOpenChange so the parent can
  // also clear taskId, then call onCancel for the cancel-specific side
  // effect (don't approve).
  const handleOpenChange = useCallback(
    (next: boolean) => {
      if (!next && !sending) {
        onCancel();
      }
      onOpenChange(next);
    },
    [sending, onOpenChange, onCancel]
  );

  // While suggestion=null and loading=false the dialog should not be visible
  // (we already auto-skipped). Don't render <Dialog> at all in that case so
  // the overlay doesn't flash.
  if (!open || !taskId) return null;

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>{t('title')}</DialogTitle>
          <DialogDescription>{t('subtitle')}</DialogDescription>
        </DialogHeader>

        {loading || !suggestion ? (
          <div className="flex items-center justify-center py-10 text-sm text-muted-foreground">
            <Loader2 className="mr-2 size-4 animate-spin" strokeWidth={1.75} />
            {t('loading')}
          </div>
        ) : (
          <div className="space-y-4">
            {/* Upstream context card */}
            <div className="rounded-md bg-muted/40 p-3 text-xs">
              <div className="mb-1 text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
                {t('fromLabel')}
              </div>
              <div className="truncate font-medium">{suggestion.upstream.title}</div>
              {suggestion.upstream.output != null ? (
                <div className="mt-1 line-clamp-2 text-muted-foreground">
                  {t('outputPreview')}: {summarizeOutput(suggestion.upstream.output).slice(0, 200)}
                </div>
              ) : null}
            </div>

            {/* Downstream nodes */}
            <div className="space-y-3">
              {suggestion.downstreamNodes.map((node) => (
                <div key={node.nodeId} className="rounded-md border p-3">
                  <div className="mb-2 flex items-center gap-2 text-sm font-medium">
                    <ArrowRight className="size-3.5 text-muted-foreground" strokeWidth={1.75} />
                    <span>{node.label}</span>
                    <Badge variant="outline" className="text-[10px] capitalize">
                      {node.type.replace('_', ' ')}
                    </Badge>
                  </div>

                  {node.assignedAgents.length === 0 ? (
                    <div className="flex items-start gap-2 rounded border border-amber-200 bg-amber-50 p-2 text-xs text-amber-900">
                      <AlertTriangle className="mt-0.5 size-3.5 shrink-0" strokeWidth={1.75} />
                      <div className="flex-1">
                        <div>{t('noAgentsBanner')}</div>
                        <Link
                          href="/workflows"
                          className="mt-0.5 inline-block underline underline-offset-2"
                        >
                          {t('configureLink')}
                        </Link>
                      </div>
                    </div>
                  ) : (
                    <ul className="space-y-1">
                      {node.assignedAgents.map((a) => {
                        const isChecked = selected[node.nodeId]?.has(a.ownerEmployeeId) ?? false;
                        return (
                          <li key={a.agentId}>
                            <label className="flex cursor-pointer items-center gap-2 rounded px-1 py-0.5 text-xs hover:bg-muted/40">
                              <input
                                type="checkbox"
                                checked={isChecked}
                                onChange={() => toggleAgent(node.nodeId, a.ownerEmployeeId)}
                                className="size-3.5 rounded border-input accent-primary"
                              />
                              <span className="font-medium">{a.agentName}</span>
                              <span className="text-muted-foreground">
                                ({a.ownerName})
                              </span>
                            </label>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              ))}
            </div>

            {/* Note */}
            <div>
              <label className="mb-1 block text-xs font-medium text-muted-foreground">
                {t('noteLabel')}
              </label>
              <textarea
                value={note}
                onChange={(e) => setNote(e.target.value)}
                rows={2}
                placeholder={t('notePlaceholder')}
                className="w-full resize-none rounded-md border bg-background p-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
                maxLength={2000}
              />
            </div>
          </div>
        )}

        <DialogFooter>
          <Button
            variant="outline"
            onClick={() => {
              if (sending) return;
              onSkipped();
              onOpenChange(false);
            }}
            disabled={sending}
          >
            {t('skipButton')}
          </Button>
          <Button
            onClick={handleSend}
            disabled={sending || loading || !suggestion || totalSelected === 0}
          >
            {sending ? (
              <>
                <Loader2 className="mr-1.5 size-3.5 animate-spin" strokeWidth={1.75} />
                {t('sending')}
              </>
            ) : (
              t('sendButton')
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
