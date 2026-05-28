'use client';

import { useEffect, useRef, useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { getHighlighter, normalizeLang } from '@/lib/shiki';
import { cn } from '@/lib/utils';

type Props = {
  code: string;
  lang?: string;
  filename?: string;
};

/**
 * Jobs critique P1 #6 — syntax-highlighted code block with copy button,
 * language badge, and line numbers. Loads shiki lazily via singleton so
 * the first block pays the highlighter-init cost once per tab.
 */
export function CodeBlock({ code, lang, filename }: Props) {
  const normalized = normalizeLang(lang);
  const [html, setHtml] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    if (normalized === 'text') {
      setHtml(null);
      return;
    }
    void getHighlighter().then((hl) => {
      if (!mountedRef.current) return;
      try {
        const rendered = hl.codeToHtml(code, {
          lang: normalized,
          theme: 'github-light',
        });
        setHtml(rendered);
      } catch {
        setHtml(null);
      }
    });
    return () => {
      mountedRef.current = false;
    };
  }, [code, normalized]);

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1200);
    } catch {
      // Clipboard denied — silently ignore; user can still select text manually.
    }
  }

  const lineCount = code.split('\n').length;

  return (
    <figure className="my-2 overflow-hidden rounded-md border bg-card text-[12px]">
      <header className="flex items-center justify-between border-b bg-muted/40 px-3 py-1.5">
        <div className="flex items-center gap-2 text-[11px] text-muted-foreground">
          <span className="font-mono uppercase tracking-wide">{normalized}</span>
          {filename ? <span className="truncate">· {filename}</span> : null}
        </div>
        <button
          type="button"
          onClick={handleCopy}
          className="flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] text-muted-foreground hover:bg-background hover:text-foreground"
          aria-label="Copy code"
        >
          {copied ? (
            <>
              <Check className="size-3" strokeWidth={1.75} /> Copied
            </>
          ) : (
            <>
              <Copy className="size-3" strokeWidth={1.75} /> Copy
            </>
          )}
        </button>
      </header>
      <div className="relative flex overflow-x-auto font-mono leading-relaxed">
        {/* Line numbers column — rendered independently so they stay put
           regardless of whether shiki has hydrated yet. */}
        <div
          aria-hidden
          className="sticky left-0 select-none border-r bg-card px-2 py-2 text-right text-[10px] text-muted-foreground/70"
        >
          {Array.from({ length: lineCount }, (_, i) => (
            <div key={i}>{i + 1}</div>
          ))}
        </div>
        <div className={cn('flex-1 px-3 py-2 [&_pre]:bg-transparent [&_pre]:p-0')}>
          {html ? (
            <div
              className="shiki-host [&_pre]:!bg-transparent"
              dangerouslySetInnerHTML={{ __html: html }}
            />
          ) : (
            <pre className="whitespace-pre text-foreground">{code}</pre>
          )}
        </div>
      </div>
    </figure>
  );
}
