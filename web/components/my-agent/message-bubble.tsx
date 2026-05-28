'use client';

import type { UIMessage } from 'ai';
import { cn } from '@/lib/utils';
import { ToolCallCard } from './tool-call-card';
import { CodeBlock } from './code-block';

export function MessageBubble({ message }: { message: UIMessage }) {
  const isUser = message.role === 'user';
  return (
    <div className={cn('flex', isUser ? 'justify-end' : 'justify-start')}>
      <div
        className={cn(
          'max-w-[90%] rounded-lg px-3 py-2 text-sm',
          isUser ? 'bg-primary text-primary-foreground' : 'bg-background border'
        )}
      >
        {message.parts.map((part, i) => {
          if (part.type === 'text') {
            const text = (part as { text: string }).text ?? '';
            // Jobs critique P1 #6 — if a whole text part is one fenced code
            // block, render it through shiki. Otherwise keep flowing text.
            const fenced = extractSingleFence(text);
            if (fenced) {
              return <CodeBlock key={i} code={fenced.code} lang={fenced.lang} />;
            }
            return (
              <p key={i} className="whitespace-pre-wrap leading-relaxed">
                {text}
              </p>
            );
          }
          if (part.type.startsWith('tool-')) {
            const toolPart = part as unknown as {
              type: string;
              toolName?: string;
              state?: string;
              input?: unknown;
              output?: unknown;
            };
            const toolName = toolPart.toolName ?? part.type.slice('tool-'.length);
            return (
              <ToolCallCard
                key={i}
                toolName={toolName}
                state={toolPart.state}
                input={toolPart.input}
                output={toolPart.output}
              />
            );
          }
          return null;
        })}
      </div>
    </div>
  );
}

const FENCE_RE = /^\s*```(\w+)?\n([\s\S]*?)\n```\s*$/;

function extractSingleFence(text: string): { code: string; lang?: string } | null {
  const m = text.match(FENCE_RE);
  if (!m) return null;
  return { lang: m[1], code: m[2] };
}
