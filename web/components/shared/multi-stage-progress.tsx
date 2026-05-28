'use client';

import { useEffect, useRef, useState } from 'react';
import { Check, Loader2 } from 'lucide-react';

export type ProgressStage = {
  /** Stable id for React keys + i18n. */
  key: string;
  /** Human-readable text shown when this stage is active. */
  label: string;
  /** Estimated milliseconds the stage takes. The timeline advances on this
   *  schedule purely client-side; if the real work finishes earlier, the
   *  parent flips `done={true}` and the timeline jumps to completed. */
  estMs: number;
};

export type MultiStageProgressProps = {
  stages: ProgressStage[];
  /** Optional title shown above the timeline. */
  title?: string;
  /** When true, every stage is marked complete and the spinner stops. */
  done?: boolean;
  /** Optional accent text shown at the top while running (e.g. elapsed time). */
  accent?: string;
};

/**
 * Multi-stage progress timeline for long LLM calls. The user sees specific
 * "the system is doing X" steps so a 20-second wait feels intentional, not
 * frozen. Stages auto-advance on their `estMs` schedule; if work outruns
 * the timeline, the last stage stays active until `done` flips. If work
 * underruns, every stage flushes to complete the moment `done` flips.
 */
export function MultiStageProgress({ stages, title, done, accent }: MultiStageProgressProps) {
  const [currentIdx, setCurrentIdx] = useState(0);
  const startRef = useRef<number>(Date.now());
  const [, forceTick] = useState(0);

  useEffect(() => {
    startRef.current = Date.now();
    setCurrentIdx(0);
  }, []);

  // Advance through stages on their est schedule (capped at the second-to-last
  // so we never claim "done" before the parent says so).
  useEffect(() => {
    if (done) return;
    const cum: number[] = [];
    let acc = 0;
    for (const s of stages) {
      acc += s.estMs;
      cum.push(acc);
    }
    const lastAdvanceableIdx = stages.length - 1; // can sit on last stage forever
    const tick = () => {
      const elapsed = Date.now() - startRef.current;
      let next = 0;
      for (let i = 0; i < cum.length; i++) {
        if (elapsed >= cum[i]) next = Math.min(i + 1, lastAdvanceableIdx);
      }
      setCurrentIdx(next);
      forceTick((n) => n + 1);
    };
    const id = setInterval(tick, 250);
    return () => clearInterval(id);
  }, [stages, done]);

  const elapsedSec = Math.floor((Date.now() - startRef.current) / 1000);

  return (
    <div className="flex w-full flex-col items-center gap-4 text-center">
      <div className="flex items-center gap-2">
        {done ? (
          <Check className="size-5 text-[color:var(--color-accent-green)]" strokeWidth={2} />
        ) : (
          <Loader2 className="size-5 animate-spin text-primary" strokeWidth={1.75} />
        )}
        {title ? <span className="text-sm font-medium">{title}</span> : null}
        {accent ? <span className="text-xs text-muted-foreground">· {accent}</span> : null}
        {!accent && !done ? (
          <span className="text-xs text-muted-foreground tabular-nums">· {elapsedSec}s</span>
        ) : null}
      </div>

      <ol className="flex w-full max-w-md flex-col gap-1.5">
        {stages.map((s, i) => {
          const isComplete = done || i < currentIdx;
          const isCurrent = !done && i === currentIdx;
          const isPending = !done && i > currentIdx;
          return (
            <li
              key={s.key}
              className={`flex items-start gap-2.5 rounded-md px-2 py-1.5 text-left text-xs transition-colors ${
                isCurrent ? 'bg-primary/10 text-foreground' : isComplete ? 'text-muted-foreground' : 'text-muted-foreground/50'
              }`}
            >
              <span className="mt-0.5 flex size-3.5 shrink-0 items-center justify-center">
                {isComplete ? (
                  <Check className="size-3 text-[color:var(--color-accent-green)]" strokeWidth={2.5} />
                ) : isCurrent ? (
                  <Loader2 className="size-3 animate-spin text-primary" strokeWidth={2} />
                ) : (
                  <span className="size-1.5 rounded-full bg-muted-foreground/40" />
                )}
              </span>
              <span className={isCurrent ? 'font-medium' : ''}>{s.label}</span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
