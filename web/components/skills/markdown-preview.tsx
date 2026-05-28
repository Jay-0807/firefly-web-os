'use client';

import { memo } from 'react';
import { CodeBlock } from '@/components/my-agent/code-block';
import { cn } from '@/lib/utils';

// Jobs critique §2 P1 — Preview tab for the skill body editor.  The spec
// is an Anthropic Skills markdown document, which in practice uses a
// small subset: # / ## / ### headings, paragraphs, bullet lists, numbered
// lists, inline `code`, bold/italic, and fenced code blocks.  We render
// that subset directly instead of pulling in react-markdown to avoid a
// 30 kB+ dependency that would duplicate parsing machinery we already
// have via `shiki` for code.
//
// This is intentionally strict about what it renders: unknown constructs
// fall through as plain text.  The author is writing instructions for an
// LLM, not a blog post — preview should be faithful to what the model
// will actually see, not embellished.

type Block =
  | { kind: 'heading'; level: 1 | 2 | 3; text: string }
  | { kind: 'paragraph'; text: string }
  | { kind: 'bullet'; items: string[] }
  | { kind: 'ordered'; items: string[] }
  | { kind: 'code'; lang: string; body: string }
  | { kind: 'hr' }
  | { kind: 'blank' };

function parse(md: string): Block[] {
  const lines = md.replace(/\r\n/g, '\n').split('\n');
  const out: Block[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];

    // Fenced code block: ```lang ... ```
    const fence = line.match(/^```\s*([\w-]*)\s*$/);
    if (fence) {
      const lang = fence[1] || 'text';
      const body: string[] = [];
      i += 1;
      while (i < lines.length && !/^```\s*$/.test(lines[i])) {
        body.push(lines[i]);
        i += 1;
      }
      i += 1; // consume closing fence (or EOF)
      out.push({ kind: 'code', lang, body: body.join('\n') });
      continue;
    }

    // Headings
    const heading = line.match(/^(#{1,3})\s+(.*)$/);
    if (heading) {
      out.push({ kind: 'heading', level: heading[1].length as 1 | 2 | 3, text: heading[2] });
      i += 1;
      continue;
    }

    // Horizontal rule
    if (/^---+\s*$/.test(line)) {
      out.push({ kind: 'hr' });
      i += 1;
      continue;
    }

    // Bullet list (consume contiguous)
    if (/^\s*[-*+]\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*[-*+]\s+/.test(lines[i])) {
        items.push(lines[i].replace(/^\s*[-*+]\s+/, ''));
        i += 1;
      }
      out.push({ kind: 'bullet', items });
      continue;
    }

    // Ordered list
    if (/^\s*\d+\.\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) {
        items.push(lines[i].replace(/^\s*\d+\.\s+/, ''));
        i += 1;
      }
      out.push({ kind: 'ordered', items });
      continue;
    }

    // Blank line
    if (line.trim() === '') {
      out.push({ kind: 'blank' });
      i += 1;
      continue;
    }

    // Paragraph: greedily consume non-blank, non-structural lines
    const pLines: string[] = [line];
    i += 1;
    while (
      i < lines.length &&
      lines[i].trim() !== '' &&
      !/^(#{1,3})\s+/.test(lines[i]) &&
      !/^```/.test(lines[i]) &&
      !/^\s*[-*+]\s+/.test(lines[i]) &&
      !/^\s*\d+\.\s+/.test(lines[i]) &&
      !/^---+\s*$/.test(lines[i])
    ) {
      pLines.push(lines[i]);
      i += 1;
    }
    out.push({ kind: 'paragraph', text: pLines.join(' ') });
  }

  return out;
}

// Inline renderer: bold/italic/code.  Kept simple on purpose — this is a
// preview, not a full markdown viewer.
function renderInline(text: string): React.ReactNode[] {
  // Tokenise by matching `code`, **bold**, *italic* in order of specificity.
  const nodes: React.ReactNode[] = [];
  let remaining = text;
  let key = 0;
  const re = /(`[^`]+`)|(\*\*[^*]+\*\*)|(\*[^*]+\*)|(_[^_]+_)/;
  while (remaining.length > 0) {
    const m = remaining.match(re);
    if (!m || m.index === undefined) {
      nodes.push(<span key={key++}>{remaining}</span>);
      break;
    }
    if (m.index > 0) {
      nodes.push(<span key={key++}>{remaining.slice(0, m.index)}</span>);
    }
    const tok = m[0];
    if (tok.startsWith('`')) {
      nodes.push(
        <code key={key++} className="rounded bg-muted px-1 py-0.5 font-mono text-[11px]">
          {tok.slice(1, -1)}
        </code>
      );
    } else if (tok.startsWith('**')) {
      nodes.push(
        <strong key={key++} className="font-semibold">
          {tok.slice(2, -2)}
        </strong>
      );
    } else {
      nodes.push(
        <em key={key++} className="italic">
          {tok.slice(1, -1)}
        </em>
      );
    }
    remaining = remaining.slice(m.index + tok.length);
  }
  return nodes;
}

export const MarkdownPreview = memo(function MarkdownPreview({
  source,
  className,
}: {
  source: string;
  className?: string;
}) {
  const blocks = parse(source);
  return (
    <div className={cn('prose prose-sm max-w-none space-y-2 text-sm text-foreground', className)}>
      {blocks.map((b, idx) => {
        switch (b.kind) {
          case 'heading': {
            const cls =
              b.level === 1
                ? 'font-serif text-lg font-medium tracking-tight'
                : b.level === 2
                  ? 'font-serif text-base font-medium tracking-tight'
                  : 'font-medium text-sm';
            const Tag = `h${b.level}` as 'h1' | 'h2' | 'h3';
            return (
              <Tag key={idx} className={cn('mt-3', cls)}>
                {renderInline(b.text)}
              </Tag>
            );
          }
          case 'paragraph':
            return (
              <p key={idx} className="leading-relaxed">
                {renderInline(b.text)}
              </p>
            );
          case 'bullet':
            return (
              <ul key={idx} className="list-disc space-y-1 pl-5 text-sm">
                {b.items.map((it, j) => (
                  <li key={j}>{renderInline(it)}</li>
                ))}
              </ul>
            );
          case 'ordered':
            return (
              <ol key={idx} className="list-decimal space-y-1 pl-5 text-sm">
                {b.items.map((it, j) => (
                  <li key={j}>{renderInline(it)}</li>
                ))}
              </ol>
            );
          case 'code':
            return <CodeBlock key={idx} code={b.body} lang={b.lang} />;
          case 'hr':
            return <hr key={idx} className="my-4 border-border" />;
          case 'blank':
            return null;
          default:
            return null;
        }
      })}
    </div>
  );
});
