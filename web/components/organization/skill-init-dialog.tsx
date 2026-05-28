'use client';

import { useEffect, useState, useMemo, useCallback } from 'react';
import { Loader2, Sparkles, X, Plus, Bot } from 'lucide-react';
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
import { Badge } from '@/components/ui/badge';
import { ScrollArea } from '@/components/ui/scroll-area';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { AgentAvatar } from '@/components/shared/agent-avatar';
import { cn } from '@/lib/utils';
import { api } from '@/lib/api-client';
import { humanizeError } from '@/lib/errors';

/**
 * SkillInitDialog — HITL preview for the auto-assign skills flow.
 *
 * Flow:
 *   open → POST /api/agents/match-skills → render staged recommendations
 *   user can: × remove a chip · + add another candidate · clear all · accept all
 *   apply  → POST /api/agents/skills/batch-assign → toast + onApplied()
 *
 * Contract: ui.md §6.10. Backend: api.md §5.3 + §5.4.
 *
 * Critical UX rules from ideation §6 drift:
 *   - Recommendations are NEVER auto-applied; user must explicitly Apply.
 *   - The reasoning string is shown next to each row so the user understands
 *     why the LLM chose those skills (and can reject if it's wrong).
 *   - "已有 N 条" shows the current bound count so users don't think the
 *     recommendations are the entire skillset.
 */

type CandidateSkill = { id: string; name: string; description: string | null };

type Assignment = {
  employeeId: string;
  employeeName: string;
  employeeTitle: string;
  agentId: string | null;
  currentSkillIds: string[];
  recommendedSkillIds: string[];
  reasoning: string;
};

type MatchResponse = {
  assignments: Assignment[];
  candidatePool: CandidateSkill[];
};

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Called after a successful batch-assign so the parent can refresh the tree. */
  onApplied: () => void;
};

export function SkillInitDialog({ open, onOpenChange, onApplied }: Props) {
  const t = useTranslations('organization');
  const tCommon = useTranslations('common');
  const tErr = useTranslations('errors');

  const [loading, setLoading] = useState(false);
  const [data, setData] = useState<MatchResponse | null>(null);
  const [warning, setWarning] = useState<string | null>(null);
  /** Working copy of recommended skill IDs per employee. Mutated by edit actions. */
  const [staged, setStaged] = useState<Record<string, string[]>>({});
  const [applying, setApplying] = useState(false);

  // Lookup map for chip rendering.
  const skillById = useMemo(() => {
    const m = new Map<string, CandidateSkill>();
    if (data) {
      for (const s of data.candidatePool) m.set(s.id, s);
    }
    return m;
  }, [data]);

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
    fetch('/api/agents/match-skills', {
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
        const initial: Record<string, string[]> = {};
        for (const a of payload.assignments) {
          initial[a.employeeId] = [...a.recommendedSkillIds];
        }
        setStaged(initial);
      })
      .catch((e) => {
        if (cancelled) return;
        toast.error(t('autoSkillsApplyFailed'), { description: tErr(humanizeError(e)) });
        onOpenChange(false);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, t, tErr, onOpenChange]);

  const removeSkill = useCallback((employeeId: string, skillId: string) => {
    setStaged((s) => ({
      ...s,
      [employeeId]: (s[employeeId] ?? []).filter((id) => id !== skillId),
    }));
  }, []);

  const addSkill = useCallback((employeeId: string, skillId: string) => {
    setStaged((s) => {
      const cur = s[employeeId] ?? [];
      if (cur.includes(skillId)) return s;
      return { ...s, [employeeId]: [...cur, skillId] };
    });
  }, []);

  const clearAll = useCallback(() => {
    setStaged((s) => {
      const next: Record<string, string[]> = {};
      for (const k of Object.keys(s)) next[k] = [];
      return next;
    });
  }, []);

  const acceptAll = useCallback(() => {
    if (!data) return;
    const next: Record<string, string[]> = {};
    for (const a of data.assignments) {
      next[a.employeeId] = [...a.recommendedSkillIds];
    }
    setStaged(next);
  }, [data]);

  const totalStaged = useMemo(
    () => Object.values(staged).reduce((s, arr) => s + arr.length, 0),
    [staged]
  );

  const apply = useCallback(async () => {
    if (!data) return;
    if (totalStaged === 0) {
      toast.warning(t('autoSkillsNothingToApply'));
      return;
    }
    setApplying(true);
    try {
      const assignments = data.assignments
        .map((a) => ({
          agentId: a.agentId,
          skillIds: staged[a.employeeId] ?? [],
        }))
        .filter((row): row is { agentId: string; skillIds: string[] } => Boolean(row.agentId) && row.skillIds.length > 0);

      if (assignments.length === 0) {
        toast.warning(t('autoSkillsNothingToApply'));
        setApplying(false);
        return;
      }

      const result = await api.post<{ upserted: number }>(
        '/api/agents/skills/batch-assign',
        { assignments },
      );
      const upserted = result.upserted ?? 0;
      toast.success(t('autoSkillsApplied', { count: upserted }));
      onApplied();
      onOpenChange(false);
    } catch (e) {
      toast.error(t('autoSkillsApplyFailed'), { description: tErr(humanizeError(e)) });
    } finally {
      setApplying(false);
    }
  }, [data, staged, totalStaged, t, tErr, onApplied, onOpenChange]);

  // -------------------------------------------------------------------------
  // Render
  // -------------------------------------------------------------------------

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 font-serif">
            <Sparkles className="size-4 text-primary" strokeWidth={1.75} />
            {t('autoSkillsTitle')}
          </DialogTitle>
          <DialogDescription>{t('autoSkillsSubtitle')}</DialogDescription>
        </DialogHeader>

        {loading ? (
          <div className="flex items-center justify-center gap-2 py-12 text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin" strokeWidth={1.75} />
            {t('autoSkillsLoading')}
          </div>
        ) : warning === 'no_company_skills' ? (
          <div className="flex flex-col items-center gap-3 py-12 text-center">
            <Sparkles className="size-8 text-muted-foreground" strokeWidth={1.5} />
            <div className="text-sm font-medium">{t('autoSkillsEmptyPool')}</div>
            <Button asChild variant="outline" size="sm">
              <a href="/skills">{t('autoSkillsEmptyPoolCta')}</a>
            </Button>
          </div>
        ) : warning === 'no_employees' || !data || data.assignments.length === 0 ? (
          <div className="flex flex-col items-center gap-3 py-12 text-center">
            <Bot className="size-8 text-muted-foreground" strokeWidth={1.5} />
            <div className="text-sm text-muted-foreground">{t('autoSkillsNoEmployees')}</div>
          </div>
        ) : (
          <>
            <ScrollArea className="max-h-[60vh] pr-4">
              <div className="space-y-1">
                {data.assignments.map((a) => {
                  const currentStaged = staged[a.employeeId] ?? [];
                  // Skills not yet picked by this employee (eligible to add).
                  const remaining = data.candidatePool.filter(
                    (s) =>
                      !currentStaged.includes(s.id) && !a.currentSkillIds.includes(s.id)
                  );
                  return (
                    <div
                      key={a.employeeId}
                      className="grid grid-cols-[auto_1fr_2fr_2fr] items-start gap-3 border-b py-3"
                    >
                      <div className="flex items-center gap-2">
                        <AgentAvatar
                          employeeName={a.employeeName}
                          agentStatus={'draft'}
                          size="sm"
                        />
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-medium leading-tight">
                          {a.employeeName}
                        </div>
                        <div className="truncate text-xs text-muted-foreground">
                          {a.employeeTitle || tCommon('empty')}
                        </div>
                        {a.currentSkillIds.length > 0 ? (
                          <div className="mt-1 text-[10px] text-muted-foreground">
                            {t('autoSkillsCurrentCount', { count: a.currentSkillIds.length })}
                          </div>
                        ) : null}
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {currentStaged.length === 0 ? (
                          <span className="text-xs italic text-muted-foreground">
                            {t('autoSkillsNoneStaged')}
                          </span>
                        ) : (
                          currentStaged.map((sid) => {
                            const s = skillById.get(sid);
                            if (!s) return null;
                            return (
                              <Badge
                                key={sid}
                                variant="outline"
                                className="gap-1 pr-1 text-[10px]"
                                title={s.description ?? ''}
                              >
                                <span>{s.name}</span>
                                <button
                                  type="button"
                                  onClick={() => removeSkill(a.employeeId, sid)}
                                  className="rounded-sm p-0.5 hover:bg-destructive/10 hover:text-destructive"
                                  aria-label={t('autoSkillsRemoveChip', { name: s.name })}
                                >
                                  <X className="size-2.5" strokeWidth={2} />
                                </button>
                              </Badge>
                            );
                          })
                        )}
                        {remaining.length > 0 && currentStaged.length < 5 ? (
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button
                                variant="ghost"
                                size="sm"
                                className="h-5 gap-1 px-1.5 text-[10px] text-muted-foreground"
                              >
                                <Plus className="size-2.5" strokeWidth={1.75} />
                                {t('autoSkillsAddMore')}
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent
                              align="start"
                              className="max-h-[300px] w-[260px] overflow-auto"
                            >
                              {remaining.map((s) => (
                                <DropdownMenuItem
                                  key={s.id}
                                  onSelect={() => addSkill(a.employeeId, s.id)}
                                  className="flex flex-col items-start gap-0.5"
                                >
                                  <span className="text-xs font-medium">{s.name}</span>
                                  {s.description ? (
                                    <span className="line-clamp-1 text-[10px] text-muted-foreground">
                                      {s.description}
                                    </span>
                                  ) : null}
                                </DropdownMenuItem>
                              ))}
                            </DropdownMenuContent>
                          </DropdownMenu>
                        ) : null}
                      </div>
                      <div
                        className={cn(
                          'text-xs leading-relaxed text-muted-foreground',
                          a.reasoning ? '' : 'italic'
                        )}
                        title={a.reasoning}
                      >
                        {a.reasoning ? a.reasoning : t('autoSkillsNoReasoning')}
                      </div>
                    </div>
                  );
                })}
              </div>
            </ScrollArea>

            <DialogFooter className="flex flex-row items-center justify-between gap-2 sm:justify-between">
              <div className="flex gap-2">
                <Button variant="ghost" size="sm" onClick={clearAll} disabled={applying}>
                  {t('autoSkillsClearAll')}
                </Button>
                <Button variant="ghost" size="sm" onClick={acceptAll} disabled={applying}>
                  {t('autoSkillsAcceptAll')}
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
                <Button size="sm" onClick={apply} disabled={applying || totalStaged === 0}>
                  {applying ? (
                    <Loader2 className="size-3.5 animate-spin" strokeWidth={1.75} />
                  ) : null}
                  {t('autoSkillsApply', { count: totalStaged })}
                </Button>
              </div>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
