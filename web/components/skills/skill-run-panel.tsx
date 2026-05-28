'use client';

import { useState } from 'react';
import { Play, Loader2, AlertCircle } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { api } from '@/lib/api-client';
import { humanizeError } from '@/lib/errors';

// Jobs critique §1 P0 — "Run" panel embedded in the skill editor dialog.
// The user writes a skill, switches to this panel, pastes a sample user
// message, and watches the LLM respond *in-place* without leaving the
// dialog or navigating to /workflows to bind-and-trigger.  Stateless
// wrapper around POST /api/skills/:id/run.

type RunResult = {
  output: string;
  usage: { inputTokens: number; outputTokens: number; totalTokens: number };
  finishReason: string;
};

export function SkillRunPanel({
  skillId,
  disabledReason,
}: {
  skillId: string;
  // When non-null, the panel renders read-only with an explanation (e.g.
  // "Save your changes before running" while the editor has a dirty body
  // that hasn't been persisted).  Keeps the semantics honest: the run
  // endpoint reads the *saved* body, not the textarea content.
  disabledReason?: string | null;
}) {
  const t = useTranslations('skills');
  const tErr = useTranslations('errors');
  const [userMessage, setUserMessage] = useState('');
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<RunResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function run() {
    if (running || !userMessage.trim()) return;
    setRunning(true);
    setError(null);
    setResult(null);
    try {
      const payload = await api.post<RunResult>(`/api/skills/${skillId}/run`, { userMessage: userMessage.trim() });
      setResult(payload);
    } catch (e) {
      setError(tErr(humanizeError(e)));
    } finally {
      setRunning(false);
    }
  }

  const canRun = !disabledReason && !running && userMessage.trim().length > 0;

  return (
    <div className="space-y-3">
      {disabledReason ? (
        <div className="flex items-start gap-2 rounded-md border border-amber-300/50 bg-amber-50 p-2.5 text-xs text-amber-900 dark:border-amber-800/50 dark:bg-amber-950/40 dark:text-amber-200">
          <AlertCircle className="mt-0.5 size-3.5 shrink-0" strokeWidth={1.75} />
          <span>{disabledReason}</span>
        </div>
      ) : null}

      <div className="space-y-1.5">
        <label className="text-sm font-medium">{t('runInputLabel')}</label>
        <textarea
          value={userMessage}
          onChange={(e) => setUserMessage(e.target.value)}
          placeholder={t('runInputPlaceholder')}
          rows={4}
          disabled={running || !!disabledReason}
          className="w-full resize-none rounded-md border bg-background p-3 text-sm focus:outline-none focus:ring-2 focus:ring-ring disabled:opacity-60"
        />
      </div>

      <div className="flex items-center justify-between">
        <p className="text-[11px] text-muted-foreground">{t('runHint')}</p>
        <Button onClick={run} disabled={!canRun} size="sm">
          {running ? (
            <>
              <Loader2 className="size-3.5 animate-spin" strokeWidth={1.75} /> {t('runInProgress')}
            </>
          ) : (
            <>
              <Play className="size-3.5" strokeWidth={1.75} /> {t('runButton')}
            </>
          )}
        </Button>
      </div>

      {error ? (
        <div className="flex items-start gap-2 rounded-md border border-destructive/40 bg-destructive/10 p-2.5 text-xs text-destructive">
          <AlertCircle className="mt-0.5 size-3.5 shrink-0" strokeWidth={1.75} />
          <div className="min-w-0 flex-1">
            <p className="font-medium">{t('runError')}</p>
            <p className="mt-0.5 break-words opacity-90">{error}</p>
          </div>
        </div>
      ) : null}

      {result ? (
        <div className={cn('rounded-md border bg-card')}>
          <header className="flex items-center justify-between border-b bg-muted/40 px-3 py-1.5 text-[11px] text-muted-foreground">
            <span className="font-medium text-foreground">{t('runOutputLabel')}</span>
            <span className="font-mono">
              {t('runUsage', {
                input: result.usage.inputTokens,
                output: result.usage.outputTokens,
              })}
            </span>
          </header>
          <pre className="max-h-72 overflow-auto whitespace-pre-wrap p-3 font-mono text-xs leading-relaxed">
            {result.output}
          </pre>
          {result.finishReason && result.finishReason !== 'stop' ? (
            <p className="border-t px-3 py-1.5 text-[11px] text-muted-foreground">
              {t('runFinishReason', { reason: result.finishReason })}
            </p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
