'use client';

import { useEffect, useState, useCallback } from 'react';
import { History, Loader2, Undo2, AlertCircle } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import { formatRelativeTime } from '@/lib/utils';
import { api } from '@/lib/api-client';
import { humanizeError } from '@/lib/errors';

// Jobs critique §3 P1 #6 — version history.  v{n} is no longer decorative;
// opening this panel fetches the snapshot list, lets the user preview each
// historical body side-by-side with the current one, and revert.  Revert
// round-trips through POST /api/skills/:id/versions which snapshots the
// *current* state first so forward-rolling is always possible.

type Snapshot = {
  id: string;
  skillId: string;
  version: number;
  name: string;
  description: string | null;
  body: string;
  changeSummary: string | null;
  createdAt: string;
};

type VersionsResponse = {
  current: { version: number; name: string; description: string | null; body: string; createdAt: string };
  history: Snapshot[];
};

export function SkillVersionsPanel({
  skillId,
  readOnly,
  onReverted,
}: {
  skillId: string;
  readOnly: boolean;
  onReverted: () => void;
}) {
  const t = useTranslations('skills');
  const tErr = useTranslations('errors');
  const [data, setData] = useState<VersionsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<number | null>(null);
  const [reverting, setReverting] = useState<number | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const payload = await api.get<VersionsResponse>(`/api/skills/${skillId}/versions`);
      setData(payload);
    } catch (e) {
      setError(tErr(humanizeError(e)));
    } finally {
      setLoading(false);
    }
  }, [skillId, tErr]);

  useEffect(() => {
    void load();
  }, [load]);

  async function revert(version: number) {
    if (reverting !== null) return;
    setReverting(version);
    try {
      await api.post(`/api/skills/${skillId}/versions`, { version });
      toast.success(t('revertSuccess', { version }));
      onReverted();
    } catch (e) {
      toast.error(t('revertError'), { description: tErr(humanizeError(e)) });
    } finally {
      setReverting(null);
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-10 text-xs text-muted-foreground">
        <Loader2 className="size-4 animate-spin" strokeWidth={1.75} />
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex items-start gap-2 rounded-md border border-destructive/40 bg-destructive/10 p-2.5 text-xs text-destructive">
        <AlertCircle className="mt-0.5 size-3.5 shrink-0" strokeWidth={1.75} />
        <span>{error}</span>
      </div>
    );
  }

  if (!data) return null;

  const hasHistory = data.history.length > 0;

  return (
    <div className="space-y-2">
      {/* Current marker — always at the top, always read-only. */}
      <div className="rounded-md border bg-primary/5 p-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Badge variant="default">v{data.current.version}</Badge>
            <span className="text-xs font-medium">{t('versionsCurrent')}</span>
          </div>
          <span className="text-[11px] text-muted-foreground">
            {formatRelativeTime(data.current.createdAt)}
          </span>
        </div>
      </div>

      {!hasHistory ? (
        <div className="flex flex-col items-center gap-1.5 py-8 text-center text-xs text-muted-foreground">
          <History className="size-6 opacity-50" strokeWidth={1.5} />
          <p>{t('versionsEmpty')}</p>
        </div>
      ) : (
        data.history.map((snap) => {
          const isOpen = expanded === snap.version;
          return (
            <div key={snap.id} className="rounded-md border bg-card">
              <button
                type="button"
                onClick={() => setExpanded(isOpen ? null : snap.version)}
                className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left hover:bg-secondary/60"
              >
                <div className="flex items-center gap-2">
                  <Badge variant="outline">v{snap.version}</Badge>
                  <span className="text-xs text-muted-foreground">
                    {snap.changeSummary ?? t('versionsNoSummary')}
                  </span>
                </div>
                <span className="text-[11px] text-muted-foreground">
                  {formatRelativeTime(snap.createdAt)}
                </span>
              </button>
              {isOpen ? (
                <div className="space-y-2 border-t bg-muted/20 p-3">
                  <pre
                    className={cn(
                      'max-h-60 overflow-auto whitespace-pre-wrap rounded border bg-card p-2 font-mono text-[11px] leading-relaxed'
                    )}
                  >
                    {snap.body}
                  </pre>
                  {!readOnly ? (
                    <div className="flex justify-end">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => revert(snap.version)}
                        disabled={reverting !== null}
                      >
                        {reverting === snap.version ? (
                          <Loader2 className="size-3.5 animate-spin" strokeWidth={1.75} />
                        ) : (
                          <Undo2 className="size-3.5" strokeWidth={1.75} />
                        )}
                        {t('revertToVersion', { version: snap.version })}
                      </Button>
                    </div>
                  ) : null}
                </div>
              ) : null}
            </div>
          );
        })
      )}
    </div>
  );
}
