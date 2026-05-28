'use client';

import { useEffect, useState, useMemo, useCallback } from 'react';
import { Loader2, ScrollText, Bot, RotateCcw } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { ScrollArea } from '@/components/ui/scroll-area';
import { AgentAvatar } from '@/components/shared/agent-avatar';
import { cn } from '@/lib/utils';
import { api } from '@/lib/api-client';
import { humanizeError } from '@/lib/errors';

/**
 * PromptInitDialog — HITL preview for the auto-init system-prompt flow.
 *
 * Mirrors SkillInitDialog (ui.md §6.10) but for `agents.system_prompt`.
 *
 *   open → POST /api/agents/match-prompts → render staged prompts (textarea)
 *   user can: edit a prompt · restore a single recommendation · restore all · cancel
 *   apply → POST /api/agents/prompts/batch-update → toast + onApplied()
 *
 * Contract: ui.md §6.11. Backend: api.md §5.5 + §5.6.
 *
 * Why a separate dialog from SkillInitDialog (not merged):
 *   - Concern separation: skill = capability (LLM relatively objective);
 *     prompt = identity (user wants more personalization).
 *   - Failure-domain isolation: skill LLM failure shouldn't block prompt and
 *     vice versa.
 *   - User control: lets the user run them in any order or just one at a time.
 */

const SYSTEM_PROMPT_MIN = 200;
const SYSTEM_PROMPT_MAX = 2000;

type Generation = {
  employeeId: string;
  employeeName: string;
  employeeTitle: string;
  agentId: string;
  currentSystemPrompt: string | null;
  recommendedSystemPrompt: string;
  reasoning: string;
};

type MatchResponse = {
  generations: Generation[];
  orgName: string;
};

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Called after a successful batch-update so the parent can refresh the tree. */
  onApplied: () => void;
};

export function PromptInitDialog({ open, onOpenChange, onApplied }: Props) {
  const t = useTranslations('organization');
  const tCommon = useTranslations('common');
  const tErr = useTranslations('errors');

  const [loading, setLoading] = useState(false);
  const [data, setData] = useState<MatchResponse | null>(null);
  const [warning, setWarning] = useState<string | null>(null);
  /** Working copy of system prompts per agent. Mutated by edits. */
  const [staged, setStaged] = useState<Record<string, string>>({});
  const [applying, setApplying] = useState(false);

  // Fetch on open.
  useEffect(() => {
    if (!open) {
      setData(null);
      setStaged({});
      setWarning(null);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setWarning(null);
    // This endpoint returns top-level `meta.warning` outside `data` —
    // apiFetch drops `meta`, so we keep raw fetch here. Errors still flow
    // through humanizeError for consistent i18n.
    fetch('/api/agents/match-prompts', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    })
      .then(async (res) => {
        const json = await res.json().catch(() => null);
        if (!res.ok) {
          throw new Error(`HTTP ${res.status}`);
        }
        return json;
      })
      .then((body) => {
        if (cancelled) return;
        const payload = body.data as MatchResponse;
        setData(payload);
        setWarning(body.meta?.warning ?? null);
        const initial: Record<string, string> = {};
        for (const g of payload.generations) {
          initial[g.agentId] = g.recommendedSystemPrompt;
        }
        setStaged(initial);
      })
      .catch((e) => {
        if (cancelled) return;
        toast.error(t('autoPromptsApplyFailed'), { description: tErr(humanizeError(e)) });
        onOpenChange(false);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, t, tErr, onOpenChange]);

  const updatePrompt = useCallback((agentId: string, value: string) => {
    setStaged((s) => ({ ...s, [agentId]: value }));
  }, []);

  const restoreOne = useCallback(
    (agentId: string) => {
      if (!data) return;
      const g = data.generations.find((x) => x.agentId === agentId);
      if (!g) return;
      setStaged((s) => ({ ...s, [agentId]: g.recommendedSystemPrompt }));
    },
    [data]
  );

  const restoreAll = useCallback(() => {
    if (!data) return;
    const next: Record<string, string> = {};
    for (const g of data.generations) {
      next[g.agentId] = g.recommendedSystemPrompt;
    }
    setStaged(next);
  }, [data]);

  // Count of rows that are currently within valid length range (= apply-eligible).
  const applicable = useMemo(() => {
    if (!data) return 0;
    return data.generations.filter((g) => {
      const text = staged[g.agentId] ?? '';
      return text.length >= SYSTEM_PROMPT_MIN && text.length <= SYSTEM_PROMPT_MAX;
    }).length;
  }, [data, staged]);

  const apply = useCallback(async () => {
    if (!data) return;

    const updates = data.generations
      .map((g) => ({ agentId: g.agentId, systemPrompt: staged[g.agentId] ?? '' }))
      .filter(
        (u) =>
          u.systemPrompt.length >= SYSTEM_PROMPT_MIN &&
          u.systemPrompt.length <= SYSTEM_PROMPT_MAX
      );

    if (updates.length === 0) {
      toast.warning(t('autoPromptsNothingToApply'));
      return;
    }

    setApplying(true);
    try {
      const result = await api.post<{ updated: number; failed: Array<{ agentId: string; error: string }> }>(
        '/api/agents/prompts/batch-update',
        { updates },
      );
      const updated = result.updated ?? 0;
      const failed = result.failed ?? [];
      if (failed.length > 0) {
        toast.warning(t('autoPromptsPartial', { updated, failed: failed.length }));
      } else {
        toast.success(t('autoPromptsApplied', { count: updated }));
      }
      onApplied();
      onOpenChange(false);
    } catch (e) {
      toast.error(t('autoPromptsApplyFailed'), { description: tErr(humanizeError(e)) });
    } finally {
      setApplying(false);
    }
  }, [data, staged, t, tErr, onApplied, onOpenChange]);

  // Cmd/Ctrl+Enter → apply.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
        e.preventDefault();
        if (!applying && applicable > 0) void apply();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, applying, applicable, apply]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 font-serif">
            <ScrollText className="size-4 text-primary" strokeWidth={1.75} />
            {t('autoPromptsTitle')}
          </DialogTitle>
          <DialogDescription>{t('autoPromptsSubtitle')}</DialogDescription>
        </DialogHeader>

        {loading ? (
          <div className="flex items-center justify-center gap-2 py-12 text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin" strokeWidth={1.75} />
            {t('autoPromptsLoading')}
          </div>
        ) : warning === 'no_employees' ||
          warning === 'no_agents' ||
          !data ||
          data.generations.length === 0 ? (
          <div className="flex flex-col items-center gap-3 py-12 text-center">
            <Bot className="size-8 text-muted-foreground" strokeWidth={1.5} />
            <div className="text-sm text-muted-foreground">{t('autoPromptsEmpty')}</div>
          </div>
        ) : (
          <>
            <ScrollArea className="max-h-[60vh] pr-4">
              <div className="space-y-1">
                {data.generations.map((g) => {
                  const text = staged[g.agentId] ?? '';
                  const len = text.length;
                  const tooShort = len < SYSTEM_PROMPT_MIN;
                  const tooLong = len > SYSTEM_PROMPT_MAX;
                  const lenColor = tooLong
                    ? 'text-destructive'
                    : tooShort
                    ? 'text-[color:var(--color-accent-amber)]'
                    : 'text-muted-foreground';
                  const dirty = text !== g.recommendedSystemPrompt;
                  return (
                    <div
                      key={g.agentId}
                      className="grid grid-cols-[260px_1fr] items-start gap-3 border-b py-3"
                    >
                      <div className="min-w-0 space-y-2">
                        <div className="flex items-center gap-2">
                          <AgentAvatar
                            employeeName={g.employeeName}
                            agentStatus={'draft'}
                            size="sm"
                          />
                          <div className="min-w-0">
                            <div className="text-sm font-medium leading-tight">
                              {g.employeeName}
                            </div>
                            <div className="truncate text-xs text-muted-foreground">
                              {g.employeeTitle || tCommon('empty')}
                            </div>
                          </div>
                        </div>
                        <div className={cn('text-[10px] tabular-nums', lenColor)}>
                          {tooShort
                            ? t('autoPromptsTooShort', { count: len, min: SYSTEM_PROMPT_MIN })
                            : tooLong
                            ? t('autoPromptsTooLong', { count: len, max: SYSTEM_PROMPT_MAX })
                            : t('autoPromptsCharCount', { count: len, max: SYSTEM_PROMPT_MAX })}
                        </div>
                        {g.reasoning ? (
                          <div
                            className="line-clamp-3 text-[11px] leading-relaxed text-muted-foreground"
                            title={g.reasoning}
                          >
                            {g.reasoning}
                          </div>
                        ) : (
                          <div className="text-[11px] italic text-muted-foreground">
                            {t('autoPromptsNoReasoning')}
                          </div>
                        )}
                        {dirty ? (
                          <Button
                            variant="ghost"
                            size="sm"
                            className="h-6 gap-1 px-1.5 text-[10px] text-muted-foreground"
                            onClick={() => restoreOne(g.agentId)}
                            disabled={applying}
                          >
                            <RotateCcw className="size-2.5" strokeWidth={1.75} />
                            {t('autoPromptsRestore')}
                          </Button>
                        ) : null}
                      </div>
                      <div>
                        <textarea
                          value={text}
                          onChange={(e) => updatePrompt(g.agentId, e.target.value)}
                          rows={8}
                          spellCheck={false}
                          disabled={applying}
                          aria-label={t('autoPromptsTextareaAria', { name: g.employeeName })}
                          className={cn(
                            'w-full resize-y rounded-md border bg-background px-3 py-2',
                            'font-mono text-[11px] leading-relaxed',
                            'focus:outline-none focus:ring-1 focus:ring-ring',
                            tooLong && 'border-destructive/60',
                            tooShort && !tooLong && 'border-[color:var(--color-accent-amber)]/60'
                          )}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </ScrollArea>

            <DialogFooter className="flex flex-row items-center justify-between gap-2 sm:justify-between">
              <div className="flex gap-2">
                <Button variant="ghost" size="sm" onClick={restoreAll} disabled={applying}>
                  {t('autoPromptsRestoreAll')}
                </Button>
              </div>
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => onOpenChange(false)}
                  disabled={applying}
                >
                  {tCommon('cancel')}
                </Button>
                <Button
                  size="sm"
                  onClick={apply}
                  disabled={applying || applicable === 0}
                  title={applicable === 0 ? t('autoPromptsNothingToApply') : undefined}
                >
                  {applying ? (
                    <Loader2 className="size-3.5 animate-spin" strokeWidth={1.75} />
                  ) : null}
                  {t('autoPromptsApply', { count: applicable })}
                </Button>
              </div>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
