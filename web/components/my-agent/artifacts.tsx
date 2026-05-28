'use client';

import { useMemo } from 'react';
import type { UIMessage } from 'ai';
import { FileText } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { CodeBlock } from './code-block';

/**
 * Jobs critique §2.1+2.2 (P0, round 1): the fake 3-tab bar rendered the same `<pre>`
 * in every tab. Replaced with a single artifacts panel: when there's no assistant
 * output yet, the caller should render null (via `hasLatestArtifact`) and hide
 * this column entirely so the conversation can breathe.
 *
 * Jobs critique P1 #6 (round 2): code blocks in the artifact are now piped through
 * the shiki-backed `CodeBlock` so they render with syntax colors, copy, and line
 * numbers. Plain prose still renders as a soft `<pre>`.
 */
export function hasLatestArtifact(messages: UIMessage[]): boolean {
  const last = [...messages].reverse().find((m) => m.role === 'assistant');
  if (!last) return false;
  return last.parts.some(
    (p) => p.type === 'text' && ((p as { text: string }).text ?? '').trim().length > 0
  );
}

type Block =
  | { kind: 'code'; lang?: string; code: string }
  | { kind: 'prose'; text: string };

const FENCE_RE = /```(\w+)?\n([\s\S]*?)\n```/g;

function splitFences(text: string): Block[] {
  const blocks: Block[] = [];
  let lastIndex = 0;
  // `matchAll` would be nicer but we need `lastIndex` for the tail prose run.
  const matches = Array.from(text.matchAll(FENCE_RE));
  for (const m of matches) {
    const start = m.index ?? 0;
    if (start > lastIndex) {
      const prose = text.slice(lastIndex, start);
      if (prose.trim().length > 0) blocks.push({ kind: 'prose', text: prose });
    }
    blocks.push({ kind: 'code', lang: m[1], code: m[2] });
    lastIndex = start + m[0].length;
  }
  if (lastIndex < text.length) {
    const tail = text.slice(lastIndex);
    if (tail.trim().length > 0) blocks.push({ kind: 'prose', text: tail });
  }
  if (blocks.length === 0 && text.length > 0) blocks.push({ kind: 'prose', text });
  return blocks;
}

export function WorkbenchArtifacts({ messages }: { messages: UIMessage[] }) {
  const t = useTranslations('myAgent');
  const latest = useMemo(() => {
    const assistantMessages = messages.filter((m) => m.role === 'assistant');
    const last = assistantMessages[assistantMessages.length - 1];
    if (!last) return null;
    const text = last.parts
      .filter((p) => p.type === 'text')
      .map((p) => (p as { text: string }).text)
      .join('\n\n');
    return text || null;
  }, [messages]);

  const blocks = useMemo(() => (latest ? splitFences(latest) : []), [latest]);

  if (!latest) return null;

  return (
    <div className="flex h-full flex-col">
      <div className="flex h-10 items-center gap-2 border-b bg-card/60 px-4 text-xs text-muted-foreground">
        <FileText className="size-3.5" strokeWidth={1.75} />
        <span className="font-medium text-foreground">{t('artifactsTitle')}</span>
      </div>
      <div className="flex-1 overflow-y-auto p-6">
        <article className="prose prose-sm max-w-none">
          {blocks.map((b, i) =>
            b.kind === 'code' ? (
              <CodeBlock key={i} code={b.code} lang={b.lang} />
            ) : (
              <pre
                key={i}
                className="my-2 whitespace-pre-wrap rounded-md border bg-card p-4 font-sans text-xs leading-relaxed"
              >
                {b.text}
              </pre>
            )
          )}
        </article>
      </div>
    </div>
  );
}
