'use client';

import { useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  FileText,
  Globe,
  Loader2,
  Pencil,
  Terminal,
  Wrench,
} from 'lucide-react';
import { cn } from '@/lib/utils';

/**
 * Jobs critique P0 #3 — tool-calls used to render as raw JSON dumps. This
 * component renders a semantic, collapsible card per tool invocation.
 *
 * Per-tool renderers map toolName → (input, output) → summary string + icon.
 * Fallback: generic "Ran {toolName}" with details collapsed. The raw IO is
 * always available behind "Show details" so power users can inspect.
 */

type ToolState = 'input-streaming' | 'input-available' | 'output-available' | 'output-error';

type Props = {
  toolName: string;
  state?: string;
  input?: unknown;
  output?: unknown;
};

type Renderer = (ctx: {
  input: Record<string, unknown> | undefined;
  output: unknown;
}) => { verb: string; subject?: string; Icon: React.ElementType };

const RENDERERS: Record<string, Renderer> = {
  searchWeb: ({ input }) => ({
    verb: 'Searched the web for',
    subject: str(input?.query),
    Icon: Globe,
  }),
  webSearch: ({ input }) => ({
    verb: 'Searched the web for',
    subject: str(input?.query),
    Icon: Globe,
  }),
  readFile: ({ input }) => ({
    verb: 'Read file',
    subject: str(input?.path ?? input?.filename),
    Icon: FileText,
  }),
  writeFile: ({ input }) => ({
    verb: 'Wrote file',
    subject: str(input?.path ?? input?.filename),
    Icon: Pencil,
  }),
  execCommand: ({ input }) => ({
    verb: 'Ran command',
    subject: str(input?.command ?? input?.cmd),
    Icon: Terminal,
  }),
  runBash: ({ input }) => ({
    verb: 'Ran command',
    subject: str(input?.command ?? input?.cmd),
    Icon: Terminal,
  }),
};

function str(v: unknown): string | undefined {
  if (typeof v === 'string' && v.length > 0) return v;
  return undefined;
}

function normalizeState(state: string | undefined): ToolState {
  if (!state) return 'input-available';
  if (state === 'input-streaming') return 'input-streaming';
  if (state === 'input-available' || state === 'call' || state === 'partial-call') {
    return 'input-available';
  }
  if (state === 'output-available' || state === 'result') return 'output-available';
  if (state === 'output-error' || state === 'error') return 'output-error';
  return 'input-available';
}

export function ToolCallCard({ toolName, state, input, output }: Props) {
  const [open, setOpen] = useState(false);
  const normState = normalizeState(state);
  const running = normState === 'input-streaming' || normState === 'input-available';
  const errored = normState === 'output-error';
  const done = normState === 'output-available';

  const renderer = RENDERERS[toolName];
  const inputObj = isRecord(input) ? input : undefined;
  const summary = renderer
    ? renderer({ input: inputObj, output })
    : { verb: 'Ran', subject: toolName, Icon: Wrench };

  const StatusIcon = errored ? AlertCircle : done ? CheckCircle2 : Loader2;
  const statusTone = errored
    ? 'text-destructive'
    : done
      ? 'text-emerald-600 dark:text-emerald-400'
      : 'text-muted-foreground';

  return (
    <div
      className={cn(
        'mt-2 rounded-md border bg-card px-2.5 py-1.5 text-xs',
        errored && 'border-destructive/40'
      )}
    >
      <div className="flex items-center gap-1.5">
        <summary.Icon className="size-3.5 shrink-0 text-muted-foreground" strokeWidth={1.75} />
        <span className="min-w-0 flex-1 truncate">
          <span className="text-muted-foreground">{summary.verb}</span>
          {summary.subject ? (
            <>
              {' '}
              <span className="font-medium text-foreground">&ldquo;{summary.subject}&rdquo;</span>
            </>
          ) : null}
        </span>
        <StatusIcon
          className={cn('size-3.5 shrink-0', statusTone, running && 'animate-spin')}
          strokeWidth={1.75}
        />
      </div>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="mt-1 flex items-center gap-0.5 text-[11px] text-muted-foreground hover:text-foreground"
        aria-expanded={open}
      >
        {open ? (
          <ChevronDown className="size-3" strokeWidth={1.75} />
        ) : (
          <ChevronRight className="size-3" strokeWidth={1.75} />
        )}
        {open ? 'Hide details' : 'Show details'}
      </button>
      {open ? (
        <div className="mt-1.5 space-y-1.5 border-t pt-1.5">
          {input !== undefined && input !== null ? (
            <div>
              <div className="text-[10px] uppercase tracking-wide text-muted-foreground/70">
                Input
              </div>
              <pre className="mt-0.5 max-h-48 overflow-auto whitespace-pre-wrap break-all rounded bg-muted/40 p-1.5 font-mono text-[11px]">
                {safeStringify(input)}
              </pre>
            </div>
          ) : null}
          {output !== undefined && output !== null ? (
            <div>
              <div className="text-[10px] uppercase tracking-wide text-muted-foreground/70">
                Output
              </div>
              <pre className="mt-0.5 max-h-48 overflow-auto whitespace-pre-wrap break-all rounded bg-muted/40 p-1.5 font-mono text-[11px]">
                {safeStringify(output)}
              </pre>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function safeStringify(v: unknown): string {
  try {
    return JSON.stringify(v, null, 2);
  } catch {
    return String(v);
  }
}
